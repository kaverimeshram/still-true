// Still True storage: space config, runbook verdict cache, responder flags,
// dismissals, fix proposals and the SHA-256 hash-chained receipt ledger.
// kv interface: { get, set, delete, queryPrefix, claim(key, value) -> true when created }.
// The same store runs on Forge KVS (src/index.js) and on the in-memory kv in tests.
import { hashObject } from './hash.js';
import { DEFAULTS } from '../truth/engine.js';

export function createMemoryKv() {
  const map = new Map();
  return {
    async get(key) { return map.has(key) ? structuredClone(map.get(key)) : undefined; },
    async set(key, value) { map.set(key, structuredClone(value)); },
    async delete(key) { map.delete(key); },
    async claim(key, value) {
      if (map.has(key)) return false;
      map.set(key, structuredClone(value));
      return true;
    },
    async queryPrefix(prefix) {
      return [...map.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value: structuredClone(value) }));
    },
    _map: map,
  };
}

export const GENESIS = 'stilltrue-genesis';
export const RECEIPT_TYPES = ['verified', 'fix-applied', 'flag', 'dismiss'];
let fallbackSeq = 0;

export function createStore({ kv, now = () => new Date(), idGen }) {
  const nextId = idGen || ((p) => `${p}_${now().getTime().toString(36)}${(++fallbackSeq).toString(36)}`);
  const iso = () => now().toISOString();

  // The receipt key is claimed create-if-absent, so a concurrent append or a
  // stale meta:receipts moves on to the next seq instead of overwriting.
  async function appendReceipt(fields) {
    if (!RECEIPT_TYPES.includes(fields.type)) throw new Error(`unknown receipt type ${fields.type}`);
    let { seq, lastHash } = (await kv.get('meta:receipts')) || { seq: 0, lastHash: GENESIS };
    for (;;) {
      const receipt = { seq: seq + 1, prevHash: lastHash, at: iso(), ...fields };
      receipt.hash = hashObject(receipt);
      if (await kv.claim(`receipt:${String(receipt.seq).padStart(8, '0')}`, receipt)) {
        await kv.set('meta:receipts', { seq: receipt.seq, lastHash: receipt.hash });
        return receipt;
      }
      ({ seq, hash: lastHash } = await kv.get(`receipt:${String(receipt.seq).padStart(8, '0')}`));
    }
  }

  const store = {
    appendReceipt,
    nextId,

    async listReceipts({ pageId } = {}) {
      const rows = (await kv.queryPrefix('receipt:')).map((r) => r.value).sort((a, b) => a.seq - b.seq);
      return pageId ? rows.filter((r) => r.pageId === pageId) : rows;
    },

    async verifyChain() {
      const rows = await store.listReceipts();
      let prevHash = GENESIS, seq = 0;
      for (const r of rows) {
        const { hash, ...unsigned } = r;
        if (r.seq !== seq + 1) return { ok: false, atSeq: r.seq, reason: 'seq gap' };
        if (r.prevHash !== prevHash) return { ok: false, atSeq: r.seq, reason: 'prevHash mismatch' };
        if (hashObject(unsigned) !== hash) return { ok: false, atSeq: r.seq, reason: 'hash mismatch' };
        prevHash = hash; seq = r.seq;
      }
      const head = await kv.get('meta:receipts');
      if (head && (head.seq > seq || (head.seq === seq && head.lastHash !== prevHash))) {
        return { ok: false, atSeq: head.seq, reason: 'receipts missing after head' };
      }
      return { ok: true, receipts: rows.length, headHash: prevHash };
    },

    /** reviewedAt = newest verified receipt for the page, else the Last reviewed page property, else created date. */
    async reviewedFor(pageId, { property, createdAt }) {
      const verified = (await store.listReceipts({ pageId })).filter((r) => r.type === 'verified').pop();
      if (verified) return { at: verified.at, source: 'receipt' };
      if (property) return { at: property, source: 'page-property' };
      return { at: createdAt, source: 'created' };
    },

    async getConfig(spaceKey) {
      return { ...DEFAULTS, jiraProjects: [], owningTeamAri: null, owningTeamName: null, ...((await kv.get(`config:${spaceKey}`)) || {}), spaceKey };
    },
    async saveConfig(spaceKey, config) {
      const next = {
        jiraProjects: config.jiraProjects || [], owningTeamAri: config.owningTeamAri || null, owningTeamName: config.owningTeamName || null,
        reviewAgeDays: config.reviewAgeDays ?? DEFAULTS.reviewAgeDays, churnThreshold: config.churnThreshold ?? DEFAULTS.churnThreshold,
        changeVerbs: config.changeVerbs?.length ? config.changeVerbs : DEFAULTS.changeVerbs,
        ...(config.demo ? { demo: true } : {}),
      };
      await kv.set(`config:${spaceKey}`, next);
      return { ...next, spaceKey };
    },
    async rawConfig(spaceKey) { return (await kv.get(`config:${spaceKey}`)) || null; },
    async dropConfig(spaceKey) { await kv.delete(`config:${spaceKey}`); },
    async listConfigs() { return (await kv.queryPrefix('config:')).map((r) => ({ ...r.value, spaceKey: r.key.slice(7) })); },

    // Done work items the Jira trigger saw. check() reads them beside the graph rows.
    async saveJiraEvent(item) { await kv.set(`jiraevent:${item.key}`, item); },
    async dropJiraEvent(key) { await kv.delete(`jiraevent:${key}`); },
    async jiraEvents() { return (await kv.queryPrefix('jiraevent:')).map((r) => r.value); },
    // One Jira comment per work item and set of wrong steps: create-if-absent.
    async claimJiraComment(id) { return kv.claim(`jiracomment:${id}`, { at: iso() }); },
    async releaseJiraComment(id) { await kv.delete(`jiracomment:${id}`); },

    async cacheRunbook(record) { await kv.set(`runbook:${record.pageId}`, record); return record; },
    async getCached(pageId) { return kv.get(`runbook:${pageId}`); },
    async listCached() { return (await kv.queryPrefix('runbook:')).map((r) => r.value); },
    async dropCached(pageId) { await kv.delete(`runbook:${pageId}`); },

    async flagsFor(pageId) { return (await kv.queryPrefix(`flag:${pageId}:`)).map((r) => r.value).sort((a, b) => a.at.localeCompare(b.at)); },
    async addFlag({ pageId, stepIndex, note, accountId }) {
      const flag = { id: nextId('flag'), pageId, stepIndex, note, accountId, at: iso(), resolved: false };
      await kv.set(`flag:${pageId}:${flag.id}`, flag);
      return flag;
    },
    async resolveFlags(pageId) {
      for (const f of await store.flagsFor(pageId)) if (!f.resolved) await kv.set(`flag:${pageId}:${f.id}`, { ...f, resolved: true });
    },

    async dismissedFor(pageId, pageVersion) {
      const rows = (await kv.queryPrefix(`dismiss:${pageId}:`)).map((r) => r.value).filter((d) => d.pageVersion === pageVersion);
      return new Set(rows.map((d) => d.findingId));
    },
    async dismiss({ pageId, pageVersion, findingId, rule, reason, accountId }) {
      const record = { pageId, pageVersion, findingId, rule, reason, accountId, at: iso() };
      await kv.set(`dismiss:${pageId}:${findingId}`, record);
      return record;
    },
    async clearDismissals(pageId) { for (const r of await kv.queryPrefix(`dismiss:${pageId}:`)) await kv.delete(r.key); },

    /** One open proposal per identical edit: a second propose returns the first. */
    async createProposal({ pageId, stepIndex, before, after, rationale, source, createdBy }) {
      const sig = hashObject({ pageId, stepIndex, before, after }).slice(0, 16);
      const existing = await kv.get(`open:${sig}`);
      if (existing) { const p = await kv.get(`proposal:${existing}`); if (p?.status === 'open') return { proposal: p, created: false }; }
      const proposal = { id: nextId('prop'), pageId, stepIndex, before, after, rationale: rationale || '', source, status: 'open', createdBy, createdAt: iso(), sig };
      await kv.set(`proposal:${proposal.id}`, proposal);
      await kv.set(`open:${sig}`, proposal.id);
      return { proposal, created: true };
    },
    async getProposal(id) { return kv.get(`proposal:${id}`); },
    async proposalsFor(pageId) { return (await kv.queryPrefix('proposal:')).map((r) => r.value).filter((p) => p.pageId === pageId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); },
    async claimDecision(id, by) { return kv.claim(`decision:${id}`, { by, at: iso() }); },
    async releaseDecision(id) { await kv.delete(`decision:${id}`); },
    async settleProposal(proposal, status, by, extra = {}) {
      const next = { ...proposal, ...extra, status, decidedBy: by, decidedAt: iso() };
      await kv.set(`proposal:${proposal.id}`, next);
      await kv.delete(`open:${proposal.sig}`);
      return next;
    },

    async demoPages() { return (await kv.get('demo:pages')) || []; },
    async setDemoPages(list) { await kv.set('demo:pages', list); },
    async demoData() { return (await kv.get('demo:data')) || null; },
    async setDemoData(data) { await kv.set('demo:data', data); },
    async clearDemoData() { await kv.delete('demo:data'); },
  };
  return store;
}
