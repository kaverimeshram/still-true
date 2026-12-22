// Seeds the PAY demo project for Still True with 30 labelled work items (14 Done,
// 4 of them contradicting the demo runbooks). Run once by the site owner:
//   JIRA_SITE=https://your-site.atlassian.net JIRA_EMAIL=you@example.com JIRA_API_TOKEN=... node seed/jira-seed.mjs
// or put the three variables in a gitignored .env file next to package.json.
//   --dry    print the plan, touch nothing, needs no credentials
//   --force  create items even when the project already holds seeded ones
// The token is read from the environment, sent only to your own Jira site and never printed.
import { existsSync, readFileSync } from 'node:fs';
import { buildPlan, DEMO_LABEL } from './jira-plan.mjs';

const args = new Set(process.argv.slice(2));
const plan = buildPlan();

if (args.has('--dry')) {
  plan.forEach((p, i) => console.log(`${String(i + 1).padStart(2)} ${p.done ? 'Done' : 'Open'} ${p.summary}`));
  console.log(`${plan.length} items, ${plan.filter((p) => p.done).length} Done, ${plan.filter((p) => p.contradicts).length} contradicting the demo runbooks`);
  process.exit(0);
}

if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = /^\s*(JIRA_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const { JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
if (!JIRA_SITE || !JIRA_EMAIL || !JIRA_API_TOKEN) {
  console.error('Set JIRA_SITE, JIRA_EMAIL and JIRA_API_TOKEN (environment or .env).');
  process.exit(2);
}
const base = JIRA_SITE.replace(/\/+$/, '');
const auth = `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64')}`;

async function jira(path, { method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok && !(method === 'GET' && res.status === 404)) throw new Error(`${method} ${path} -> HTTP ${res.status} ${text.slice(0, 300)}`);
  return { status: res.status, json };
}
const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

const me = (await jira('/rest/api/3/myself')).json;
let project = await jira('/rest/api/3/project/PAY');
if (project.status === 404) {
  await jira('/rest/api/3/project', { method: 'POST', body: {
    key: 'PAY', name: 'Payments (Still True demo)', projectTypeKey: 'software',
    projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-agility-kanban', leadAccountId: me.accountId, assigneeType: 'PROJECT_LEAD',
  } });
  console.log('Created project PAY');
}
const existing = (await jira('/rest/api/3/search/jql', { method: 'POST', body: { jql: `project = PAY AND labels = "${DEMO_LABEL}"`, fields: ['summary'], maxResults: 1 } })).json;
if (existing.issues?.length && !args.has('--force')) {
  console.log('PAY already holds seeded work items. Nothing created. Use --force to add another set.');
  process.exit(0);
}
const types = (await jira('/rest/api/3/issue/createmeta/PAY/issuetypes?maxResults=50')).json.issueTypes || [];
const type = types.find((t) => t.name === 'Task') || types.find((t) => !t.subtask);
if (!type) throw new Error('PAY has no issue type you can create');

async function moveToDone(key) {
  for (let step = 0; step < 4; step += 1) {
    const { transitions } = (await jira(`/rest/api/3/issue/${key}/transitions`)).json;
    const done = transitions.find((t) => t.to?.statusCategory?.key === 'done');
    const next = done || transitions.find((t) => t.to?.statusCategory?.key === 'indeterminate');
    if (!next) throw new Error(`no transition towards Done on ${key}`);
    await jira(`/rest/api/3/issue/${key}/transitions`, { method: 'POST', body: { transition: { id: next.id } } });
    if (done) return;
  }
  throw new Error(`${key} did not reach Done`);
}

for (const item of plan) {
  const { json } = await jira('/rest/api/3/issue', { method: 'POST', body: { fields: {
    project: { key: 'PAY' }, issuetype: { id: type.id }, summary: item.summary, labels: [DEMO_LABEL],
    description: adf('Fictional work item created by the Still True demo seed.'),
  } } });
  if (item.done) await moveToDone(json.key);
  console.log(`${json.key} ${item.done ? 'Done' : 'Open'} ${item.summary}`);
}
console.log(`Seeded ${plan.length} work items in PAY on ${base}`);
