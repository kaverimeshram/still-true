import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, MONO} from './theme';
import {T, E} from './vo';
const cl=(t:number,a:number,b:number)=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.out(Easing.cubic)});

// The rovo:mcp block of the app manifest and the two tools it exposes, with their manifest descriptions.
const MANIFEST=['rovo:mcp:','  - key: still-true-mcp','    name: Still True MCP','    tools:','      - check-runbook','      - list-stale-runbooks'];
export const Mech:React.FC<{b0:number}>=({b0})=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps+b0;
  const t0=T('m1');const d=E('m1')-t0;
  const tool1=cl(t,t0+d*0.35,t0+d*0.35+0.5), tool2=cl(t,t0+d*0.6,t0+d*0.6+0.5), out=cl(t,t0+d*0.8,t0+d*0.8+0.5);
  const tool=(o:number,name:string,desc:string)=><div style={{opacity:o,transform:`translateX(${(1-o)*50}px)`,background:C.panel,border:`2px solid ${C.line}`,borderRadius:18,padding:'22px 30px',marginBottom:24}}>
    <div style={{display:'flex',alignItems:'center',gap:16}}><span style={{fontFamily:MONO,fontSize:34,fontWeight:700,color:C.blue}}>{name}</span><span style={{fontSize:22,fontWeight:800,color:C.ok,background:C.okBg,padding:'3px 12px',borderRadius:8}}>READ-ONLY</span></div>
    <div style={{fontSize:28,color:C.ink,marginTop:10,lineHeight:1.3}}>{desc}</div></div>;
  return <AbsoluteFill style={{background:C.bg,fontFamily:FONT}}>
    <AbsoluteFill style={{background:'radial-gradient(ellipse at 30% 20%, #172346 0%, #0A0F1C 70%)'}}/>
    <div style={{position:'absolute',left:90,top:110,fontSize:34,fontWeight:700,color:C.dim,letterSpacing:1}}>FROM THE APP MANIFEST</div>
    <div style={{position:'absolute',left:90,top:170,width:760,background:'#0D1424',border:`2px solid ${C.line}`,borderRadius:18,padding:'30px 34px',fontFamily:MONO,fontSize:34,lineHeight:1.6,color:C.ink}}>
      {MANIFEST.map((l,i)=>{const o=cl(t,t0+0.15*i,t0+0.15*i+0.3);return <div key={i} style={{opacity:o,whiteSpace:'pre',color:i===0?C.blue:C.ink}}>{l}</div>;})}
    </div>
    <div style={{position:'absolute',left:960,top:170,width:880}}>
      {tool(tool1,'check-runbook','Checks one runbook against the Jira work finished since its last review and the owning team. Returns STALE, REVIEW, TRUSTED or UNKNOWN.')}
      {tool(tool2,'list-stale-runbooks','Lists the runbooks that are not TRUSTED, most severe first, each with its top finding quoted.')}
    </div>
    <div style={{position:'absolute',left:90,top:740,width:1740,opacity:out,fontSize:46,fontWeight:800,color:C.ink}}>One MCP server, two read-only tools.</div>
  </AbsoluteFill>;
};
