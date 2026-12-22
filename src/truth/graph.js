// Teamwork Graph reads for Still True. The queries are curated fields from the
// catalog (confluencePageOwners, atlassianTeamMembers, atlassianTeamsBySpace,
// spacesByAtlassianTeam, jiraSpaceWorkItems). request(query, variables) is
// api.asUser().requestTeamworkGraph in production, so every row is already
// filtered by what the viewing user may see.
//
// A scope the admin has not granted is not an error: rows are silently
// omitted. Each read therefore reports { status, rows } and the engine treats
// "ok with no rows" as UNKNOWN, never as clean.

export const PAGE_SIZE = 25;       // curated queries cap "first" at 25
export const MAX_PAGES = 12;       // 300 work items per project read
// ponytail: work-item reads stop at MAX_PAGES; the engine marks the result UNKNOWN when the last page still held post-review changes. Raise the cap or add a resolved-since filter if projects outgrow it.

const DENIED = /forbidden|unauthori[sz]ed|permission|access.denied|not.(permitted|allowed)|NEEDS_AUTHENTICATION|scope/i;

export const pageAri = (cloudId, pageId) => `ari:cloud:confluence:${cloudId}:page/${pageId}`;
export const spaceAri = (cloudId, spaceId) => `ari:cloud:confluence:${cloudId}:space/${spaceId}`;
export const projectAri = (cloudId, projectId) => `ari:cloud:jira:${cloudId}:project/${projectId}`;
export const isAri = (s) => /^ari:cloud:[a-z-]+:[^:]*:[a-z-]+\/.+/.test(String(s || ''));
const accountOf = (id) => /user\/(.+)$/.exec(id || '')?.[1] || id || null;

const USER = '... on AtlassianUser { id accountId name }';
const Q = {
  owners: `query StillTrue_Owners($id: ID!, $after: String) { confluencePageOwners(id: $id, first: ${PAGE_SIZE}, after: $after) { edges { node { ${USER} } } pageInfo { hasNextPage endCursor } } }`,
  members: `query StillTrue_Members($teamAri: ID!, $after: String) { atlassianTeamMembers(teamAri: $teamAri, first: ${PAGE_SIZE}, after: $after) { edges { node { ${USER} } } pageInfo { hasNextPage endCursor } } }`,
  work: `query StillTrue_Work($spaceAri: ID!, $after: String) { jiraSpaceWorkItems(spaceAri: $spaceAri, first: ${PAGE_SIZE}, after: $after) { edges { node { ... on JiraWorkItem { id key summary resolvedAt webUrl status { name statusCategory { key } } } } } pageInfo { hasNextPage endCursor } } }`,
  teams: `query StillTrue_Teams($spaceAri: ID!, $after: String) { atlassianTeamsBySpace(spaceAri: $spaceAri, first: ${PAGE_SIZE}, after: $after) { edges { node { ... on AtlassianTeam { id displayName } } } pageInfo { hasNextPage endCursor } } }`,
  spaces: `query StillTrue_Spaces($teamAri: ID!, $after: String) { spacesByAtlassianTeam(teamAri: $teamAri, first: ${PAGE_SIZE}, after: $after) { edges { node { __typename ... on JiraSpace { id key name } ... on ConfluenceSpace { id key name } } } pageInfo { hasNextPage endCursor } } }`,
};

/** One graph answer -> { nodes, hasNext, cursor } | { denied } | { failed }. */
export function readConnection({ status = 200, body = null, error = null }, field) {
  if (error) return error.status === 401 || error.status === 403 || DENIED.test(`${error.name} ${error.message}`)
    ? { denied: error.message || String(error.status) } : { failed: error.message || 'request failed' };
  const errors = body?.errors || [];
  const denied = errors.find((e) => DENIED.test(`${e?.message} ${JSON.stringify(e?.extensions || {})}`));
  if (status === 401 || status === 403 || (denied && !body?.data?.[field])) return { denied: denied?.message || `HTTP ${status}` };
  if (status >= 400 || (errors.length && !body?.data?.[field])) return { failed: errors[0]?.message || `HTTP ${status}` };
  const conn = body?.data?.[field];
  return { nodes: (conn?.edges || []).map((e) => e?.node).filter((n) => n && Object.keys(n).length), hasNext: !!conn?.pageInfo?.hasNextPage, cursor: conn?.pageInfo?.endCursor || null };
}

export function createGraph({ request, cache = new Map() }) {
  async function pages(query, field, variables, maxPages = MAX_PAGES) {
    const key = JSON.stringify([query, variables]);
    if (cache.has(key)) return cache.get(key);
    const run = (async () => {
      const nodes = [];
      let after = null, truncated = false;
      for (let i = 0; ; i += 1) {
        let answer;
        try {
          const response = await request(query, { ...variables, after });
          answer = readConnection({ status: response.status, body: await response.json().catch(() => null) }, field);
        } catch (error) { answer = readConnection({ error }, field); }
        if (answer.denied || answer.failed) console.error(`Teamwork Graph ${field} ${answer.denied ? 'denied' : 'failed'}: ${String(answer.denied || answer.failed).slice(0, 300)}`);
        if (answer.denied) return { status: 'denied', error: answer.denied, rows: [] };
        if (answer.failed) return { status: 'failed', error: answer.failed, rows: [] };
        nodes.push(...answer.nodes);
        if (!answer.hasNext) break;
        if (i + 1 >= maxPages) { truncated = true; break; }
        after = answer.cursor;
      }
      return { status: 'ok', rows: nodes, truncated };
    })();
    cache.set(key, run);
    return run;
  }

  const person = (n) => ({ accountId: n.accountId || accountOf(n.id), name: n.name || null });

  return {
    async owners(cloudId, pageId) {
      const r = await pages(Q.owners, 'confluencePageOwners', { id: pageAri(cloudId, pageId) });
      return { ...r, rows: r.rows.filter((n) => n.id || n.accountId).map(person) };
    },
    async members(teamAri, teamName) {
      if (!teamAri) return { status: 'unmapped', rows: [], detail: 'No owning team is set for this space.', fix: 'Open Runbook Health > Settings and pick the owning team.' };
      const r = await pages(Q.members, 'atlassianTeamMembers', { teamAri });
      return { ...r, teamName, rows: r.rows.filter((n) => n.id || n.accountId).map(person) };
    },
    async workItems(projectAris) {
      if (!projectAris?.length) return { status: 'unmapped', rows: [], detail: 'No Jira project is mapped to this space.', fix: 'Open Runbook Health > Settings and map the space to a Jira project.' };
      const reads = await Promise.all(projectAris.map((a) => pages(Q.work, 'jiraSpaceWorkItems', { spaceAri: a })));
      const bad = reads.find((r) => r.status !== 'ok');
      if (bad) return { status: bad.status, error: bad.error, rows: [] };
      const seen = new Map();
      for (const n of reads.flatMap((r) => r.rows)) {
        if (n.key && !seen.has(n.key)) seen.set(n.key, {
          key: n.key, summary: n.summary || '', statusCategory: n.status?.statusCategory?.key || null,
          statusName: n.status?.name || null, resolvedAt: n.resolvedAt || null, webUrl: n.webUrl || null,
        });
      }
      return { status: 'ok', rows: [...seen.values()], truncated: reads.some((r) => r.truncated) };
    },
    /** Settings picker: teams linked to a Confluence space, Jira projects linked to a team. */
    async teamsForSpace(ari) {
      const r = await pages(Q.teams, 'atlassianTeamsBySpace', { spaceAri: ari }, 2);
      return { ...r, rows: r.rows.filter((n) => n.id).map((n) => ({ ari: n.id, name: n.displayName || n.id })) };
    },
    async jiraProjectsForTeam(teamAri) {
      const r = await pages(Q.spaces, 'spacesByAtlassianTeam', { teamAri }, 2);
      return { ...r, rows: r.rows.filter((n) => n.__typename === 'JiraSpace' || /:project\//.test(n.id || '')).map((n) => ({ ari: n.id, key: n.key, name: n.name })) };
    },
  };
}
