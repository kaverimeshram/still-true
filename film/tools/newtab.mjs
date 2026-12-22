
const v=await (await fetch('http://127.0.0.1:'+(process.env.CDP_PORT||9396)+'/json/version')).json();
const ws=new WebSocket(v.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
let n=0;const pend=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result||m.error);pend.delete(m.id);}};
const send=(method,params={})=>new Promise(r=>{const i=++n;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const r=await send('Target.createTarget',{url:process.argv[2],background:true});
console.log(r.targetId); ws.close();