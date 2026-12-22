import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, MONO} from './theme';

const cl=(t:number,a:number,b:number,e=Easing.out(Easing.cubic))=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:e});
const Lozenge:React.FC<{kind:'STALE'|'TRUSTED'|'UNKNOWN';scale?:number}>=({kind,scale=1})=>{
  const col=kind==='STALE'?[C.stale,C.staleBg]:kind==='TRUSTED'?[C.ok,C.okBg]:[C.warn,C.warnBg];
  return <span style={{display:'inline-block',transform:`scale(${scale})`,fontFamily:FONT,fontWeight:800,fontSize:34,letterSpacing:2,color:col[0],background:col[1],border:`3px solid ${col[0]}`,borderRadius:10,padding:'6px 20px'}}>{kind}</span>;
};
const Tok:React.FC<{children:string;on?:number;color?:string}>=({children,on=0,color=C.stale})=><span style={{fontFamily:MONO,fontWeight:700,background:on>0?`rgba(255,92,77,${0.28*on})`:'#1d2745',color:on>0?color:C.ink,borderRadius:8,padding:'2px 10px',boxShadow:on>0?`0 0 0 3px ${color}`:'none'}}>{children}</span>;
const Card:React.FC<{x:number;y:number;w:number;h:number;title:string;children:React.ReactNode;dim?:number}>=({x,y,w,h,title,children,dim=1})=><div style={{position:'absolute',left:x,top:y,width:w,height:h,background:C.panel,border:`2px solid ${C.line}`,borderRadius:22,padding:'26px 32px',opacity:dim,boxSizing:'border-box'}}>
  <div style={{fontFamily:FONT,fontWeight:800,fontSize:24,letterSpacing:4,color:C.dim,marginBottom:20}}>{title}</div>{children}</div>;

// 18 s: three rules drawn on two ledgers. The runbook on the left, what shipped on the right.
export const Mech:React.FC=()=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps*1.3;
  const A=cl(t,0.6,1.4);                       // token lights up
  const beam=cl(t,1.6,2.8,Easing.inOut(Easing.cubic));
  const staleA=cl(t,2.9,3.4);
  const ghost=cl(t,4.4,5.0), ghostX=cl(t,5.0,5.5);
  const phB=cl(t,6.8,7.4);                     // escalation phase
  const beamB=cl(t,8.2,9.4,Easing.inOut(Easing.cubic)), staleB=cl(t,9.5,10.0);
  const phC=0;                   // silence phase
  const unk=cl(t,14.2,14.8), noTrust=cl(t,15.6,16.2);
  const showA=1-phB, showB=phB*(1-phC), showC=phC;
  return <AbsoluteFill style={{background:C.bg,fontFamily:FONT}}>
    <div style={{position:'absolute',left:0,right:0,top:46,textAlign:'center',fontWeight:800,fontSize:34,letterSpacing:6,color:C.dim}}>FIXED RULES. NO AI IN THE VERDICT.</div>
    {/* left ledger: the runbook */}
    <Card x={110} y={150} w={800} h={700} title="THE RUNBOOK SAYS">
      <div style={{fontSize:32,color:C.ink,lineHeight:1.5}}>
        <div style={{color:C.dim}}>1. Page the database on-call</div>
        <div style={{color:C.dim}}>2. Freeze deploys</div>
        <div>3. Pause connections on <Tok on={A*showA}>pgbouncer-01</Tok> then promote the replica</div>
        <div style={{color:C.dim,position:'relative'}}>4. Point the writer at the new primary
          <div style={{position:'absolute',left:30,top:42,opacity:ghost*(1-phB),fontSize:28}}>
            <span style={{color:C.dim}}>Imagine step 4 said </span><Tok color={C.dim}>pgbouncer-011</Tok></div></div>
        <div style={{marginTop:96,borderTop:`2px dashed ${C.line}`,paddingTop:18}}>
          <span style={{color:C.dim,fontSize:26,letterSpacing:3,fontWeight:800}}>ESCALATION </span>
          <span style={{background:phB>0?'rgba(255,92,77,0.25)':'#1d2745',boxShadow:staleB>0||beamB>0?`0 0 0 3px ${C.stale}`:'none',borderRadius:8,padding:'2px 12px',fontWeight:700}}>@duty-lead</span></div>
      </div>
    </Card>
    {/* right ledger: what shipped */}
    <Card x={1010} y={150} w={800} h={700} title={phB<0.5?'WHAT SHIPPED (JIRA, DONE)':phC<0.5?'WHO IS ON THE TEAM NOW':'WHAT JIRA ANSWERS'} dim={1}>
      <div style={{position:'relative',height:560}}>
        <div style={{opacity:showA,position:'absolute',inset:0,fontSize:30}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',background:A>0.5?C.staleBg:'#1a2238',border:`2px solid ${A>0.5?C.stale:C.line}`,borderRadius:14,padding:'14px 20px',marginBottom:14,color:C.ink}}><span style={{whiteSpace:'nowrap',fontSize:26}}><b style={{color:C.stale}}>PAY-1</b> Remove <b>pgbouncer-01</b> from payments path</span><span style={{color:C.ok,fontWeight:800,fontSize:24}}>DONE</span></div>
          <div style={{display:'flex',justifyContent:'space-between',border:`2px solid ${C.line}`,borderRadius:14,padding:'14px 20px',marginBottom:14,color:C.dim}}><span>PAY-9 Document refund SLA</span><span style={{color:C.ok,fontWeight:800,fontSize:24}}>DONE</span></div>
          <div style={{display:'flex',justifyContent:'space-between',border:`2px solid ${C.line}`,borderRadius:14,padding:'14px 20px',marginBottom:14,color:C.dim}}><span>PAY-15 Evaluate network tokens</span><span style={{fontWeight:800,fontSize:24}}>TO DO</span></div>
          <div style={{opacity:ghostX,marginTop:36,fontSize:30,color:C.ink}}><Tok color={C.dim}>pgbouncer-011</Tok> <span style={{color:C.dim}}>is a different word:</span> <b style={{color:C.ok}}>no match</b></div>
          <div style={{opacity:staleA,marginTop:26}}><Lozenge kind="STALE"/> <span style={{fontSize:28,color:C.ink,marginLeft:14}}>step 3 names what shipped away</span></div>
        </div>
        <div style={{opacity:showB,position:'absolute',inset:0,fontSize:32,color:C.ink}}>
          <div style={{display:'flex',gap:22,marginBottom:22}}>
            {['DW','RK','ML','TO'].map(n=><div key={n} style={{width:96,height:96,borderRadius:48,background:'#22305a',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:32}}>{n}</div>)}
          </div>
          <div style={{color:C.dim,fontSize:28,marginBottom:30}}>SRE On-call: four people</div>
          <div style={{opacity:staleB}}><Lozenge kind="STALE"/> <span style={{fontSize:28,marginLeft:14}}>@duty-lead is not on the team</span></div>
        </div>
        <div style={{opacity:showC,position:'absolute',inset:0,fontSize:32,color:C.ink}}>
          <div style={{border:`3px dashed ${C.warn}`,borderRadius:16,padding:'30px 24px',color:C.warn,fontWeight:700,marginBottom:30}}>No answer from Jira. Zero rows.</div>
          <div style={{opacity:unk}}><Lozenge kind="UNKNOWN"/> <span style={{fontSize:28,marginLeft:14}}>silence is never good news</span></div>
          <div style={{opacity:noTrust,marginTop:28,display:'flex',alignItems:'center',gap:16}}><span style={{opacity:0.45,textDecoration:'line-through'}}><Lozenge kind="TRUSTED"/></span><span style={{fontSize:28,color:C.dim}}>only a real check earns this</span></div>
        </div>
      </div>
    </Card>
    {/* beams */}
    <svg width={1920} height={1080} style={{position:'absolute',left:0,top:0,pointerEvents:'none'}}>
      <path d="M 705 352 C 860 352, 900 262, 1030 262" stroke={C.stale} strokeWidth={6} fill="none" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1-beam} opacity={showA}/>
      <path d="M 540 612 C 780 612, 880 340, 1040 290" stroke={C.stale} strokeWidth={6} fill="none" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1-beamB} opacity={showB}/>
    </svg>
  </AbsoluteFill>;
};
