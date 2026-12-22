import type {Seg} from './Footage';
import type {Cap} from './Caption';

export type Chip={t0:number;t1:number;text:string;tone?:'live'|'motion'|'speed'};
export type Beat={id:string;dur:number;kind:'opener'|'footage'|'mech'|'end';capPos?:'top'|'bottom';overlay?:'timeline';segs?:{at:number;seg:Seg}[];caps:Cap[];chips:Chip[];vo:string};

const px=1.5;                       // capture css px -> 1920x1080 video px
const ck=(srcT:number,from:number,speed:number)=>(srcT-from)/speed;
const mid=(b:number[])=>({x:(b[0]+b[2]/2)*px,y:(b[1]+b[3]/2)*px});

const LIVE='LIVE SITE: Confluence + Jira, fictional demo data';

export const beats:Beat[]=[
 {id:'stakes',dur:11,kind:'opener',
  segs:[{at:3.8,seg:{src:'cap/s1-stakes.mp4',from:3.4,dur:7.2,speed:0.78,
    cam:[{t:0,cx:960,cy:540,s:1},{t:1.6,cx:1250,cy:520,s:1.5}],
    hl:[{t0:1.3,t1:6.8,x:625,y:506,w:935,h:58,label:'Host removed',side:'right',tone:'stale'}]}}],
  caps:[{t0:0.5,t1:3.4,text:'3:07 a.m. Payments is down.'},{t0:3.9,t1:6.4,text:'Mira opens the runbook: the team\u2019s steps for an outage.'},{t0:6.6,t1:8.9,text:'Step 3 names a removed server.'},{t0:9.1,t1:10.9,text:'Still True flagged it before tonight.'}],
  chips:[{t0:0,t1:3.8,text:'MOTION GRAPHIC',tone:'motion'},{t0:4.0,t1:11,text:LIVE,tone:'live'}],
  vo:'3:07 a.m. Payments is down. Mira opens the runbook, the team\u2019s outage steps. Step 3 names a removed server. Still True flagged that before tonight.'},

 {id:'one-sentence',dur:10,kind:'footage',capPos:'top',
  segs:[
   {at:0,seg:{src:'cap/s2-health.mp4',from:3.3,dur:2.0,speed:0.8,
     clicks:[{t:ck(4.24,3.3,0.8),...mid([1149,536,99,32])}]}},
   {at:2.0,seg:{src:'cap/s2-health.mp4',from:6.0,dur:8.0,play:5.5}}],
  caps:[{t0:0.3,t1:4.6,text:'STALE means out of date: the page no longer matches what shipped.'},{t0:5.0,t1:9.7,text:'Each step is checked against Jira, the team\u2019s work tracker, and the current team.'}],
  chips:[{t0:0,t1:10,text:LIVE,tone:'live'}],
  vo:'STALE means the page no longer matches what shipped. Still True checks every step against Jira, the work tracker, and the team.'},

 {id:'list',dur:7.5,kind:'footage',capPos:'top',
  segs:[{at:0,seg:{src:'cap/s2-health.mp4',from:11.5,dur:7.5,speed:1,play:2.7,
    cam:[{t:0,cx:960,cy:540,s:1},{t:5.0,cx:1000,cy:640,s:1.12}],
    hl:[{t0:0.9,t1:4.4,x:520,y:405,w:118,h:362,label:'4 STALE',side:'top',tone:'stale'},{t0:3.8,t1:7.2,x:520,y:795,w:118,h:172,label:'2 TRUSTED',side:'bottom',tone:'ok'}]}}],
  caps:[{t0:0.3,t1:3.3,text:'One list for every runbook.'},{t0:3.7,t1:7.2,text:'Four STALE: out of date. Two TRUSTED: still hold.'}],
  chips:[{t0:0,t1:7.5,text:LIVE,tone:'live'}],
  vo:'One list for every runbook. Four are stale, out of date. Two hold up: trusted.'},

 {id:'byline',dur:11.6,kind:'footage',capPos:'top',
  segs:[{at:0,seg:{src:'cap/s3-byline.mp4',from:1.2,dur:11.6,
    clicks:[{t:ck(2.31,1.2,1),...mid([710,238,64,24])}],
    cam:[{t:0,cx:1000,cy:420,s:1.8},{t:2.6,cx:1000,cy:420,s:1.8},{t:3.6,cx:1480,cy:690,s:1.7},{t:11.4,cx:1480,cy:690,s:1.7}],
    hl:[{t0:4.4,t1:7.4,x:1152,y:815,w:350,h:168,label:'RUNBOOK',tone:'blue'},{t0:4.6,t1:7.4,x:1514,y:815,w:350,h:168,label:'JIRA: PAY-1, DONE',tone:'stale'},
        {t0:9.6,t1:11.5,x:1152,y:600,w:350,h:198,label:'RUNBOOK',tone:'blue'},{t0:9.8,t1:11.5,x:1514,y:600,w:350,h:198,label:'JIRA: PAY-2, DONE',tone:'stale'}]}}],
  caps:[{t0:0.3,t1:3.2,text:'STALE (3): flagged before the outage.'},{t0:3.6,t1:8.4,text:'Left: what the runbook says. Right: the finished Jira ticket.'},{t0:9.0,t1:11.5,text:'A second finding: the renamed dashboard.'}],
  chips:[{t0:0,t1:11.6,text:LIVE,tone:'live'}],
  vo:'Mira\u2019s page was already STALE, three findings. Left, what the runbook says. Right, the Jira ticket that removed that server. Next, the renamed dashboard.'},

 {id:'jira',dur:8.2,kind:'footage',overlay:'timeline',
  segs:[{at:0,seg:{src:'cap/s5-jira.mp4',from:1.0,dur:8.2,
    cam:[{t:0,cx:960,cy:540,s:1},{t:1.0,cx:1500,cy:520,s:1.6}],
    hl:[{t0:1.4,t1:7.8,x:1358,y:415,w:404,h:190,label:'PAY-1 \u00b7 Done',tone:'stale'}]}}],
  caps:[{t0:0.4,t1:3.4,text:'That ticket is real: finished in Jira.'},{t0:3.8,t1:7.9,text:'STALE the moment it closed. Before the outage.'}],
  chips:[{t0:0,t1:8.2,text:'LIVE SITE: Jira PAY board',tone:'live'}],
  vo:'That ticket is real, finished in Jira. The page turned STALE the moment it closed.'},

 {id:'rules',dur:10.5,kind:'mech',caps:[{t0:0.5,t1:4.8,text:'A step names something removed: STALE.'},{t0:5.2,t1:10.2,text:'A contact who left the team: STALE.'}],
  chips:[{t0:0,t1:10.5,text:'MOTION GRAPHIC: how the rules read',tone:'motion'}],
  vo:'Fixed rules, no AI in the verdict. A step naming something removed: stale. A contact who left the team: stale.'},

 {id:'fix',dur:17.3,kind:'footage',capPos:'top',
  segs:[
   {at:0,seg:{src:'cap/s7-fixpay.mp4',from:1.2,dur:3.4,speed:1.1,
     clicks:[{t:ck(2.11,1.2,1.1),...mid([710,238,64,24])}]}},
   {at:3.4,seg:{src:'cap/s7-fixpay.mp4',from:9.2,dur:5.4,speed:1,
     clicks:[{t:ck(11.63,9.2,1),...mid([744,606,141,32])}],
     cam:[{t:0,cx:1480,cy:700,s:1.5}],
     hl:[{t0:0.4,t1:2.1,x:1108,y:520,w:760,h:260,label:'DASHBOARD RENAME',tone:'blue'},{t0:2.1,t1:5.2,x:1108,y:900,w:228,h:66,tone:'blue'}]}},
   {at:8.8,seg:{src:'cap/s7-fixpay.mp4',from:25.6,dur:8.5,speed:1,
     cam:[{t:0,cx:1000,cy:420,s:1.8},{t:1.2,cx:1000,cy:420,s:1.8},{t:2.4,cx:1100,cy:540,s:1.15}],
     hl:[{t0:0.3,t1:4.8,x:1295,y:108,w:180,h:36,label:'VERSION 2',side:'bottom',tone:'ok'},{t0:3.2,t1:8.2,x:666,y:610,w:930,h:42,label:'STEP 5 FIXED',side:'right',tone:'ok'},{t0:4.2,t1:8.2,x:666,y:515,w:880,h:42,label:'STEP 3 NEEDS A PERSON',side:'right',tone:'stale'}]}}],
  caps:[{t0:0.3,t1:3.3,text:'Now fix it, from the same page.'},{t0:3.7,t1:7.0,text:'The dashboard was renamed, so the fix is known.'},{t0:7.4,t1:11.0,text:'One click applies it. A person approves.'},{t0:11.2,t1:13.6,text:'The page is now version 2, with a record.'},{t0:13.9,t1:17.1,text:'Step 3 needs a human, so the page stays STALE.'}],
  chips:[{t0:0,t1:17.3,text:LIVE,tone:'live'}],
  vo:'Now fix it. The dashboard was renamed, so the fix is known. One click applies it, with a person\u2019s approval. The page becomes version 2, with a record. Step 3 needs a human decision, so the page stays STALE.'},

 {id:'receipts',dur:9,kind:'footage',
  segs:[{at:0,seg:{src:'cap/s10-receipts.mp4',from:2.5,dur:9,
    clicks:[{t:ck(6.6,2.5,1),...mid([352,236,104,32])}],
    blur:[{x:936,y:494,w:290,h:330}],
    cam:[{t:0,cx:960,cy:540,s:1},{t:0.8,cx:1100,cy:520,s:1.3}],
    hl:[{t0:5.9,t1:7.7,x:696,y:355,w:640,h:78,label:'INTACT',side:'right',tone:'ok'},{t0:7.7,t1:8.9,x:528,y:494,w:1250,h:44,label:'TOP ROW: MIRA\u2019S FIX',side:'bottom',tone:'blue'}]}}],
  caps:[{t0:0.4,t1:3.6,text:'Every fix is logged. Nobody can quietly edit the log.'},{t0:4.0,t1:8.6,text:'Verify chain re-checks every record: intact.'}],
  chips:[{t0:0,t1:9,text:LIVE,tone:'live'}],
  vo:'Every fix leaves a record nobody can quietly edit. Verify chain: intact. The top row is the fix just applied.'},

 {id:'rovo',dur:21.5,kind:'footage',capPos:'top',
  segs:[
   {at:0,seg:{src:'cap/s9-rovo.mp4',from:1.2,dur:7.5,speed:1.6}},
   {at:7.5,seg:{src:'cap/s9-rovo.mp4',from:13.4,dur:4.6,speed:1.3,
     cam:[{t:0,cx:960,cy:540,s:1},{t:1.0,cx:1500,cy:620,s:1.25}]}},
   {at:12.1,seg:{src:'cap/s9-rovo.mp4',from:19.4,dur:2.65,speed:4,
     cam:[{t:0,cx:1500,cy:620,s:1.25}]}},
   {at:14.75,seg:{src:'cap/s9-rovo.mp4',from:30.2,dur:6.75,speed:1,
     cam:[{t:0,cx:1500,cy:440,s:1.25}],
     hl:[{t0:1.8,t1:6.5,x:1306,y:182,w:576,h:100,tone:'stale'}]}}],
  caps:[{t0:0.3,t1:3.8,text:'Or she just asks Rovo, Atlassian\u2019s AI assistant.'},{t0:4.0,t1:7.2,text:'Pick the Still True agent.'},{t0:7.8,t1:12.0,text:'Ask: can I trust the Payments runbook?'},{t0:12.3,t1:14.6,text:'It checks before it answers.'},{t0:15.2,t1:21.2,text:'\u201cNo, you cannot trust\u2026\u201d and it quotes the evidence.'}],
  chips:[{t0:0,t1:21.5,text:LIVE,tone:'live'},{t0:12.1,t1:14.75,text:'WAIT SKIPPED: 4x',tone:'speed'}],
  vo:'Mira can also just ask. Rovo is Atlassian\u2019s built-in AI assistant, and the Still True agent checks before it answers. Can I trust the payments runbook? No, it says, and quotes the same evidence. It never edits the page.'},

 {id:'end',dur:10,kind:'end',caps:[],chips:[{t0:0,t1:10,text:'MOTION GRAPHIC',tone:'motion'}],
  vo:'Mira would have known before the outage. Still True tells you a runbook is stale before the incident does.'},
];
export const TOTAL=beats.reduce((a,b)=>a+b.dur,0);
