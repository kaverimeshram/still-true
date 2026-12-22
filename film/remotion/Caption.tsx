import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import {C, FONT} from './theme';

export type Cap={t0:number;t1:number;text:string};
export const Captions:React.FC<{caps:Cap[];pos?:'top'|'bottom'}>=({caps,pos='bottom'})=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps;
  return <AbsoluteFill style={{pointerEvents:'none'}}>
    {caps.map((c,i)=>{
      if(t<c.t0-0.05||t>c.t1+0.05)return null;
      const a=interpolate(t,[c.t0,c.t0+0.25,c.t1-0.2,c.t1],[0,1,1,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
      const y=interpolate(t,[c.t0,c.t0+0.3],[16,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.out(Easing.cubic)});
      return <div key={i} style={{position:'absolute',left:0,right:0,...(pos==='top'?{top:96}:{bottom:54}),display:'flex',justifyContent:'center',opacity:a,transform:`translateY(${y}px)`}}>
        <div style={{maxWidth:1500,background:'rgba(8,12,24,0.88)',color:C.ink,fontFamily:FONT,fontWeight:700,fontSize:46,lineHeight:1.22,padding:'16px 34px',borderRadius:18,textAlign:'center',boxShadow:'0 10px 40px rgba(0,0,0,0.35)'}}>{c.text}</div>
      </div>;})}
  </AbsoluteFill>;
};
export const Tag:React.FC<{live:boolean;label:string}>=({live,label})=><div style={{position:'absolute',left:36,top:30,display:'flex',alignItems:'center',gap:10,background:'rgba(8,12,24,0.82)',color:C.ink,fontFamily:FONT,fontWeight:700,fontSize:22,padding:'8px 16px',borderRadius:30}}>
  <span style={{width:12,height:12,borderRadius:6,background:live?C.ok:C.blue}}/>{label}
</div>;
