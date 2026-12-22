// Jira Done trigger. A work item moving to Done is re-checked against every runbook:
// each step the item's change makes wrong is named in ONE comment on the item, with a link to the page.
import { hashObject } from '../core/hash.js';
import { contradiction, isChange } from './engine.js';
import { parsePage, textOf } from './adf.js';

const blockLines = (n) => (['bulletList', 'orderedList'].includes(n.type) ? (n.content || []).map(textOf) : [textOf(n)]);
/** Plain text of a Jira description (ADF or string), one block or list item per line. */
export const descriptionText = (d) => (typeof d === 'string' ? d : (d?.content || []).flatMap(blockLines).join('\n'));

const text = (t, marks) => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const para = (...content) => ({ type: 'paragraph', content });

export function commentBody(hits, origin) {
  const items = hits.map(({ pageId, title, spaceKey, f }) => para(
    text(title, [{ type: 'link', attrs: { href: `${origin}/wiki/spaces/${spaceKey}/pages/${pageId}` } }]),
    text(` (space ${spaceKey}), ${f.step.label}: "${f.step.text.slice(0, 160)}" still names `),
    text(f.token, [{ type: 'code' }]),
    text(f.suggestion?.basis === 'rename' ? `. Fix: change it to ${f.suggestion.after}.` : '. Nobody has said what replaces it.'),
  )).map((p) => ({ type: 'listItem', content: [p] }));
  return { version: 1, type: 'doc', content: [
    para(text(`Still True: closing this item made ${hits.length === 1 ? 'a runbook step' : `${hits.length} runbook steps`} wrong.`)),
    { type: 'bulletList', content: items },
    para(text('Open the page and use the Still True byline to apply the suggestion or dismiss it with a reason.')),
  ] };
}

export function createJiraTrigger({ confluence, jira, store, now = () => new Date() }) {
  return async function onIssueUpdated(event) {
    const key = event?.issue?.key;
    if (!key) return { skipped: 'no issue in the event' };
    if (!(event.changelog?.items || []).some((i) => i.field === 'status')) return { skipped: 'not a status change' };
    const issue = await jira.getIssue(key);
    if (issue.statusCategory !== 'done') { await store.dropJiraEvent(key); return { skipped: `${key} is not Done` }; }
    const item = {
      key, summary: issue.summary, description: descriptionText(issue.description), statusName: issue.statusName, statusCategory: 'done',
      resolvedAt: issue.resolvedAt || now().toISOString(), webUrl: `${issue.origin}/browse/${key}`, source: 'jira-event',
    };
    await store.saveJiraEvent(item);
    if (!isChange(item.summary)) return { saved: true, commented: false, reason: 'the summary names no change' };

    const hits = [];
    for (const found of await confluence.searchRunbooks({ limit: 50 })) {
      const page = await confluence.getPage(found.id);
      const parsed = parsePage(page.doc);
      const reviewed = await store.reviewedFor(found.id, { property: parsed.lastReviewed, createdAt: page.createdAt });
      if (!(Date.parse(item.resolvedAt) > Date.parse(reviewed.at))) continue;
      for (const step of parsed.steps) {
        const f = contradiction(step, item);
        if (f) hits.push({ pageId: found.id, title: page.title, spaceKey: found.spaceKey, f });
      }
    }
    if (!hits.length) return { saved: true, commented: false, reason: 'no runbook step names it' };

    const id = hashObject({ key, steps: hits.map((h) => `${h.pageId}:${h.f.step.index}`).sort() }).slice(0, 16);
    if (!(await store.claimJiraComment(id))) return { saved: true, commented: false, reason: 'already commented' };
    try {
      const commentId = await jira.addComment(key, commentBody(hits, issue.origin));
      return { saved: true, commented: true, commentId, steps: hits.length };
    } catch (e) {
      await store.releaseJiraComment(id);
      throw e;
    }
  };
}
