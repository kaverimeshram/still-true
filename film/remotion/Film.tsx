import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import {Footage} from './Footage';
import {Captions, Tag} from './Caption';
import {Opener} from './Opener';
import {Mech} from './Mech';
import {Proof} from './Proof';
import {EndCard} from './EndCard';
import {beats, Beat} from './beats';
import {sec} from './theme';

const BeatView:React.FC<{b:Beat}>=({b})=>{
  const f=useCurrentFrame();
  const fade=interpolate(f,[0,5],[0,1],{extrapolateRight:'clamp'});
  return <AbsoluteFill style={{background:'#0A0F1C',opacity:fade}}>
    {b.kind==='opener'?<Opener b0={b.b0}/>:null}
    {b.kind==='mech'?<Mech b0={b.b0}/>:null}
    {b.kind==='proof'?<Proof b0={b.b0}/>:null}
    {b.kind==='end'?<EndCard b0={b.b0}/>:null}
    {b.segs.map((s,i)=><Sequence key={i} from={sec(s.at)} durationInFrames={sec(s.seg.dur)}><Footage {...s.seg}/></Sequence>)}
    {b.chip?<Tag live={b.chip.tone==='live'} label={b.chip.text}/>:null}
    {b.kind==='end'?null:<Captions caps={b.caps} pos={b.capPos}/>}
  </AbsoluteFill>;
};
export const Film:React.FC=()=><AbsoluteFill style={{background:'#0A0F1C'}}>
  {beats.map(b=><Sequence key={b.id} from={sec(b.b0)} durationInFrames={sec(b.dur)}><BeatView b={b}/></Sequence>)}
</AbsoluteFill>;
