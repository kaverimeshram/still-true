import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import {Footage} from './Footage';
import {Captions, Tag} from './Caption';
import {Opener} from './Opener';
import {Mech} from './Mech';
import {EndCard} from './EndCard';
import {Timeline} from './Timeline';
import {beats, Beat} from './beats';
import {FPS, sec, C, FONT} from './theme';

const Chips:React.FC<{chips:Beat['chips']}>=({chips})=>{
  const f=useCurrentFrame();const t=f/FPS;
  return <>{chips.filter(c=>t>=c.t0&&t<=c.t1).map((c,i)=>c.tone==='speed'
    ?<div key={i} style={{position:'absolute',right:36,top:30,background:C.warn,color:'#0A0F1C',fontFamily:FONT,fontWeight:800,fontSize:26,padding:'8px 18px',borderRadius:30}}>{c.text}</div>
    :<Tag key={i} live={c.tone==='live'} label={c.text}/>)}</>;
};
const BeatView:React.FC<{b:Beat}>=({b})=>{
  const f=useCurrentFrame();
  const fade=interpolate(f,[0,5],[0,1],{extrapolateRight:'clamp'});
  return <AbsoluteFill style={{background:'#0A0F1C',opacity:fade}}>
    {b.kind==='mech'?<Mech/>:null}
    {b.kind==='end'?<EndCard/>:null}
    {b.kind==='opener'?<Sequence from={0} durationInFrames={sec(3.8)}><Opener/></Sequence>:null}
    {(b.segs||[]).map((s,i)=><Sequence key={i} from={sec(s.at)} durationInFrames={sec(s.seg.dur)}><Footage {...s.seg}/></Sequence>)}
    {b.overlay==='timeline'?<Timeline/>:null}
    <Chips chips={b.chips}/>
    <Captions caps={b.caps} pos={b.capPos}/>
  </AbsoluteFill>;
};
export const Film:React.FC=()=>{
  let at=0;
  return <AbsoluteFill style={{background:'#0A0F1C'}}>
    {beats.map(b=>{const from=sec(at);at+=b.dur;return <Sequence key={b.id} from={from} durationInFrames={sec(b.dur)}><BeatView b={b}/></Sequence>;})}
  </AbsoluteFill>;
};
