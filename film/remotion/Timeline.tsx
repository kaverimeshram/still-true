import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT} from './theme';
const cl=(t:number,a:number,b:number)=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.out(Easing.cubic)});
// Three beats of one story: the ticket closes, the page turns STALE, the outage comes later.
export const Timeline:React.FC=()=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps;
  const nodes=[{t:1.2,label:'PAY-1 closes',col:C.blue},{t:2.8,label:'Page turns STALE',col:C.stale},{t:4.6,label:'3:07 a.m. outage',col:C.warn}];
  return <AbsoluteFill style={{pointerEvents:'none'}}>
    <div style={{position:'absolute',top:110,left:0,right:0,display:'flex',justifyContent:'center',alignItems:'center',gap:18}}>
      {nodes.map((n,i)=>{const a=cl(t,n.t,n.t+0.5);
        return <React.Fragment key={n.label}>
          {i>0?<div style={{width:70*cl(t,n.t-0.4,n.t),height:6,borderRadius:3,background:C.dim}}/>:null}
          <div style={{opacity:a,transform:`translateY(${(1-a)*-20}px)`,background:'rgba(8,12,24,0.92)',border:`4px solid ${n.col}`,borderRadius:16,padding:'12px 26px',fontFamily:FONT,fontWeight:800,fontSize:34,color:C.ink,whiteSpace:'nowrap',boxShadow:`0 0 ${a*26}px ${n.col}66`}}>{n.label}</div>
        </React.Fragment>;})}
    </div>
  </AbsoluteFill>;
};
