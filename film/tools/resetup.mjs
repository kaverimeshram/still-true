
import {open,sleep} from './rec.mjs';
const S=await open(process.argv[2]);
await S.goto(process.argv[3],9000);
await S.waitText('Check now',40000);
await S.click('Demo',{sel:'[role=tab],button,a'});
await sleep(2000);
const body=()=>S.ev('document.body.innerText');
await S.click('Reset demo',{sel:'button'});
await S.waitText('Removed',90000); console.log('RESET:', (await body()).match(/Removed[^\n]*/)[0]);
await sleep(1500);
await S.click('Set up demo',{sel:'button'});
await S.waitText('Demo is ready',120000).catch(async()=>{console.log((await body()).slice(-600));});
const t=await body(); console.log('SETUP:', (t.match(/(Demo[^\n]*ready[^\n]*|Set up[^\n]*|Created[^\n]*|space[^\n]*created[^\n]*)/i)||[''])[0]); console.log(t.slice(t.indexOf('Demo\n')).slice(0,900));
S.close();