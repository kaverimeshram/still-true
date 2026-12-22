import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT} from './theme';
import {T, E, AT} from './vo';
const cl=(t:number,a:number,b:number)=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.out(Easing.cubic)});

// Calendar reminder (what misses it) against the two places the truth lives.
export const Proof:React.FC<{b0:number}>=({b0})=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps+b0;
  const cal=cl(t,T('p1'),T('p1')+0.5), miss=cl(t,AT('p1','misses this'),AT('p1','misses this')+0.4);
  const jira=cl(t,AT('p1','in Jira'),AT('p1','in Jira')+0.5), team=cl(t,AT('p1','in the team'),AT('p1','in the team')+0.5);
  const st=cl(t,T('p2'),T('p2')+0.5), res=cl(t,T('p2')+0.9,T('p2')+1.4);
  const card=(o:number,title:string,body:string,x:number,y:number,w=520,col=C.line)=><div style={{position:'absolute',left:x,top:y,width:w,opacity:o,transform:`translateY(${(1-o)*26}px)`,background:C.panel,border:`3px solid ${col}`,borderRadius:18,padding:'24px 30px'}}>
    <div style={{fontSize:24,fontWeight:700,color:C.dim}}>{title}</div><div style={{fontSize:36,fontWeight:800,color:C.ink,marginTop:8,lineHeight:1.18}}>{body}</div></div>;
  return <AbsoluteFill style={{background:C.bg,fontFamily:FONT}}>
    <AbsoluteFill style={{background:'radial-gradient(ellipse at 70% 30%, #172346 0%, #0A0F1C 70%)'}}/>
    {card(cal,'CALENDAR REMINDER','Review runbooks every 180 days',90,200,560,miss>0.5?C.warn:C.line)}
    <div style={{position:'absolute',left:90,top:420,width:560,fontSize:40,fontWeight:800,color:C.warn,opacity:miss}}>Misses this.</div>
    {card(jira,'JIRA','PAY-1 Remove pgbouncer-01 from payments path: Done',760,150,520)}
    {card(team,'TEAM DIRECTORY','Mitch Davis is not a member of SRE On-call',760,380,520)}
    <svg width="1920" height="1080" style={{position:'absolute',left:0,top:0}}>
      <path d="M1290 250 L1400 380" stroke={C.blue} strokeWidth="6" fill="none" opacity={st}/>
      <path d="M1290 480 L1400 440" stroke={C.blue} strokeWidth="6" fill="none" opacity={st}/>
    </svg>
    <div style={{position:'absolute',left:1400,top:330,width:440,opacity:st,transform:`scale(${0.9+0.1*st})`,background:C.blue,borderRadius:22,padding:'30px 34px',textAlign:'center'}}>
      <div style={{fontSize:56,fontWeight:800,color:'#0A0F1C'}}>Still True</div>
      <div style={{fontSize:26,fontWeight:700,color:'#0A0F1C',marginTop:6}}>reads both</div>
    </div>
    <div style={{position:'absolute',left:1400,top:600,width:440,opacity:res,display:'flex',flexDirection:'column',gap:14}}>
      {['Step 3: STALE','Step 5: STALE','Contact: not on the team'].map(x=><div key={x} style={{fontSize:32,fontWeight:800,color:C.stale,background:C.staleBg,border:`2px solid ${C.stale}`,borderRadius:12,padding:'10px 20px'}}>{x}</div>)}
    </div>
    <div style={{position:'absolute',left:90,top:830,width:1300,fontSize:40,fontWeight:700,color:C.dim,opacity:res}}>Before the incident does.</div>
  </AbsoluteFill>;
};
