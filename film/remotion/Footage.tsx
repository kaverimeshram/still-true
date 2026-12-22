import React from 'react';
import {AbsoluteFill, Freeze, OffthreadVideo, interpolate, Easing, useCurrentFrame, useVideoConfig, staticFile} from 'remotion';
import {C, FONT} from './theme';

export type Cam={t:number;cx:number;cy:number;s:number};
export type HL={t0:number;t1:number;x:number;y:number;w:number;h:number;label?:string;tone?:'stale'|'ok'|'blue';side?:'top'|'bottom'|'right'};
export type Click={t:number;x:number;y:number};
export type Blur={x:number;y:number;w:number;h:number;t0?:number;t1?:number};
export type Seg={src:string;from:number;dur:number;speed?:number;play?:number;cam?:Cam[];hl?:HL[];clicks?:Click[];blur?:Blur[]};

const tone=(t?:string)=>t==='ok'?C.ok:t==='blue'?C.blue:C.stale;

export const Footage:React.FC<Seg>=({src,from,dur,speed=1,play,cam=[{t:0,cx:960,cy:540,s:1}],hl=[],clicks=[],blur=[]})=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps;
  const ts=cam.map(c=>c.t);
  const ip=(k:'cx'|'cy'|'s')=>cam.length===1?cam[0][k]:interpolate(t,ts,cam.map(c=>c[k]),{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.inOut(Easing.cubic)});
  const s=ip('s'),cx=ip('cx'),cy=ip('cy');
  const tx=Math.min(0,Math.max(1920-1920*s,960-cx*s)),ty=Math.min(0,Math.max(1080-1080*s,540-cy*s));
  return <AbsoluteFill style={{background:'#fff',overflow:'hidden'}}>
    <div style={{position:'absolute',left:0,top:0,width:1920,height:1080,transformOrigin:'0 0',transform:`translate(${tx}px,${ty}px) scale(${s})`}}>
      <Freeze frame={Math.min(f,Math.max(0,Math.round((play??dur)*fps)-1))}><OffthreadVideo src={staticFile(src)} startFrom={Math.round(from*fps)} playbackRate={speed} muted style={{width:1920,height:1080}}/></Freeze>
      {blur.filter(b=>(b.t0===undefined||t>=b.t0)&&(b.t1===undefined||t<=b.t1)).map((b,i)=><div key={'b'+i} style={{position:'absolute',left:b.x,top:b.y,width:b.w,height:b.h,backdropFilter:'blur(14px)',background:'rgba(255,255,255,0.35)'}}/>)}
      {hl.map((h,i)=>{
        const a=interpolate(t,[h.t0,h.t0+0.35,h.t1-0.3,h.t1],[0,1,1,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
        const grow=interpolate(t,[h.t0,h.t0+0.35],[14,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:Easing.out(Easing.cubic)});
        const col=tone(h.tone);
        return <div key={i} style={{position:'absolute',left:h.x-grow,top:h.y-grow,width:h.w+grow*2,height:h.h+grow*2,border:`5px solid ${col}`,borderRadius:12,boxShadow:`0 0 0 9999px rgba(10,15,28,${0.22*a})`,opacity:a}}>
          {h.label?<div style={{position:'absolute',...(h.side==='right'?{left:h.w+16,top:4}:h.side==='bottom'?{left:-5,top:h.h+14}:{left:-5,top:-46}),background:col,color:'#0A0F1C',fontFamily:FONT,fontWeight:800,fontSize:24,padding:'5px 14px',borderRadius:8,whiteSpace:'nowrap'}}>{h.label}</div>:null}
        </div>;})}
      {clicks.map((c,i)=>{const p=t-c.t;if(p<0||p>0.7)return null;const r=interpolate(p,[0,0.7],[12,70]);const o=interpolate(p,[0,0.7],[0.95,0]);
        return <div key={i} style={{position:'absolute',left:c.x-r,top:c.y-r,width:r*2,height:r*2,borderRadius:'50%',border:`6px solid ${C.blue}`,opacity:o}}/>;})}
    </div>
  </AbsoluteFill>;
};
