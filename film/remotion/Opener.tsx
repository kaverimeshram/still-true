import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, MONO} from './theme';

const cl=(t:number,a:number,b:number,e=Easing.out(Easing.cubic))=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:e});

// 3.8 s. A 03:07 clock, the page, then a push through the digits into the real runbook.
export const Opener:React.FC=()=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps;
  const alertIn=cl(t,0.5,1.0),runIn=cl(t,1.5,2.0);
  const push=cl(t,2.9,3.8,Easing.in(Easing.cubic));
  const pulse=0.5+0.5*Math.sin(t*9);
  const clockScale=1+push*7;
  return <AbsoluteFill style={{background:C.bg,overflow:'hidden'}}>
    <AbsoluteFill style={{background:'radial-gradient(ellipse at 50% 40%, #1a2540 0%, #0A0F1C 70%)'}}/>
    <div style={{position:'absolute',left:0,right:0,top:150,textAlign:'center',transform:`scale(${clockScale})`,opacity:1-push*0.9,transformOrigin:'50% 50%'}}>
      <div style={{fontFamily:MONO,fontWeight:700,fontSize:300,color:C.ink,letterSpacing:6}}>03:07</div>
      <div style={{fontFamily:FONT,fontWeight:700,fontSize:42,color:C.dim,letterSpacing:10,marginTop:-10}}>AM</div>
    </div>
    <div style={{position:'absolute',left:560,top:640,width:800,opacity:alertIn*(1-push),transform:`translateY(${(1-alertIn)*-60}px)`}}>
      <div style={{background:'#1B2440',border:`2px solid ${C.stale}`,borderRadius:22,padding:'26px 32px',display:'flex',alignItems:'center',gap:24,boxShadow:'0 24px 60px rgba(0,0,0,0.5)'}}>
        <div style={{width:26,height:26,borderRadius:13,background:C.stale,opacity:0.5+pulse*0.5,boxShadow:`0 0 ${12+pulse*22}px ${C.stale}`}}/>
        <div><div style={{fontFamily:FONT,fontWeight:800,fontSize:34,color:C.ink}}>ALERT: payments database is down</div>
        <div style={{fontFamily:FONT,fontWeight:500,fontSize:26,color:C.dim,marginTop:4}}>Writes failing. Mira is on call.</div></div>
      </div>
    </div>
    <div style={{position:'absolute',left:560,top:830,width:800,opacity:runIn*(1-push),transform:`translateY(${(1-runIn)*40}px)`}}>
      <div style={{background:C.panel,border:`2px solid ${C.line}`,borderRadius:22,padding:'22px 32px',display:'flex',alignItems:'center',gap:20}}>
        <div style={{fontFamily:FONT,fontWeight:600,fontSize:26,color:C.dim}}>Opens the runbook</div>
        <div style={{fontFamily:FONT,fontWeight:800,fontSize:32,color:C.ink}}>Payments DB failover</div>
      </div>
    </div>
  </AbsoluteFill>;
};
