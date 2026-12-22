import type {Seg, HL, Blur, Cam} from './Footage';
import type {Cap} from './Caption';
import {T, E, TXT} from './vo';

export type Chip={text:string;tone?:'live'|'motion'};
export type Beat={id:string;kind:'opener'|'footage'|'mech'|'proof'|'end';b0:number;dur:number;capPos?:'top'|'bottom';segs:{at:number;seg:Seg}[];caps:Cap[];chip?:Chip;ids:string[]};

type SegIn={src:string;from:number;win:[string,string?];speed?:number;fitTo?:number;play?:number;cam?:{s:number;cx:number;cy:number;t?:number}[];hl?:(Omit<HL,'t1'|'t0'>&{t0:number;t1?:number})[];blur?:Blur[];clicks?:{t:number;x:number;y:number}[]};

const AV:Blur[]=[{x:1852,y:14,w:56,h:54},{x:1484,y:98,w:56,h:54}];
const BYL:Blur={x:626,y:352,w:104,h:44};

const starts:Record<string,number>={};
const order=[['opener',['o1','o2','o3']],['twg',['t1','t2','t3','t4','t5','t6','t7','t8','t9']],['apply',['a1','a2','a3','a4']],['jira',['j1','j2','j3']],['rovo',['r1','r2','r3']],['mcp',['m1']],['proof',['p1','p2']],['end',['e1','e2']]] as [string,string[]][];
order.forEach(([id,ids],i)=>{starts[id]=i===0?0:T(ids[0])-0.2;});
const lineStart=(id:string,first:boolean)=>first?undefined:T(id)-0.2;

export const END=E('e2')+1.6;
const beatRange=(id:string)=>{const i=order.findIndex(o=>o[0]===id);const a=starts[id];const b=i===order.length-1?END:starts[order[i+1][0]];return {a,b};};

const mk=(beat:string,s:SegIn):{at:number;seg:Seg}=>{
  const {a:b0}=beatRange(beat);
  const ids=order.find(o=>o[0]===beat)![1];
  const startOf=(id:string)=>id===ids[0]?b0:T(id)-0.2;
  const endOf=(id?:string)=>{if(!id)return beatRange(beat).b;const i=ids.indexOf(id);return i===ids.length-1?beatRange(beat).b:T(ids[i+1])-0.2;};
  const A=startOf(s.win[0]);const B=endOf(s.win[1]??s.win[0]);const dur=B-A;
  const speed=s.fitTo!==undefined?(s.fitTo-s.from)/dur:(s.speed??1);
  const ls=(x:number)=>(x-s.from)/speed;
  return {at:A-b0,seg:{src:s.src,from:s.from,dur,speed,play:s.play!==undefined?s.play/speed:undefined,
    cam:s.cam?s.cam.map(c=>({t:c.t===undefined?0:ls(c.t),cx:c.cx,cy:c.cy,s:c.s})):undefined,
    hl:s.hl?.map(h=>({...h,t0:ls(h.t0),t1:h.t1===undefined?dur:ls(h.t1)})),
    blur:s.blur?.map(b=>({...b,t0:b.t0===undefined?undefined:ls(b.t0),t1:b.t1===undefined?undefined:ls(b.t1)})),
    clicks:s.clicks?.map(c=>({...c,t:ls(c.t)}))}};
};

const caps=(beat:string):Cap[]=>{
  const {a:b0}=beatRange(beat);
  return order.find(o=>o[0]===beat)![1].flatMap(id=>{
    const txt=TXT(id);const t0=T(id)-b0,t1=E(id)-b0;
    const parts=txt.length>78?txt.replace(/([,.] )/,'$1|').split('|').filter(Boolean):[txt];
    const tot=parts.reduce((n,p)=>n+p.length,0);let at=t0;
    return parts.map(p=>{const d=(t1-t0)*p.length/tot;const c={t0:at,t1:at+d,text:p.trim()};at+=d;return c;});
  });
};

const PAGE_AV:Blur[]=[...AV,{x:626,y:352,w:46,h:46}];
const COLS:Cam[]=[];
const popupCam=[{s:1,cx:960,cy:540},{s:1.5,cx:1470,cy:700,t:21.2}];

const B=(id:string,kind:Beat['kind'],segs:SegIn[],o:{capPos?:'top'|'bottom';chip?:Chip}={})=>{
  const {a,b}=beatRange(id);
  return {id,kind,b0:a,dur:b-a,capPos:o.capPos,chip:o.chip,ids:order.find(x=>x[0]===id)![1],segs:segs.map(s=>mk(id,s)),caps:caps(id)} as Beat;
};

const TW='cap/l1-twg.mp4',AP='cap/l3-apply.mp4',AF='cap/l3b-after.mp4',JI='cap/l4-jira.mp4',JC='cap/l4b-comment.mp4',RV='cap/l5-rovo.mp4';
const finding1:SegIn['hl']=[{t0:22.0,x:1112,y:766,w:726,h:204,label:'Step 3 against PAY-1',tone:'stale'}];

export const beats:Beat[]=[
 B('opener','opener',[]),
 B('twg','footage',[
  {src:TW,from:0.8,win:['t1'],speed:1.75,blur:[...AV,{...BYL,w:46,h:46,t1:6.5}]},
  {src:TW,from:12.4,win:['t2'],speed:1.5,blur:PAGE_AV,hl:[{t0:14.2,x:1056,y:350,w:116,h:48,label:'STALE (3)',tone:'stale',side:'bottom'}],clicks:[{t:14.03,x:1113,y:375}]},
  {src:TW,from:20.4,win:['t3'],speed:1,play:3.8,blur:PAGE_AV,cam:popupCam,hl:finding1},
  {src:TW,from:24.2,win:['t4'],speed:1,play:0.05,blur:PAGE_AV,cam:[{s:1.45,cx:1470,cy:640,t:24.2}],hl:[{t0:24.5,x:1086,y:582,w:760,h:84,label:'Read through Teamwork Graph, as you',tone:'blue',side:'bottom'}]},
  {src:TW,from:27.6,win:['t5'],speed:1,play:2.3,blur:PAGE_AV,cam:[{s:1.45,cx:1470,cy:900,t:27.6}],hl:[{t0:29.0,x:1112,y:826,w:726,h:250,label:'Step 5 against PAY-2',tone:'stale',side:'top'}]},
  {src:TW,from:34.4,win:['t6'],speed:1,play:2.1,blur:PAGE_AV,cam:[{s:1.45,cx:1470,cy:800,t:34.4}]},
  {src:TW,from:36.5,win:['t7'],speed:1,play:0.05,blur:PAGE_AV,cam:[{s:1.45,cx:1470,cy:800,t:36.5}],hl:[{t0:36.8,x:1472,y:692,w:362,h:176,label:'Not a member of SRE On-call',tone:'stale',side:'bottom'}]},
  {src:TW,from:36.5,win:['t8'],speed:1,play:0.05,blur:PAGE_AV,cam:[{s:1.45,cx:1470,cy:800,t:36.5}],hl:[{t0:36.7,x:1096,y:636,w:752,h:316,label:'Team membership is a correctness rule',tone:'stale',side:'top'}]},
  {src:TW,from:44.5,win:['t9'],speed:1,play:0.05,blur:PAGE_AV,cam:[{s:1.45,cx:1470,cy:760,t:44.5}],hl:[{t0:44.8,x:1112,y:640,w:362,h:176,label:'What the runbook says',tone:'blue',side:'top'},{t0:45.6,x:1476,y:640,w:358,h:176,label:'What changed, with its source',tone:'ok',side:'top'}]},
 ],{capPos:'top',chip:{text:'Page text is sample content. Jira work and team data are live',tone:'live'}}),
 B('apply','footage',[
  {src:AP,from:3,win:['a1'],speed:1,blur:[BYL]},
  {src:AP,from:18.2,win:['a2'],speed:1,blur:[BYL],cam:[{s:1,cx:960,cy:540,t:18.2},{s:1.4,cx:1560,cy:760,t:19.5}]},
  {src:AP,from:24.5,win:['a3'],speed:1,blur:[BYL],cam:[{s:1.4,cx:1560,cy:760,t:24.5}]},
  {src:AF,from:0.5,win:['a4'],speed:1,blur:[{x:628,y:354,w:104,h:40}],hl:[{t0:1.0,x:1000,y:350,w:210,h:50,label:'TRUSTED',tone:'ok',side:'bottom'}]},
 ],{chip:{text:'Sample data: stored demo project in the review workspace',tone:'motion'}}),
 B('jira','footage',[
  {src:JI,from:0.5,win:['j1'],speed:1,blur:[{x:1440,y:355,w:230,h:230}]},
  {src:JI,from:3.3,win:['j2'],speed:1,blur:[{x:1440,y:355,w:230,h:230}]},
  {src:JC,from:0.6,win:['j3'],speed:1,blur:[{x:1440,y:410,w:200,h:50},{x:1440,y:510,w:200,h:50},{x:706,y:506,w:130,h:36}],hl:[{t0:1.2,x:596,y:548,w:760,h:250,label:'Comment posted by Still True',tone:'ok',side:'bottom'}]},
 ],{chip:{text:'Real Jira trigger, sample project',tone:'motion'}}),
 B('rovo','footage',[
  {src:RV,from:1,win:['r1'],fitTo:21,blur:[...AV,{x:626,y:352,w:46,h:46,t1:3.5}],cam:[{s:1,cx:960,cy:540,t:1},{s:1.6,cx:1590,cy:560,t:6}]},
  {src:RV,from:21,win:['r2'],fitTo:30,blur:AV.slice(0,1),cam:[{s:1.6,cx:1590,cy:560,t:21}]},
  {src:RV,from:32,win:['r3'],fitTo:43,blur:AV.slice(0,1),cam:[{s:1.6,cx:1590,cy:560,t:32}]},
 ],{capPos:'top',chip:{text:'Live site: Rovo agent',tone:'live'}}),
 B('mcp','mech',[],{chip:{text:'From the app manifest',tone:'motion'}}),
 B('proof','proof',[]),
 B('end','end',[]),
];
export const TOTAL=END;
