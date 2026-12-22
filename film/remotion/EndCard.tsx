import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT} from './theme';
import {T, E} from './vo';
const cl=(t:number,a:number,b:number)=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.out(Easing.cubic)});

export const EndCard:React.FC<{b0:number}>=({b0})=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps+b0;
  const title=cl(t,T('e1'),T('e1')+0.6), line=cl(t,T('e1')+0.5,T('e1')+1.2), cat=cl(t,T('e2'),T('e2')+0.5), surf=cl(t,T('e2')+0.5,T('e2')+1.1);
  const S=['Confluence byline','Jira Done trigger','Teamwork Graph','Rovo agent','MCP server'];
  return <AbsoluteFill style={{background:C.bg,fontFamily:FONT,alignItems:'center'}}>
    <AbsoluteFill style={{background:'radial-gradient(ellipse at 50% 35%, #172346 0%, #0A0F1C 72%)'}}/>
    <div style={{position:'absolute',top:150,left:0,right:0,textAlign:'center',opacity:title,transform:`translateY(${(1-title)*30}px)`,fontSize:160,fontWeight:800,color:C.ink,letterSpacing:-2}}>Still True</div>
    <div style={{position:'absolute',top:370,left:200,right:200,textAlign:'center',fontSize:46,fontWeight:700,color:C.ink,lineHeight:1.3,opacity:line}}>Finds the runbook step your last Jira change made wrong, and the escalation contact who already left.</div>
    <div style={{position:'absolute',top:560,left:0,right:0,display:'flex',justifyContent:'center',gap:24,opacity:cat}}>
      <span style={{fontSize:34,fontWeight:800,color:'#0A0F1C',background:C.ok,borderRadius:40,padding:'10px 30px'}}>Apps for Software Teams</span>
      <span style={{fontSize:34,fontWeight:800,color:C.ink,border:`3px solid ${C.blue}`,borderRadius:40,padding:'10px 30px'}}>Runs on Atlassian Forge</span>
    </div>
    <div style={{position:'absolute',top:700,left:0,right:0,textAlign:'center',opacity:surf}}>
      <div style={{fontSize:26,fontWeight:700,color:C.dim,letterSpacing:2,marginBottom:18}}>SURFACES</div>
      <div style={{display:'flex',justifyContent:'center',gap:18}}>{S.map(x=><span key={x} style={{fontSize:30,fontWeight:700,color:C.ink,border:`2px solid ${C.line}`,background:C.panel,borderRadius:40,padding:'10px 26px'}}>{x}</span>)}</div>
    </div>
  </AbsoluteFill>;
};
