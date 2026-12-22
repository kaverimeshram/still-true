// Jira REST wrappers for the Done trigger. No viewer exists on a trigger, so these run as the app.
import api, { route } from '@forge/api';

export class JiraError extends Error {
  constructor(status, message) { super(message); this.name = 'JiraError'; this.status = status; }
}

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

async function call(path, options = {}) {
  const response = await api.asApp().requestJira(path, { headers: JSON_HEADERS, ...options });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error(`Jira ${options.method || 'GET'} ${String(path.value ?? path).split('?')[0]} answered ${response.status}: ${detail.slice(0, 300)}`);
    throw new JiraError(response.status, `Jira HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`);
  }
  return response.status === 204 ? null : response.json();
}

export const jira = {
  async getIssue(key) {
    const [i, info] = await Promise.all([
      call(route`/rest/api/3/issue/${key}?fields=summary,description,status,resolutiondate`),
      call(route`/rest/api/3/serverInfo`),
    ]);
    const f = i.fields || {};
    return {
      key: i.key, summary: f.summary || '', description: f.description || null,
      statusName: f.status?.name || null, statusCategory: f.status?.statusCategory?.key || null,
      resolvedAt: f.resolutiondate ? new Date(f.resolutiondate).toISOString() : null,
      // an app call answers with api.atlassian.com in `self`; serverInfo carries the site users browse
      origin: new URL(info.baseUrl).origin,
    };
  },

  /** adf: a complete ADF document. Returns the new comment id. */
  async addComment(key, adf) {
    const c = await call(route`/rest/api/3/issue/${key}/comment`, { method: 'POST', body: JSON.stringify({ body: adf }) });
    return String(c.id);
  },
};
