import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, MONO} from './theme';
import {Captions, Cap} from './Caption';
import tl from './intro-timeline.json';

type L={id:string;text:string;start:number;end:number};
const m:Record<string,L>=Object.fromEntries((tl.lines as L[]).map(l=>[l.id,l]));
export const INTRO_END=(tl as {duration:number}).duration+0.25;
const T=(id:string)=>m[id].start, E=(id:string)=>m[id].end;
const AT=(id:string,phrase:string)=>{const l=m[id];const i=l.text.indexOf(phrase);if(i<0)throw new Error(id+': '+phrase);return l.start+(l.end-l.start)*(i/l.text.length);};
const cl=(t:number,a:number,b:number,e=Easing.out(Easing.cubic))=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:e});
const caps:Cap[]=(tl.lines as L[]).flatMap(l=>{
  const ss=(l.text.replace(/a\.m\./g,'a\u00b7m\u00b7').match(/[^.?!]+[.?!]+/g)||[l.text]).map(s=>s.replace(/\u00b7/g,'.').trim());
  const tot=ss.reduce((a,s)=>a+s.length,0);let t=l.start;
  return ss.map(s=>{const d=(l.end-l.start)*s.length/tot;const c={t0:t,t1:t+d-0.1,text:s};t+=d;return c;});
});
const RED='#FF5C4D', GREEN='#2FD08A';

export const Intro:React.FC=()=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps;
  // phases
  const tB=T('i2'), tC=T('i3'), tD=T('i4'), tE=T('i5'), tF=T('i6');
  const page=cl(t,0.1,0.8), eng=cl(t,0.3,0.9), clockIn=cl(t,0.6,1.2);
  const wiki=cl(t,AT('i1','the page of steps')-0.2,AT('i1','the page of steps')+0.5);
  const ticket=cl(t,tB-0.1,tB+0.7), done=cl(t,AT('i2','removed a server'),AT('i2','removed a server')+0.3,Easing.out(Easing.back(2)));
  const trk=cl(t,tB+0.2,tB+0.8);
  const brk=cl(t,AT('i2','Nobody edited'),AT('i2','Nobody edited')+0.5);
  const arrow1=cl(t,tB+1.0,AT('i2','Nobody edited'),Easing.inOut(Easing.cubic));
  const bad=cl(t,tC+0.1,tC+0.5);               // step 3 red
  const toServer=cl(t,tC+0.5,tC+1.2);           // arrow to ghost server
  const monthsP=cl(t,tC+1.0,E('i3')-0.2,Easing.linear);
  const today=1-cl(t,tD,tD+0.4);                // Today layer
  const cleaned=cl(t,tD,tD+0.5);                // reset to neutral
  const st=cl(t,tD+0.3,tD+1.0,Easing.out(Easing.back(1.6)));
  const arrIn=cl(t,tD+0.9,tD+1.5), arrOut=cl(t,tD+1.4,tD+2.0);
  const tTeam=AT('i4','who is on the team');
  const team=cl(t,tTeam-0.3,tTeam+0.4), teamArr=cl(t,tTeam+0.3,tTeam+0.9);
  const flag=cl(t,tE+0.1,tE+0.5);
  const quotes=cl(t,AT('i5','quotes both sides')-0.2,AT('i5','quotes both sides')+0.4);
  const tApp=AT('i5','a person approves');
  const approve=cl(t,tApp,tApp+0.3);           // button press
  const trusted=cl(t,tApp+0.5,tApp+0.9);
  const outcome=cl(t,tApp+0.8,tApp+1.4);
  const fade=1-cl(t,INTRO_END-0.35,INTRO_END);

  const step3Red=Math.max(bad*today*(1-cleaned),0)+flag*(1-trusted);
  const step3Green=trusted;
  const lozStale=Math.max(flag*(1-trusted), bad*today*(1-cleaned));
  const stepStyle=(i:number):React.CSSProperties=>({fontSize:28,lineHeight:1.25,padding:'8px 14px',margin:'4px 0',borderRadius:10,display:'flex',gap:12,
    border:'3px solid '+(i===2?(step3Green>0.5?GREEN:step3Red>0.4?RED:'transparent'):'transparent'),
    background:i===2?(step3Green>0.5?'rgba(47,208,138,0.16)':step3Red>0.4?'rgba(255,92,77,0.2)':'transparent'):'transparent',
    transform:i===2&&step3Red>0.4&&step3Green<0.5?'translateX('+Math.sin(t*70)*4*(1-cl(t,tC+0.1,tC+0.7))+'px)':undefined});
  const codeS=(s:string,red:boolean)=><span style={{fontFamily:MONO,fontSize:26,background:red?'#FFD9D5':'#EEF0F4',color:red?'#B3261E':'#1B2432',padding:'1px 8px',borderRadius:6}}>{s}</span>;
  // headline
  const heads:[number,string][]=[[0,'3 a.m. The site is down.'],[tB,'The ticket closes. The page never hears.'],[tC,'The runbook points the engineer at a server that is gone.'],[tD,'Same team, same ticket. One new step in between.'],[tApp+0.7,'Runbooks the on-call engineer can trust at 3 a.m.']];
  const hi=heads.reduce((a,h,i)=>t>=h[0]?i:a,0), hT=cl(t,heads[hi][0],heads[hi][0]+0.4);
  const pillTodayOp=cl(t,tB-0.2,tB+0.3)*today, pillSTOp=cl(t,tD+0.1,tD+0.5);
  const clockHide=1-cl(t,tD,tD+0.4);
  const spin=t<tC+1.0?0:(t-(tC+1.0))*(360*6);
  const minDeg=42+spin, hourDeg=93.5+spin/12;
  const hand=(deg:number,len:number,w:number,col:string)=><line x1={0} y1={0} x2={Math.sin(deg*Math.PI/180)*len} y2={-Math.cos(deg*Math.PI/180)*len} stroke={col} strokeWidth={w} strokeLinecap="round"/>;
  const months=Math.floor(11*monthsP);
  const lbl:React.CSSProperties={position:'absolute',fontSize:26,fontWeight:700,color:C.dim,letterSpacing:1.5,textAlign:'center'};
  return <AbsoluteFill style={{background:C.bg,fontFamily:FONT,opacity:fade}}>
    <AbsoluteFill style={{background:'radial-gradient(ellipse at 30% 20%, #172346 0%, #0A0F1C 70%)'}}/>
    {/* headline row */}
    <div style={{position:'absolute',left:70,top:44,height:64,display:'flex',alignItems:'center',gap:22}}>
      <div style={{position:'relative',width:330,height:56}}>
        <span style={{position:'absolute',left:0,top:0,opacity:pillTodayOp,fontSize:30,fontWeight:800,color:RED,border:'3px solid '+RED,borderRadius:40,padding:'6px 26px',background:C.staleBg}}>TODAY</span>
        <span style={{position:'absolute',left:0,top:0,opacity:pillSTOp,whiteSpace:'nowrap',fontSize:30,fontWeight:800,color:'#0A0F1C',borderRadius:40,padding:'9px 26px',background:GREEN}}>WITH STILL TRUE</span>
      </div>
      <div style={{fontSize:44,fontWeight:800,color:C.ink,opacity:hT,transform:'translateY('+(1-hT)*14+'px)',whiteSpace:'nowrap'}}>{heads[hi][1]}</div>
    </div>

    {/* arrows and drawn nouns */}
    <svg width="1920" height="1080" style={{position:'absolute',left:0,top:0}}>
      <defs><marker id="ah" markerWidth="10" markerHeight="10" refX="6" refY="5" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="context-stroke"/></marker></defs>
      {/* Today: ticket arrow that never arrives */}
      <g opacity={today}>
        <line x1={505} y1={400} x2={505+135*arrow1} y2={400} stroke={C.blue} strokeWidth={7} strokeLinecap="round" opacity={arrow1>0.02?1:0}/>
        <line x1={750} y1={400} x2={850} y2={400} stroke={C.line} strokeWidth={7} strokeDasharray="14 12" opacity={brk}/>
        <g opacity={brk} transform="translate(695 400)"><circle r={34} fill={C.staleBg} stroke={RED} strokeWidth={5}/><path d="M-14 -14 L14 14 M14 -14 L-14 14" stroke={RED} strokeWidth={7} strokeLinecap="round"/></g>
      </g>
      {/* With Still True: flow ticket -> shield -> page */}
      <line x1={505} y1={400} x2={505+95*arrIn} y2={400} stroke={C.blue} strokeWidth={7} strokeLinecap="round" opacity={cleaned}/>
      <line x1={780} y1={400} x2={780+70*arrOut} y2={400} stroke={trusted>0.5?GREEN:C.blue} strokeWidth={7} strokeLinecap="round" opacity={cleaned}/>
      {/* team -> shield */}
      <line x1={690} y1={620} x2={690} y2={620-110*teamArr} stroke={C.blue} strokeWidth={7} strokeLinecap="round" opacity={teamArr>0.02?team:0}/>
      {/* engineer opens page */}
      <line x1={1590} y1={290} x2={1430} y2={290} stroke={trusted>0.5?GREEN:C.dim} strokeWidth={6} strokeLinecap="round" opacity={eng}/>
      {/* step 3 -> removed server */}
      <path d="M1425 395 C 1510 395, 1540 470, 1620 505" stroke={RED} strokeWidth={7} fill="none" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1-toServer} opacity={today}/>
      {/* ticket: a stub with side notches and a perforation */}
      <g opacity={ticket} transform={'translate('+(1-ticket)*-80+' 0)'}>
        <path d={'M70 250 H500 V374 A26 26 0 0 0 500 426 V510 H70 V426 A26 26 0 0 0 70 374 Z'} fill={C.panel} stroke={C.line} strokeWidth={3}/>
        <line x1={96} y1={401} x2={474} y2={401} stroke={C.line} strokeWidth={3} strokeDasharray="10 9" opacity={0}/>
        <rect x={70} y={250} width={430} height={20} fill={C.blue} opacity={0.9}/>
      </g>
      {/* engineer */}
      <g opacity={eng} transform={'translate(1690 270)'}>
        <circle cx={0} cy={-62} r={40} fill="#F1C9A5"/>
        <path d="M-44 -70 A44 44 0 0 1 44 -70" stroke={C.blue} strokeWidth={9} fill="none" strokeLinecap="round"/>
        <rect x={-50} y={-76} width={14} height={28} rx={7} fill={C.blue}/><rect x={36} y={-76} width={14} height={28} rx={7} fill={C.blue}/>
        <path d="M-80 70 C-80 -4 -50 -8 0 -8 C50 -8 80 -4 80 70 Z" fill="#5B6B8C"/>
        <rect x={-62} y={30} width={124} height={78} rx={8} fill="#1B2432" stroke={C.dim} strokeWidth={4}/>
        <rect x={-76} y={108} width={152} height={12} rx={6} fill={C.dim}/>
      </g>
      {/* removed server (ghost) */}
      <g opacity={toServer*today} transform="translate(1600 460)">
        <rect width={190} height={150} rx={10} fill="none" stroke={RED} strokeWidth={5} strokeDasharray="14 10"/>
        {[0,1,2].map(i=><g key={i}><rect x={20} y={20+i*38} width={150} height={28} rx={5} fill="none" stroke={RED} strokeWidth={3} opacity={0.6}/><circle cx={36} cy={34+i*38} r={5} fill={RED} opacity={0.6}/></g>)}
        <path d="M-12 -12 L202 162 M202 -12 L-12 162" stroke={RED} strokeWidth={8} strokeLinecap="round"/>
      </g>
      {/* clock */}
      <g opacity={clockIn*clockHide} transform="translate(150 735)">
        <circle r={74} fill={C.panel} stroke={t>=tC+1.0&&t<tD?RED:C.dim} strokeWidth={6}/>
        {Array.from({length:12},(_,i)=><line key={i} x1={Math.sin(i*Math.PI/6)*60} y1={-Math.cos(i*Math.PI/6)*60} x2={Math.sin(i*Math.PI/6)*68} y2={-Math.cos(i*Math.PI/6)*68} stroke={C.dim} strokeWidth={4}/>)}
        {hand(hourDeg,36,7,C.ink)}{hand(minDeg,56,5,C.ink)}<circle r={6} fill={RED}/>
      </g>
      {/* still true shield */}
      <g opacity={st} transform={'translate(690 400) scale('+(0.6+0.4*st)+')'}>
        <path d="M0 -100 L84 -66 V10 C84 62 44 92 0 108 C-44 92 -84 62 -84 10 V-66 Z" fill="#12306B" stroke={C.blue} strokeWidth={7}/>
        <path d="M-34 6 L-8 34 L40 -26" stroke="#fff" strokeWidth={13} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      </g>
      {/* team */}
      <g opacity={team}>
        {[-1,0,1].map(i=><g key={i} transform={'translate('+(690+i*92)+' 665)'}><circle cy={-18} r={22} fill="#F1C9A5"/><path d="M-36 38 C-36 -2 -20 -2 0 -2 C20 -2 36 -2 36 38 Z" fill="#5B6B8C"/></g>)}
      </g>
    </svg>

    {/* ticket text */}
    <div style={{position:'absolute',left:70,top:250,width:430,opacity:ticket,transform:'translateX('+(1-ticket)*-80+'px)'}}>
      <div style={{padding:'38px 30px 0'}}>
        <div style={{fontFamily:MONO,fontSize:30,fontWeight:800,color:C.blue}}>PAY-1</div>
        <div style={{fontSize:34,fontWeight:800,color:C.ink,lineHeight:1.2,margin:'12px 0 0'}}>Remove pgbouncer-01 from payments path</div>
      </div>
      <div style={{position:'absolute',left:30,top:190,transform:'rotate(-6deg) scale('+(0.6+0.4*done)+')',opacity:done,fontSize:34,fontWeight:900,color:'#0B6B45',background:'#CFF5E4',border:'3px solid #0B6B45',padding:'4px 18px',borderRadius:8}}>DONE</div>
    </div>
    <div style={{...lbl,left:70,top:530,width:430,opacity:trk}}>THE TEAM'S TRACKER<br/><span style={{color:C.ink,fontSize:32}}>Jira</span></div>

    {/* runbook page */}
    <div style={{position:'absolute',left:860,top:130,width:560,height:560,background:'#fff',borderRadius:'10px 46px 10px 10px',boxShadow:'0 30px 80px rgba(0,0,0,0.5)',padding:'30px 34px',color:'#1B2432',opacity:page,transform:'translateY('+(1-page)*30+'px)',overflow:'hidden'}}>
      <div style={{position:'absolute',right:0,top:0,width:46,height:46,background:'linear-gradient(225deg,#0A0F1C 50%,#D8DCE6 50%)'}}/>
      <div style={{fontSize:36,fontWeight:800,paddingRight:50}}>Payments DB failover</div>
      <div style={{display:'flex',alignItems:'center',gap:12,margin:'10px 0 4px',fontSize:26,fontWeight:700,color:'#55607A'}}>
        <span>Runbook</span>
        <span style={{position:'relative',width:150,height:40}}>
          <span style={{position:'absolute',left:0,top:0,opacity:lozStale,fontSize:24,fontWeight:800,padding:'4px 14px',borderRadius:8,color:'#B3261E',background:'#FFD9D5'}}>STALE</span>
          <span style={{position:'absolute',left:0,top:0,opacity:trusted,fontSize:24,fontWeight:800,padding:'4px 14px',borderRadius:8,color:'#0B6B45',background:'#CFF5E4'}}>TRUSTED</span>
        </span>
      </div>
      <div style={stepStyle(0)}><b>1.</b><span>Page the database on-call.</span></div>
      <div style={stepStyle(1)}><b>2.</b><span>Freeze deploys to payments.</span></div>
      <div style={stepStyle(2)}><b>3.</b><span>Pause connections on {codeS('pgbouncer-01',step3Red>0.4&&step3Green<0.5)} then promote the replica.</span></div>
            <div style={{fontSize:28,fontWeight:800,margin:'22px 0 8px'}}>Escalation contact</div>
      <div style={{display:'flex',alignItems:'center',gap:12,fontSize:28,padding:'6px 12px',borderRadius:10,border:'3px solid '+(Math.max(flag*(1-trusted),0)>0.5?RED:'transparent'),background:flag*(1-trusted)>0.5?'rgba(255,92,77,0.15)':'transparent'}}>
        <span style={{display:'inline-flex',alignItems:'center',gap:10,background:'#EEF0F4',borderRadius:30,padding:'2px 16px 2px 4px'}}><span style={{width:38,height:38,borderRadius:19,background:'#7A5AF8',color:'#fff',fontSize:17,fontWeight:800,display:'inline-flex',alignItems:'center',justifyContent:'center'}}>MD</span>Mitch Davis</span>
        <span style={{marginLeft:'auto',fontSize:22,fontWeight:800,color:'#B3261E',opacity:flag*(1-trusted)}}>left the team</span>
      </div>
      <div style={{position:'absolute',left:34,bottom:9,fontSize:22,fontWeight:800,color:'#fff',background:approve>0.3&&trusted<0.5?'#1E7A52':'#2B66F0',padding:'6px 24px',borderRadius:10,opacity:flag*Math.max(1-trusted,0)+trusted*0,transform:'scale('+(1-0.06*Math.sin(Math.min(approve,1)*Math.PI))+')'}}>Approve fix</div>
    </div>
    <div style={{...lbl,left:860,top:710,width:560,opacity:wiki}}>THE TEAM'S WIKI<br/><span style={{color:C.ink,fontSize:32}}>Confluence</span></div>

    {/* engineer label */}
    <div style={{...lbl,left:1500,top:112,width:380,opacity:eng}}>ON-CALL ENGINEER</div>
    <div style={{...lbl,left:1500,top:625,width:380,opacity:toServer*today,color:RED,fontSize:24}}>pgbouncer-01<br/>no longer exists</div>

    {/* clock caption: time cost */}
    <div style={{position:'absolute',left:250,top:670,width:560,opacity:clockIn*clockHide}}>
      {t<tC+1.0
        ?<div style={{fontFamily:MONO,fontSize:60,fontWeight:800,color:C.ink}}>3:07 <span style={{fontSize:34,color:C.dim}}>a.m.</span></div>
        :<div><div style={{fontSize:64,fontWeight:900,color:RED,lineHeight:1}}>{months} months</div>
          <div style={{fontSize:26,fontWeight:700,color:C.ink,marginTop:6}}>with no update, one team reported</div></div>}
    </div>

    {/* both-sides quotes */}
    <div style={{position:'absolute',left:430,top:112,width:420,opacity:quotes*(1-trusted),transform:'translateY('+(1-quotes)*-14+'px)',background:C.panel,border:'2px solid '+C.line,borderRadius:14,padding:'12px 18px',fontSize:26,lineHeight:1.3}}>
      <div style={{color:C.blue,fontWeight:800}}>Jira PAY-1: server removed</div>
      <div style={{color:RED,fontWeight:800}}>Page step 3: pgbouncer-01</div>
    </div>
    <div style={{position:'absolute',left:430,top:112,width:420,opacity:trusted,background:C.okBg,border:'2px solid '+GREEN,borderRadius:14,padding:'12px 18px',fontSize:25,fontWeight:800,color:GREEN,lineHeight:1.3}}>Approved. Receipt saved.</div>
    <div style={{...lbl,left:520,top:470,width:340,opacity:today*brk,color:RED,fontSize:26}}>nothing tells<br/>the page</div>
    <div style={{...lbl,left:530,top:775,width:320,opacity:team,fontSize:24}}>WHO IS ON THE TEAM NOW</div>
    <div style={{...lbl,left:550,top:232,width:280,opacity:st*cleaned,color:C.ink,fontSize:44,fontWeight:800,letterSpacing:0}}>Still True</div>

    <Captions caps={caps} pos="bottom"/>
  </AbsoluteFill>;
};
