import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT} from './theme';
const cl=(t:number,a:number,b:number,e=Easing.out(Easing.cubic))=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:e});

// 9.5 s. The page the film started on flips STALE to TRUSTED, then the sentence.
export const EndCard:React.FC=()=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps;
  const flip=0;
  const title=cl(t,0.2,0.9), line=cl(t,2.2,3.0), line2=cl(t,4.2,5.0), chips=cl(t,6.4,7.2), mcp=cl(t,7.6,8.4);
  const stale=true;
  const col=stale?[C.stale,C.staleBg]:[C.ok,C.okBg];
  return <AbsoluteFill style={{background:C.bg,fontFamily:FONT,alignItems:'center',justifyContent:'center'}}>
    <AbsoluteFill style={{background:'radial-gradient(ellipse at 50% 35%, #172346 0%, #0A0F1C 72%)'}}/>
    <div style={{position:'absolute',top:190,left:0,right:0,textAlign:'center',opacity:title,transform:`translateY(${(1-title)*30}px)`}}>
      <div style={{fontSize:150,fontWeight:800,color:C.ink,letterSpacing:-2}}>Still True</div>
    </div>
    <div style={{position:'absolute',top:600,left:160,right:160,textAlign:'center',fontSize:56,fontWeight:700,color:C.ink,lineHeight:1.25,opacity:line,transform:`translateY(${(1-line)*24}px)`}}>
      Mira would have known before the outage.</div>
    <div style={{position:'absolute',top:690,left:160,right:160,textAlign:'center',fontSize:46,fontWeight:700,color:C.ok,opacity:line2,transform:`translateY(${(1-line2)*24}px)`}}>Still True tells you a runbook is stale before the incident does.</div>
    <div style={{position:'absolute',top:790,left:0,right:0,textAlign:'center',opacity:chips,display:'flex',justifyContent:'center',gap:20}}>
      {['Confluence','Jira','Rovo agent','AI agents ask the same check'].map(x=><span key={x} style={{fontSize:30,fontWeight:700,color:C.ink,border:`2px solid ${C.line}`,background:C.panel,borderRadius:40,padding:'10px 26px'}}>{x}</span>)}
    </div>
    <div style={{position:'absolute',top:910,left:0,right:0,textAlign:'center',opacity:mcp,fontSize:32,color:C.dim,fontWeight:600}}>An Atlassian Forge app for Confluence. Install link in the Devpost entry.</div>
  </AbsoluteFill>;
};
