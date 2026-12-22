
// Scene recorder over CDP screencast, bound to ONE tab id. Writes capture/<name>.mp4 + <name>.json (clicks, marks).
import fs from 'node:fs'; import {execFileSync} from 'node:child_process';
import {attach,sleep,shot} from './cdp.mjs';
const PORT=+(process.env.CDP_PORT||9396);
export async function open(id){
  const c=await attach(PORT,id);
  await c.send('Page.enable'); await c.send('Runtime.enable');
  await c.send('Emulation.setFocusEmulationEnabled',{enabled:true}); // never activate the tab: other lanes hold the front
  await c.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1.5,mobile:false});
  const S={c,rec:null,timeline:[]};
  const now=()=>Date.now()/1000;
  const RD=fs.readFileSync(new URL('./redact.js',import.meta.url),'utf8');
  await c.send('Page.addScriptToEvaluateOnNewDocument',{source:RD});
  S.goto=async(url,settle=6000)=>{await c.send('Page.navigate',{url});await sleep(settle);await c.ev(RD);};
  S.ev=c.ev; S.shot=(p)=>shot(c,p);
  S.waitText=async(txt,ms=30000)=>{const t=Date.now();while(Date.now()-t<ms){if(await c.ev('document.body.innerText.includes('+JSON.stringify(txt)+')'))return true;await sleep(400);}{const b=await c.ev('document.body.innerText.slice(-700)');throw new Error('timeout waiting for '+txt+' :: '+b);}};
  S.waitGone=async(txt,ms=30000)=>{const t=Date.now();while(Date.now()-t<ms){if(!(await c.ev('document.body.innerText.includes('+JSON.stringify(txt)+')')))return true;await sleep(400);}throw new Error('timeout gone '+txt);};
  // find visible element whose own text equals/contains txt; returns css-px box
  S.box=async(txt,{sel='a,button,[role=button],[role=tab],span,div,p,li,td,th,h1,h2,h3,label,input,textarea',nth=0,exact=true}={})=>c.ev('(()=>{const t='+JSON.stringify(txt)+',ex='+exact+';const els=[...document.querySelectorAll('+JSON.stringify(sel)+')].filter(e=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2||r.bottom<0||r.top>innerHeight)return false;const own=(e.innerText||e.value||e.placeholder||e.getAttribute("aria-label")||"").trim();return ex?own===t:own.includes(t);});els.sort((a,b)=>a.querySelectorAll("*").length-b.querySelectorAll("*").length);const e=els['+nth+'];if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()');
  S.click=async(txt,opt)=>{let bx=null,prev='';for(let i=0;i<12;i++){bx=await S.box(txt,opt);const k=bx?Math.round(bx.x)+','+Math.round(bx.y):'';if(bx&&k===prev)break;prev=k;await sleep(600);}if(!bx)throw new Error('no box for '+txt);await S.moveClick(bx,txt);return bx;};
  S.type=async(t,gap=45)=>{for(const ch of t){await S.quiet(()=>c.send('Input.insertText',{text:ch}));await sleep(gap+Math.random()*30);}};
  S.key=async(key,code,vk)=>S.quiet(async()=>{await c.send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:vk,text:key==='Enter'?'\r':undefined});await c.send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk});});
  S.quiet=async(fn)=>{if(!S.rec){return fn();}S.rec.pause=true;while(S.rec.busy)await sleep(4);try{return await fn();}finally{S.rec.pause=false;}};
  S.park=()=>S.quiet(async()=>{await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:210,y:640});await sleep(200);});
  S.popScroll=async(dy,steps=20,anchor='What the graph says')=>{for(let i=0;i<steps;i++){await S.quiet(()=>c.ev('(()=>{const el=[...document.querySelectorAll("*")].find(e=>e.children.length===0&&e.textContent.trim()==='+JSON.stringify(anchor)+');let p=el;while(p){if(p.scrollHeight>p.clientHeight+4&&/auto|scroll/.test(getComputedStyle(p).overflowY)){p.scrollTop+='+(dy/steps)+';return 1;}p=p.parentElement;}return 0;})()'));await sleep(35);}};
  S.reveal=async(txt)=>c.ev('(()=>{const e=[...document.querySelectorAll("button")].find(b=>b.innerText.includes('+JSON.stringify(txt)+'));if(e)e.scrollIntoView({block:"center",behavior:"smooth"});return !!e;})()');
  S.hold=ms=>sleep(ms);
  S.wheel=async(x,y,dy,steps=12)=>{for(let i=0;i<steps;i++){await S.quiet(()=>c.send('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX:0,deltaY:dy/steps}));await sleep(40);}};
  S.mark=(label,extra={})=>S.timeline.push({t:now(),type:'mark',label,...extra});
  S.moveClick=async(b,label)=>{ // b = {x,y,w,h}
    const x=b.x+b.w/2,y=b.y+b.h/2;
    S.timeline.push({t:now(),type:'click',label,x:b.x,y:b.y,w:b.w,h:b.h});
    await S.quiet(async()=>{await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await sleep(250);
    await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});await sleep(120);});
  };
  S.start=async(name)=>{
    const dir='/tmp/st/fr-'+name;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
    S.rec={name,dir,frames:[],t0:Date.now()};S.timeline=[];
    S.rec.run=true;
    S.rec.loop=(async()=>{while(S.rec.run){if(S.rec.pause){await sleep(4);continue;}S.rec.busy=true;const ts=Date.now()/1000;try{const r=await c.send('Page.captureScreenshot',{format:'jpeg',quality:92});const f=dir+'/'+String(S.rec.frames.length).padStart(6,'0')+'.jpg';fs.writeFileSync(f,Buffer.from(r.data,'base64'));S.rec.frames.push({f,ts});}catch(e){await sleep(100);}S.rec.busy=false;}})();
    await sleep(500);
  };
  S.stop=async(outDir)=>{
    await sleep(600);S.rec.run=false;await S.rec.loop;
    const {name,dir,frames}=S.rec;const list=[];
    for(let i=0;i<frames.length;i++){const d=i<frames.length-1?frames[i+1].ts-frames[i].ts:0.6;list.push("file '"+frames[i].f+"'\nduration "+Math.max(d,0.001).toFixed(4));}
    list.push("file '"+frames[frames.length-1].f+"'");
    fs.writeFileSync(dir+'/list.txt',list.join('\n'));
    execFileSync('ffmpeg',['-y','-loglevel','error','-f','concat','-safe','0','-i',dir+'/list.txt','-vf','fps=30,format=yuv420p','-c:v','libx264','-crf','16','-preset','fast',outDir+'/'+name+'.mp4']);
    const t0=frames[0].ts; S.timeline.forEach(e=>{e.t=+(e.t-t0).toFixed(2);});
    fs.writeFileSync(outDir+'/'+name+'.json',JSON.stringify({frames:frames.length,dur:frames.at(-1).ts-t0+0.6,timeline:S.timeline},null,1));
    S.rec=null;
  };
  S.close=()=>c.close();
  return S;
}
export {sleep};
