
// minimal CDP client bound to ONE target id (never the profile's "current" tab)
import fs from 'node:fs';
export async function attach(port, id){
  const ws = new WebSocket('ws://127.0.0.1:'+port+'/devtools/page/'+id);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let n=0; const pend=new Map(); const hs=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.j(new Error(JSON.stringify(m.error))):p.r(m.result);} else if(m.method){(hs.get(m.method)||[]).forEach(f=>f(m.params));}};
  const send=(method,params={})=>new Promise((r,j)=>{const i=++n;pend.set(i,{r,j});ws.send(JSON.stringify({id:i,method,params}));});
  const on=(m,f)=>{hs.set(m,[...(hs.get(m)||[]),f]);};
  const ev=async(expr)=>{const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails).slice(0,400));return r.result.value;};
  return {send,on,ev,close:()=>ws.close()};
}
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function shot(c,path){const r=await c.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path,Buffer.from(r.data,'base64'));}
