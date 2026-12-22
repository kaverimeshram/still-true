
import {open,sleep} from './rec.mjs';
const [id,scene]=process.argv.slice(2);
const OUT='/Users/kamal/codegeist-stilltrue/film/capture';
const DEV='https://one-atlas-d4p4w.atlassian.net', REV='https://stilltrue-review.atlassian.net';
const PAYD=DEV+'/wiki/spaces/SRE/pages/3080281/Payments+DB+failover';
const TLSR=REV+'/wiki/spaces/SRE/pages/163903/TLS+certificate+rotation';
const PAY2='https://stilltrue-review.atlassian.net/browse/PAY-2';
const KAFR=REV+'/wiki/spaces/SRE/pages/295258/Kafka+consumer+lag';
const S=await open(id);
const run={
async twg(){ // dev site, live Teamwork Graph
  await S.goto(PAYD,9000); await S.waitText('STALE (3)');
  await S.start('l1-twg'); S.mark('page'); await S.hold(1200);
  await S.wheel(700,500,380,22); await S.hold(900);
  const b=await S.box('pgbouncer-01',{sel:'code,span',exact:true}); S.mark('step3',{box:b}); await S.hold(2200);
  await S.wheel(700,500,-380,22); await S.hold(600);
  await S.click('STALE (3)',{exact:false}); await S.park();
  await S.waitText('What the graph says',60000); S.mark('popup'); await S.hold(3500);
  await S.popScroll(300,22); S.mark('scroll1'); await S.hold(2500);
  await S.popScroll(420,26); S.mark('scroll2'); await S.hold(2500);
  await S.popScroll(420,26); S.mark('scroll3'); await S.hold(3500);
  console.log(await S.ev('document.body.innerText.split("What the graph says").slice(1).join("##").slice(0,2500)'));
  await S.stop(OUT);
},
async rovo(){
  await S.goto(PAYD,9000); await S.waitText('STALE (3)');
  await S.start('l5-rovo'); await S.hold(900);
  await S.click('Ask Rovo',{sel:'button,a,[role=button]',exact:false}); await S.hold(2600);
  await S.click('Rovo',{sel:'span,div,button,h2,p',exact:true}); await S.hold(1100);
  await S.click('Search agents',{sel:'input'}); await S.type('Still True'); await S.hold(1400);
  await S.click('Still True (Confluence)',{sel:'span,div,button,[role=option],p'}); await S.hold(1800);
  const ta=await S.box('Ask, @mention, or / for actions',{sel:'p,div,span,textarea',exact:false}); await S.moveClick(ta,'ask'); await S.hold(400);
  await S.type('Can I trust the Payments DB failover runbook?'); await S.hold(600);
  S.mark('submit'); await S.key('Enter','Enter',13);
  await S.waitText('Response complete',90000); S.mark('reply'); await S.hold(4500);
  await S.stop(OUT);
},
async jira(){ // review site, Jira Done trigger
  await S.goto(PAY2,8000); await S.waitText('Backlog');
  await S.start('l4-jira'); S.mark('issue'); await S.hold(2200);
  const st=await S.box('Backlog',{sel:'button',exact:false}); S.mark('status',{box:st});
  await S.click('Backlog',{sel:'button',exact:false}); await S.hold(1500);
  await S.click('Done',{sel:'[role=option]',exact:true}); await S.waitText('Done',20000); await S.hold(2500);
  S.mark('done'); await S.stop(OUT);
  let c=0; for(let i=0;i<60&&!c;i++){await sleep(5000); c=await S.ev("fetch('/rest/api/3/issue/PAY-2/comment',{credentials:'include'}).then(r=>r.json()).then(j=>j.comments.length)");}
  if(!c) throw new Error('no comment after 5 min');
  await S.goto(PAY2,7000); await S.waitText('closing this item made a runbook step wrong',30000);
  await S.start('l4b-comment'); S.mark('comment'); await S.hold(1500);
  const cb=await S.box('closing this item made a runbook step wrong',{sel:'p,span,div',exact:false}); S.mark('comment-box',{box:cb}); await S.hold(5500);
  await S.click('Kafka consumer lag',{sel:'a',exact:false}); await S.waitText('STALE',45000); S.mark('runbook'); await S.hold(3500);
  await S.stop(OUT);
},
async jirac(){
  await S.goto(PAY2,10000); await S.wheel(700,500,250,8); await S.waitText('closing this item',40000); await S.wheel(700,500,-250,8); await sleep(800);
  await S.start('l4b-comment'); S.mark('comment'); await S.hold(1500);
  const cb=await S.box('closing this item made a runbook step wrong',{sel:'p,span',exact:false}); S.mark('comment-box',{box:cb}); await S.hold(5500);
  await S.goto(KAFR,3000); await S.waitText('STALE',60000); S.mark('runbook'); await S.hold(3500);
  await S.stop(OUT);
},
async dbg(){
  await S.goto(PAY2,10000); console.log('A',await S.ev('document.body.innerText.includes("closing this item")')); await S.wheel(700,500,250,8); await sleep(4000); console.log('B',await S.ev('document.body.innerText.includes("closing this item")')); await S.shot('/tmp/dbg.png');
},
async after(){
  await S.goto(TLSR,9000); await S.waitText('TRUSTED');
  await S.start('l3b-after'); S.mark('after'); await S.hold(1500);
  const s2=await S.box('acm-prod',{sel:'code,span',exact:true}); S.mark('step1-now',{box:s2}); await S.hold(3500);
  await S.stop(OUT);
},
async apply(){ // review site, demo dataset
  await S.goto(TLSR,9000); await S.waitText('STALE (1)');
  await S.start('l3-apply'); S.mark('page'); await S.hold(1200);
  const s1=await S.box('letsencrypt-staging',{sel:'code,span',exact:true}); S.mark('step1',{box:s1}); await S.hold(1800);
  await S.click('STALE (1)',{exact:false}); await S.park();
  await S.waitText('What the graph says',60000); S.mark('popup'); await S.hold(3200);
  await S.popScroll(260,16); await S.hold(1500); const ap=await S.box('Apply suggestion',{sel:'button',exact:false}); S.mark('apply-btn',{box:ap});
  await S.click('Apply suggestion',{sel:'button',exact:false});
  await S.waitText('Applied.',60000); S.mark('applied'); await S.hold(3500);
  console.log(await S.ev('document.body.innerText.split("Applied.")[1].slice(0,600)'));
  await S.goto(TLSR,8000); await S.waitText('acm-prod'); await S.waitText('TRUSTED');
  S.mark('after'); await S.hold(1500);
  const s2=await S.box('acm-prod',{sel:'code,span',exact:true}); S.mark('step1-now',{box:s2}); await S.hold(2800);
  await S.stop(OUT);
}
};
await run[scene]();
S.close(); console.log('done',scene);
