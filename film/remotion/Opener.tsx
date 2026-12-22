import React from 'react';
import {AbsoluteFill, interpolate, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, MONO} from './theme';
import {T, E, AT} from './vo';
const cl=(t:number,a:number,b:number,e=Easing.out(Easing.cubic))=>interpolate(t,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp',easing:e});
const STEPS:[string,string?,string?,string?][]=[
  ['Page the database on-call and open an incident channel.'],
  ['Freeze deploys to the payments service.'],
  ['Pause connections on ','pgbouncer-01',' then promote ','pg-payments-replica-02.'],
  ['Point the writer endpoint at the new primary and resume traffic.'],
  ['Watch the dashboard ','Payments Worker Health',' until queue depth stays under 100.'],
  ['Unfreeze deploys and write the timeline.'],
];
const code=(s:string,red=false,strike=false)=><span style={{fontFamily:MONO,fontSize:26,background:red?'#FFD9D5':'#EEF0F4',color:red?'#B3261E':'#1B2432',padding:'1px 8px',borderRadius:6,textDecoration:strike?'line-through':'none'}}>{s}</span>;

// Motion graphic: the real runbook text, the real Jira item, the real contact.
export const Opener:React.FC<{b0:number}>=({b0})=>{
  const f=useCurrentFrame();const {fps}=useVideoConfig();const t=f/fps+b0;
  const tJira=T('o2')-0.2, tStale=AT('o2','server that')+0.1, tContact=AT('o3','escalation contact'), tName=T('o3');
  const page=cl(t,0.05,0.7), jira=cl(t,tJira,tJira+0.6), stale=cl(t,tStale,tStale+0.25), contact=cl(t,tContact,tContact+0.3), name=cl(t,tName+0.2,tName+0.8);
  const shake=stale>0&&stale<1?Math.sin(t*90)*6*(1-stale):0;
  const arrow=cl(t,tJira+0.5,tStale);
  return <AbsoluteFill style={{background:C.bg,fontFamily:FONT}}>
    <AbsoluteFill style={{background:'radial-gradient(ellipse at 30% 20%, #172346 0%, #0A0F1C 70%)'}}/>
    <div style={{position:'absolute',left:90,top:70,fontSize:34,fontWeight:700,color:C.dim,opacity:page,letterSpacing:1}}>ON-CALL ENGINEER, 3 A.M.</div>
    <div style={{position:'absolute',left:90,top:130,width:1010,height:760,background:'#fff',borderRadius:18,boxShadow:'0 30px 80px rgba(0,0,0,0.5)',opacity:page,transform:`translateY(${(1-page)*30}px)`,padding:'34px 44px',color:'#1B2432',overflow:'hidden'}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <div style={{fontSize:44,fontWeight:800}}>Payments DB failover</div>
        <div style={{transform:`translateX(${shake}px)`,fontSize:26,fontWeight:800,padding:'6px 18px',borderRadius:8,color:stale>0.5?'#B3261E':'#0B6B45',background:stale>0.5?'#FFD9D5':'#CFF5E4'}}>{stale>0.5?'STALE':'TRUSTED'}</div>
      </div>
      <div style={{fontSize:30,fontWeight:700,margin:'26px 0 12px'}}>Procedure</div>
      {STEPS.map((s,i)=>{
        const hot=i===2&&stale>0.5;
        return <div key={i} style={{fontSize:30,lineHeight:1.2,padding:'9px 14px',margin:'3px 0',borderRadius:10,background:hot?`rgba(255,92,77,${0.18*stale})`:'transparent',border:hot?'3px solid #FF5C4D':'3px solid transparent',display:'flex',gap:12}}>
          <span style={{fontWeight:700}}>{i+1}.</span>
          <span>{s[0]}{s[1]?code(s[1],hot,hot):null}{s[2]}{s[3]?code(s[3]):null}</span>
        </div>;})}
      <div style={{fontSize:30,fontWeight:700,margin:'22px 0 8px'}}>Escalation contacts</div>
      <div style={{fontSize:30,display:'flex',alignItems:'center',gap:14,padding:'6px 14px',borderRadius:10,border:contact>0.5?'3px solid #FF5C4D':'3px solid transparent',background:contact>0.5?'rgba(255,92,77,0.15)':'transparent'}}>
        Database on-call: <span style={{display:'inline-flex',alignItems:'center',gap:10,background:'#EEF0F4',borderRadius:30,padding:'2px 16px 2px 4px'}}><span style={{width:36,height:36,borderRadius:18,background:'#7A5AF8',color:'#fff',fontSize:17,fontWeight:800,display:'inline-flex',alignItems:'center',justifyContent:'center'}}>MD</span>Mitch Davis</span>
        <span style={{marginLeft:'auto',fontSize:24,fontWeight:800,color:'#B3261E',opacity:contact}}>not on the team</span>
      </div>
    </div>
    <div style={{position:'absolute',left:1180,top:210,width:670,opacity:jira,transform:`translateX(${(1-jira)*60}px)`}}>
      <div style={{background:C.panel,border:`2px solid ${C.line}`,borderRadius:18,padding:'28px 32px'}}>
        <div style={{display:'flex',alignItems:'center',gap:12,fontSize:26,color:C.dim,fontWeight:700}}><span style={{width:24,height:24,borderRadius:5,background:C.blue,display:'inline-block'}}/>Jira  PAY-1</div>
        <div style={{fontSize:40,fontWeight:800,color:C.ink,margin:'16px 0 20px',lineHeight:1.15}}>Remove pgbouncer-01 from payments path</div>
        <span style={{fontSize:26,fontWeight:800,color:'#0B6B45',background:'#CFF5E4',padding:'6px 18px',borderRadius:8}}>DONE</span>
      </div>
      <div style={{marginTop:26,fontSize:30,fontWeight:700,color:C.stale,opacity:arrow}}>The runbook still sends the engineer there.</div>
    </div>
    <svg width="1920" height="1080" style={{position:'absolute',left:0,top:0,pointerEvents:'none'}}>
      <path d="M1180 330 C 1120 330, 1120 470, 1062 470" stroke={C.stale} strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray="700" strokeDashoffset={700*(1-arrow)}/>
    </svg>
    <div style={{position:'absolute',left:1180,top:640,width:670,opacity:contact,transform:`translateX(${(1-contact)*60}px)`}}>
      <div style={{background:C.panel,border:`2px solid ${C.line}`,borderRadius:18,padding:'24px 32px'}}>
        <div style={{fontSize:26,color:C.dim,fontWeight:700}}>Team: SRE On-call</div>
        <div style={{fontSize:36,fontWeight:800,color:C.ink,margin:'12px 0 6px'}}>Mitch Davis is not a member</div>
      </div>
    </div>
    <div style={{position:'absolute',left:1180,top:50,fontSize:84,fontWeight:800,color:C.ink,letterSpacing:-1,opacity:name,transform:`translateY(${(1-name)*20}px)`}}>Still True</div>
  </AbsoluteFill>;
};
