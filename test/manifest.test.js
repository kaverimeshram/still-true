import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parse } from 'yaml';
import * as handlers from '../src/index.js';

const m = parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'));
const mod = m.modules;

test('every function handler is an exported function of src/index.js', () => {
  assert.ok(mod.function.length >= 5);
  for (const f of mod.function) {
    const name = f.handler.split('.')[1];
    assert.equal(typeof handlers[name], 'function', `${f.key} -> ${f.handler}`);
  }
});

test('modules reference functions, resources and actions that exist', () => {
  const fnKeys = new Set(mod.function.map((f) => f.key));
  const resKeys = new Set(m.resources.map((r) => r.key));
  const actionKeys = new Set(mod.action.map((a) => a.key));
  for (const [type, list] of Object.entries(mod)) {
    for (const item of list) {
      if (item.resolver?.function) assert.ok(fnKeys.has(item.resolver.function), `${type}/${item.key} resolver`);
      if (item.dynamicProperties?.function) assert.ok(fnKeys.has(item.dynamicProperties.function), `${type}/${item.key} dynamicProperties`);
      if (type === 'action') assert.ok(fnKeys.has(item.function), `action ${item.key} function`);
      if (item.resource && !String(item.resource).startsWith('resource:')) assert.ok(resKeys.has(item.resource), `${type}/${item.key} resource`);
    }
  }
  for (const a of mod['rovo:agent'][0].actions) assert.ok(actionKeys.has(a), `agent action ${a}`);
  const mcp = mod['rovo:mcp'];
  assert.equal(mcp.length, 1, 'at most one rovo:mcp module');
  assert.ok(mcp[0].tools.length <= 50 && mcp[0].name.length <= 30);
  for (const t of mcp[0].tools) assert.ok(actionKeys.has(t), `mcp tool ${t}`);
  for (const r of m.resources) assert.ok(existsSync(new URL(`../${r.path}`, import.meta.url)), r.path);
});

test('the MCP exposes only read-only tools; propose-fix stays agent-only', () => {
  const verbs = Object.fromEntries(mod.action.map((a) => [a.key, a.actionVerb]));
  for (const t of mod['rovo:mcp'][0].tools) assert.equal(verbs[t], 'GET', t);
  assert.ok(!mod['rovo:mcp'][0].tools.includes('propose-fix'));
});

test('app block: rovo metadata within limits, runtime, no licensing, no egress, unique valid scopes', () => {
  const { rovo, runtime } = m.app;
  assert.ok(rovo.tag.length <= 8 && rovo.description.length <= 100 && rovo.keywords.join('').length <= 50);
  assert.equal(runtime.name, 'nodejs24.x');
  assert.equal(m.app.licensing, undefined);
  assert.equal(m.permissions.external, undefined);
  assert.equal(m.remotes, undefined);
  const scopes = m.permissions.scopes;
  assert.equal(new Set(scopes).size, scopes.length);
  for (const needed of ['storage:app', 'read:page:confluence', 'write:page:confluence', 'read:graph:issue:jira', 'read:graph:user:atlassian', 'read:graph:team:atlassian', 'read:graph:page:confluence', 'write:space:confluence']) {
    assert.ok(scopes.includes(needed), needed);
  }
  for (const jiraScope of ['read:jira-work', 'write:jira-work']) assert.ok(scopes.includes(jiraScope), jiraScope);
});

test('the Done trigger listens to Jira work item updates and points at an exported handler', () => {
  assert.equal(mod.trigger.length, 1);
  assert.deepEqual(mod.trigger[0].events, ['avi:jira:updated:issue']);
  const fn = mod.function.find((f) => f.key === mod.trigger[0].function);
  assert.equal(fn.handler, 'index.onJiraIssueUpdated');
});

test('the agent description carries the product tagline within the rovo limit', () => {
  assert.ok(m.app.rovo.description.startsWith('Finds the runbook step your last Jira change made wrong'));
  assert.match(mod['rovo:agent'][0].description.replace(/\s+/g, ' '), /^Finds the runbook step your last Jira change made wrong, and the escalation contact who already left\./);
});

test('agent prompt names the tools and the never-say-safe rule', () => {
  const prompt = readFileSync(new URL('../resource/agent/prompts/agent-prompt.txt', import.meta.url), 'utf8');
  for (const t of ['check-runbook', 'list-stale-runbooks', 'propose-fix']) assert.match(prompt, new RegExp(t));
  assert.match(prompt, /never say a runbook is safe or trusted unless/i);
});
