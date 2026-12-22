
import {open,sleep} from './rec.mjs';
const [id,scene]=process.argv.slice(2);
const OUT='/Users/kamal/codegeist-stilltrue/film/capture';
const BASE='https://one-atlas-d4p4w.atlassian.net';
const HEALTH='https://one-atlas-d4p4w.atlassian.net/wiki/apps/3202e656-3a89-4243-ba8d-8c61536e5427/cdfcbe21-43c7-49e7-93b1-a9c826e6dd3b/runbook-health';
const PAGE={pay:BASE+'/wiki/spaces/SRE/pages/3080251/Payments+DB+failover',tls:BASE+'/wiki/spaces/SRE/pages/3506208/TLS+certificate+rotation'};
const S=await open(id);
const JIRA=BASE+'/jira/software/projects/PAY/boards/178';
const run={
async jira(){
  await S.goto(JIRA,11000); await S.waitText('PAY-1',60000);
  await S.start('s5-jira'); await S.hold(1500);
  const b=await S.box('Remove pgbouncer-01 from payments path',{exact:false}); S.mark('pay1',{box:b});
  await S.hold(5500); await S.stop(OUT);
},
async rovo(){
  await S.goto(PAGE.pay,9000); await S.waitText('STALE (2)');
  await S.start('s9-rovo'); await S.hold(900);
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
async fixpay(){
  await S.goto(PAGE.pay,9000); await S.waitText('STALE (3)');
  await S.start('s7-fixpay'); await S.hold(1000);
  await S.click('STALE (3)',{exact:false}); await S.park();
  await S.waitText('What the graph says',60000); S.mark('popup'); await S.hold(2200);
  await S.popScroll(430,26); S.mark('step5'); await S.hold(2600);
  const ap=await S.box('Apply suggestion',{sel:'button',exact:false,nth:1}); S.mark('apply-btn',{box:ap});
  await S.moveClick(ap,'Apply suggestion');
  await S.waitText('Applied.',60000); await S.hold(900); await S.popScroll(-900,30); S.mark('applied'); await S.hold(3800);
  console.log(await S.ev('document.body.innerText.split("Applied.")[1].slice(0,500)'));
  await S.goto(PAGE.pay,8000); await S.waitText('svc-payments-consumer');
  await S.wheel(700,500,380,22); S.mark('page-after'); await S.hold(3800);
  await S.stop(OUT);
},
async tls(){
  await S.goto(PAGE.tls,9000); await S.waitText('STALE (1)');
  await S.start('s7-tls'); await S.hold(1200);
  const s1=await S.box('letsencrypt-staging',{sel:'code,span',exact:true}); S.mark('step1',{box:s1}); await S.hold(1800);
  await S.click('STALE (1)',{exact:false}); await S.park();
  await S.waitText('What the graph says',60000); S.mark('popup'); await S.hold(3800);
  console.log(await S.ev('document.body.innerText.split("What the graph says")[1].slice(0,900)'));
  await S.popScroll(260,16); await S.hold(1500); const ap=await S.box('Apply suggestion',{sel:'button',exact:false}); S.mark('apply-btn',{box:ap});
  await S.click('Apply suggestion',{sel:'button',exact:false});
  await S.waitText('Applied.',60000); S.mark('applied'); await S.hold(3500);
  console.log(await S.ev('document.body.innerText.split("Applied.")[1].slice(0,900)'));
  await S.stop(OUT);
},
async verify(){
  await S.goto(PAGE.tls,9000); await S.waitText('acm-prod'); await S.waitText('TRUSTED');
  await S.start('s8-verify'); await S.hold(1800);
  const s1=await S.box('acm-prod',{sel:'code,span',exact:true}); S.mark('step1-now',{box:s1}); await S.hold(1800);
  await S.click('TRUSTED',{exact:false,sel:'span,div,button'}); await S.park();
  await S.waitText('Mark verified',60000); S.mark('popup'); await S.hold(2500);
  await S.popScroll(300,18,'Mark verified'); await S.hold(1200);
  await S.click('I reviewed every step',{exact:false,sel:'label,span,div'}); S.mark('ticked'); await S.hold(1500);
  await S.click('Mark verified',{sel:'button',exact:false}); await S.hold(3500); S.mark('verified');
  console.log(await S.ev('document.body.innerText.split("Mark verified")[0].slice(-700)'));
  await S.stop(OUT);
},
async receipts(){
  await S.goto(HEALTH,9000); await S.waitText('Check now',60000);
  await S.start('s10-receipts'); await S.hold(900);
  await S.click('Receipts',{sel:'[role=tab],button,a'}); await S.hold(3500);
  console.log(await S.ev('document.body.innerText.split("Receipts")[2]?.slice(0,900)'));
  await S.click('Verify chain',{sel:'button',exact:false});
  await S.waitText('Chain verified',60000); S.mark('verified'); await S.hold(4000);
  await S.stop(OUT);
},
async stakes(){
  await S.goto(PAGE.pay,9000); await S.waitText('STALE (3)');
  await S.start('s1-stakes'); S.mark('page-open');
  await S.hold(1500);
  await S.wheel(700,500,380,22); S.mark('scrolled'); await S.hold(2200);
  const b=await S.box('pgbouncer-01',{sel:'code,span',exact:true}); S.mark('step3',{box:b}); await S.hold(2600);
  await S.stop(OUT);
},
async health(){
  await S.goto(HEALTH,9000); await S.waitText('Check now',60000); await S.waitText('ALL (');
  await S.start('s2-health'); S.mark('open'); await S.hold(1200);
  await S.click('Space key, for example SRE (blank for all)',{sel:'input',exact:false});
  await S.type('SRE'); await S.hold(500);
  await S.click('Check now',{sel:'button'});
  await S.waitText('ALL (6)',60000); S.mark('listed'); await S.hold(1500);
  await S.wheel(700,500,330,18); S.mark('scrolled'); await S.hold(3200);
  await S.stop(OUT);
},
async byline(){
  await S.goto(PAGE.pay,9000); await S.waitText('STALE (3)');
  await S.start('s3-byline'); await S.hold(1200);
  await S.click('STALE (3)',{exact:false}); await S.park();
  await S.waitText('What the graph says',60000); S.mark('popup'); await S.hold(3800);
  await S.popScroll(430,26); S.mark('popup-scroll1'); await S.hold(3200);
  await S.popScroll(330,24); S.mark('popup-scroll2'); await S.hold(2600);
  await S.stop(OUT);
}
};
await run[scene]();
S.close(); console.log('done',scene);
