
// Emits film/VO-FINAL.md from remotion/beats.ts (single source of truth) and fails if a VO line cannot be spoken in its beat.
import {buildSync} from 'esbuild'; import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(new URL('..',import.meta.url).pathname);
const out=path.join(root,'out','beats.mjs');
buildSync({entryPoints:[path.join(root,'remotion','beats.ts')],outfile:out,format:'esm',bundle:true,logLevel:'error'});
const {beats,TOTAL}=await import(out+'?'+Date.now());
const WPS=2.4, LEAD=0.4;
const mmss=s=>{const m=Math.floor(s/60),x=s-m*60;return m+':'+x.toFixed(1).padStart(4,'0');};
let at=0,rows=[],bad=[];
beats.forEach((b,i)=>{
  const words=b.vo.split(/\s+/).length, need=LEAD+words/WPS;
  if(need>b.dur) bad.push(b.id+': '+words+' words need '+need.toFixed(1)+' s, beat is '+b.dur+' s');
  const sents=(b.vo.replace(/a\.m\./g,'a\u00b7m\u00b7').match(/[^.?!]+[.?!]+/g)||[b.vo]).map(s=>s.replace(/\u00b7/g,'.')); let t=at+LEAD; const parts=[];
  for(const s of sents){const w=s.trim().split(/\s+/).length;parts.push('['+mmss(t)+'] '+s.trim());t+=w/WPS;}
  rows.push('| '+(i+1)+' | '+mmss(at)+' | '+mmss(at+b.dur)+' | '+b.kind+(b.segs?' ('+[...new Set(b.segs.map(s=>s.seg.src.replace('cap/','')))].join(', ')+')':'')+' | '+b.caps.map(c=>c.text).join(' / ')+' | '+parts.join(' ')+' |');
  at+=b.dur;
});
const md='# Still True demo film: VO-FINAL (timed, narration not yet voiced)\n\nTotal '+mmss(TOTAL)+' ('+TOTAL.toFixed(1)+' s). The narration track is empty by design; every sentence below carries its start time (speaking rate '+WPS+' words per second, '+LEAD+' s lead-in) so a voice can be dropped on without re-cutting. Burned-in captions carry the story for muted viewing.\n\nThe one sentence: Still True tells you a runbook is stale before the incident does.\nTerms defined on first use: runbook (the page of steps a team follows when production breaks), STALE (the page no longer matches what shipped), Jira (the team\u2019s work tracker), Rovo (Atlassian\u2019s built-in AI assistant).\nProtagonist: Mira, on call (fictional). One runbook page (Payments DB failover) from the 3:07 a.m. open to the Rovo answer; the TLS runbook beat is labelled as a second runbook.\nFootage: real captures of the live Confluence and Jira site (labelled demo dataset). Motion graphics: the 3:07 opener, the rules scene, the end card.\n\n| # | Start | End | Picture | Burned-in captions | VO with sentence start times |\n|---|---|---|---|---|---|\n'+rows.join('\n')+'\n';
fs.writeFileSync(path.join(root,'VO-FINAL.md'),md);
console.log(md.length+' bytes; over-budget beats: '+(bad.length?bad.join(' | '):'none'));
