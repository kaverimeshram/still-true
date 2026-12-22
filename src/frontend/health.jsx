// Still True: Runbook Health (UI Kit, render: native). Every runbook the viewer can
// see, sorted by severity; settings per space, the receipt chain, and the demo loader.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Text, Heading, Button, Stack, Inline, Box, SectionMessage, DynamicTable, Textfield, Strong, Code,
  Tabs, Tab, TabList, TabPanel, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { FindingBody, adminSteps, card, day, safeText, verdictLozenge } from './common.jsx';

const FILTERS = ['ALL', 'STALE', 'UNKNOWN', 'REVIEW', 'TRUSTED'];
const Col = ({ children }) => <Stack space="space.200">{children}</Stack>;
const Notice = ({ n }) => (n ? <SectionMessage appearance={n.appearance}><Text>{safeText(n.text)}</Text></SectionMessage> : null);

function Runbooks({ notice, setNotice }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [space, setSpace] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (spaceKey) => {
    setBusy(true); setError(null);
    try {
      const r = await invoke('listRunbooks', { spaceKey: (spaceKey ?? space).trim() || undefined });
      if (r.ok === false) setError(r.errors.join('; ')); else setData(r);
    } catch (e) { setError(e.message || 'Could not list runbooks'); } finally { setBusy(false); }
  }, [space]);
  useEffect(() => { load(''); }, []);

  if (error) return <Col><SectionMessage appearance="error"><Text>{safeText(error)}</Text></SectionMessage><Button onClick={() => load()}>Retry</Button></Col>;
  if (!data) return <Text>Checking every runbook you can see against Jira work and team membership…</Text>;

  const rows = data.runbooks.filter((r) => filter === 'ALL' || r.verdict === filter);
  const counts = Object.fromEntries(FILTERS.map((f) => [f, f === 'ALL' ? data.runbooks.length : data.runbooks.filter((r) => r.verdict === f).length]));
  const graphSilent = data.runbooks.some((r) => r.findings.some((f) => f.rule === 'UNKNOWN' && /returned no rows|denied|failed/.test(f.evidence.detail || '')));

  return (
    <Col>
      <Notice n={notice} />
      {graphSilent ? <SectionMessage appearance="warning" title="The graph was silent for some runbooks"><Stack space="space.100"><Text>Those runbooks show UNKNOWN, not TRUSTED.</Text>{adminSteps}</Stack></SectionMessage> : null}
      <Inline space="space.100" alignBlock="center">
        <Textfield placeholder="Space key, for example SRE (blank for all)" value={space} onChange={(e) => setSpace(e.target.value)} />
        <Button isDisabled={busy} onClick={() => load()}>Check now</Button>
      </Inline>
      <Inline space="space.100">
        {FILTERS.map((f) => <Button key={f} appearance={filter === f ? 'primary' : 'default'} onClick={() => setFilter(f)}>{`${f} (${counts[f]})`}</Button>)}
      </Inline>
      {data.runbooks.length === 0 ? (
        <SectionMessage appearance="info" title="No runbooks found">
          <Stack space="space.050">
            <Text>Still True checks pages that carry the label <Code>runbook</Code>.</Text>
            <Text>1. Open a runbook page in Confluence. 2. Add the label runbook (page menu, Labels). 3. Come back and press Check now.</Text>
            <Text>No runbooks yet? Open the Demo tab and load the labelled demo runbooks.</Text>
          </Stack>
        </SectionMessage>
      ) : (
        <DynamicTable
          head={{ cells: [
            { key: 'v', content: 'Verdict' }, { key: 't', content: 'Runbook' }, { key: 'p', content: 'Linked Jira' },
            { key: 'f', content: 'Top finding' }, { key: 'r', content: 'Reviewed' }, { key: 'o', content: 'Owner' }, { key: 'd', content: '' },
          ] }}
          rows={rows.map((r) => ({
            key: r.pageId,
            cells: [
              { key: 'v', content: verdictLozenge(r.verdict, r.label) },
              { key: 't', content: `${safeText(r.title)} (${safeText(r.spaceKey || '')})` },
              { key: 'p', content: (r.projects || []).map(safeText).join(', ') || 'none mapped' },
              { key: 'f', content: r.findings[0] ? safeText(`${r.findings[0].rule}: ${(r.findings[0].evidence.summary || r.findings[0].evidence.detail || r.findings[0].evidence.name || r.findings[0].evidence.note || '').slice(0, 80)}`) : 'none' },
              { key: 'r', content: r.reviewedAt ? `${day(r.reviewedAt)} (${r.reviewedSource})` : 'n/a' },
              { key: 'o', content: (r.owners || []).map(safeText).join(', ') || 'unknown' },
              { key: 'd', content: <Button onClick={() => setSelected(r)}>Details</Button> },
            ],
          }))}
        />
      )}
      {data.truncated ? <Text>Showing the first 20 runbooks. Pick a space to narrow the list.</Text> : null}
      <ModalTransition>
        {selected ? (
          <Modal onClose={() => setSelected(null)}>
            <ModalHeader><ModalTitle>{safeText(selected.title)}</ModalTitle></ModalHeader>
            <ModalBody>
              <Stack space="space.150">
                <Inline space="space.100">{verdictLozenge(selected.verdict, selected.label)}<Text>Last reviewed {day(selected.reviewedAt)} ({selected.reviewedSource}), checked {selected.computedAt}.</Text></Inline>
                {selected.findings.length ? selected.findings.map((f) => <Box key={f.id || f.rule} xcss={card}><FindingBody f={f} /></Box>) : <Text>No findings.</Text>}
                <Text>Open the page in Confluence and use the Still True byline to apply a suggestion, flag a step or mark it verified.</Text>
              </Stack>
            </ModalBody>
            <ModalFooter><Button onClick={() => setSelected(null)}>Close</Button></ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Col>
  );
}

function Settings({ setNotice }) {
  const [spaceKey, setSpaceKey] = useState('');
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState({ owningTeamAri: '', owningTeamName: '', projects: '', reviewAgeDays: '180', churnThreshold: '15' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const detect = async () => {
    setBusy(true); setError(null);
    try {
      const r = await invoke('getSettings', { spaceKey: spaceKey.trim() });
      if (r.ok === false) { setError(r.errors.join('; ')); setInfo(null); return; }
      setInfo(r);
      const c = r.config;
      setForm({
        owningTeamAri: c.owningTeamAri || r.teams[0]?.ari || '', owningTeamName: c.owningTeamName || r.teams[0]?.name || '',
        projects: (c.jiraProjects || []).map((p) => p.key || p.ari).join(', ') || (r.teams[0]?.projects || []).map((p) => p.key).join(', '),
        reviewAgeDays: String(c.reviewAgeDays), churnThreshold: String(c.churnThreshold),
      });
    } catch (e) { setError(e.message || 'Could not read the space'); } finally { setBusy(false); }
  };
  const save = async () => {
    setBusy(true);
    try {
      const r = await invoke('saveSettings', { spaceKey: spaceKey.trim(), ...form, reviewAgeDays: Number(form.reviewAgeDays), churnThreshold: Number(form.churnThreshold) });
      if (r.ok === false) setError(r.errors.join('; '));
      else { setError(null); setNotice({ appearance: 'success', text: `Saved settings for ${spaceKey.trim()}. Re-check the Runbooks tab.` }); await detect(); }
    } catch (e) { setError(e.message || 'Could not save'); } finally { setBusy(false); }
  };

  return (
    <Col>
      <Text>Map a Confluence space to the Jira projects whose Done work should contradict its runbooks, and to the team that owns it. Only a space admin can save.</Text>
      <Inline space="space.100" alignBlock="center">
        <Textfield placeholder="Space key, for example SRE" value={spaceKey} onChange={(e) => setSpaceKey(e.target.value)} />
        <Button appearance="primary" isDisabled={busy || !spaceKey.trim()} onClick={detect}>Detect teams and projects</Button>
      </Inline>
      {error ? <SectionMessage appearance="error"><Text>{safeText(error)}</Text></SectionMessage> : null}
      {info ? (
        <Stack space="space.150">
          {!info.canAdmin ? <SectionMessage appearance="warning"><Text>You are not an admin of {safeText(info.space.key)}, so you can read these settings but not save them.</Text></SectionMessage> : null}
          {info.teamsStatus !== 'ok' ? <SectionMessage appearance="warning" title="Teams could not be read">{info.teamsError ? <Text>{safeText(info.teamsError)}</Text> : null}{adminSteps}</SectionMessage> : null}
          {info.teamsStatus === 'ok' && info.teams.length === 0 ? <SectionMessage appearance="info"><Text>No team is linked to this space in Atlassian Teams. Link a team to the space, or paste a team ARI below.</Text></SectionMessage> : null}
          {info.teams.map((t) => (
            <Box key={t.ari} xcss={card}>
              <Stack space="space.100">
                <Text><Strong>{safeText(t.name)}</Strong> linked to this space</Text>
                <Text>Jira projects linked to this team: {t.projects.map((p) => p.key).join(', ') || 'none'}</Text>
                <Button onClick={() => setForm({ ...form, owningTeamAri: t.ari, owningTeamName: t.name, projects: t.projects.map((p) => p.key).join(', ') })}>Use this team and its projects</Button>
              </Stack>
            </Box>
          ))}
          <Text>Owning team ARI</Text>
          <Textfield value={form.owningTeamAri} onChange={(e) => setForm({ ...form, owningTeamAri: e.target.value })} />
          <Text>Jira projects (keys linked to the team, or project ARIs, comma separated)</Text>
          <Textfield value={form.projects} onChange={(e) => setForm({ ...form, projects: e.target.value })} />
          <Text>Review age in days (REVIEW when older)</Text>
          <Textfield value={form.reviewAgeDays} onChange={(e) => setForm({ ...form, reviewAgeDays: e.target.value })} />
          <Text>Churn threshold (REVIEW when this many work items finished since the review)</Text>
          <Textfield value={form.churnThreshold} onChange={(e) => setForm({ ...form, churnThreshold: e.target.value })} />
          <Button appearance="primary" isDisabled={busy || !info.canAdmin} onClick={save}>Save settings</Button>
        </Stack>
      ) : null}
    </Col>
  );
}

function Receipts() {
  const [rows, setRows] = useState(null);
  const [chain, setChain] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(async () => {
    try { const r = await invoke('listReceipts', {}); if (r.ok === false) setError(r.errors.join('; ')); else setRows(r.receipts); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const verify = async () => { try { setChain(await invoke('verifyReceipts', {})); } catch (e) { setChain({ ok: false, reason: e.message }); } };
  if (error) return <SectionMessage appearance="error"><Text>{safeText(error)}</Text></SectionMessage>;
  if (!rows) return <Text>Loading receipts…</Text>;
  return (
    <Col>
      <Text>Every fix, flag, dismissal and verification is a SHA-256 hash-chained receipt. Edit or remove one and the chain stops verifying.</Text>
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" onClick={verify}>Verify chain</Button>
        {chain ? <SectionMessage appearance={chain.ok ? 'success' : 'error'}><Text>{chain.ok ? `Chain verified: ${chain.receipts} receipt(s), head ${chain.headHash.slice(0, 16)}` : `Chain broken at receipt ${chain.atSeq ?? '?'}: ${safeText(chain.reason)}`}</Text></SectionMessage> : null}
      </Inline>
      {rows.length === 0 ? <Text>No receipts yet.</Text> : (
        <DynamicTable
          head={{ cells: [{ key: 's', content: '#' }, { key: 't', content: 'Type' }, { key: 'p', content: 'Page' }, { key: 'v', content: 'Version' }, { key: 'a', content: 'Actor' }, { key: 'w', content: 'When' }, { key: 'h', content: 'Hash' }] }}
          rows={rows.map((r) => ({ key: String(r.seq), cells: [
            { key: 's', content: String(r.seq) }, { key: 't', content: r.type }, { key: 'p', content: r.pageId }, { key: 'v', content: String(r.pageVersion ?? '') },
            { key: 'a', content: safeText(r.actor) }, { key: 'w', content: r.at }, { key: 'h', content: r.hash.slice(0, 12) },
          ] }))}
        />
      )}
    </Col>
  );
}

function Demo({ setNotice }) {
  const [f, setF] = useState({ spaceKey: '', contactAccountId: '', contactName: 'Priya Nair' });
  const [busy, setBusy] = useState(false);
  const run = async (fn, ok) => {
    setBusy(true);
    try {
      const r = await fn();
      setNotice(r.ok === false ? { appearance: 'error', text: r.errors.join('; ') } : { appearance: 'success', text: ok(r) });
    } catch (e) { setNotice({ appearance: 'error', text: e.message || 'failed' }); } finally { setBusy(false); }
  };
  return (
    <Col>
      <Text>Loads six fictional runbooks (labelled DEMO DATA) into a space you administer, each with a Last reviewed date months back. Pair them with the PAY work items from the Jira seed script to see three go STALE.</Text>
      <Textfield placeholder="Space key you administer, for example SRE" value={f.spaceKey} onChange={(e) => setF({ ...f, spaceKey: e.target.value })} />
      <Text>Escalation contact on the Payments and DR pages. Use the account id of someone who is not in the owning team to see the escalation finding.</Text>
      <Textfield placeholder="Contact account id (blank uses you)" value={f.contactAccountId} onChange={(e) => setF({ ...f, contactAccountId: e.target.value })} />
      <Textfield placeholder="Contact name shown on the page" value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} />
      <Inline space="space.100">
        <Button appearance="primary" isDisabled={busy || !f.spaceKey.trim()} onClick={() => run(() => invoke('loadDemo', { ...f, spaceKey: f.spaceKey.trim(), contactAccountId: f.contactAccountId.trim() || undefined }), (r) => `Created ${r.created.length} demo runbook(s), reused ${r.reused.length}.`)}>Load demo runbooks</Button>
        <Button isDisabled={busy} onClick={() => run(() => invoke('purgeDemo', {}), (r) => `Removed ${r.removed.length} demo page(s). Receipts stay in the chain.`)}>Purge demo</Button>
      </Inline>
    </Col>
  );
}

const App = () => {
  const [notice, setNotice] = useState(null);
  return (
    <Stack space="space.200">
      <Heading size="large">Still True: Runbook Health</Heading>
      <Text>Is this runbook still true? Every verdict is computed now, from what shipped in Jira and who is still on the team, and quotes both sides.</Text>
      <Notice n={notice} />
      <Tabs id="still-true-tabs">
        <TabList><Tab>Runbooks</Tab><Tab>Settings</Tab><Tab>Receipts</Tab><Tab>Demo</Tab></TabList>
        <TabPanel><Runbooks notice={null} setNotice={setNotice} /></TabPanel>
        <TabPanel><Settings setNotice={setNotice} /></TabPanel>
        <TabPanel><Receipts /></TabPanel>
        <TabPanel><Demo setNotice={setNotice} /></TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(<App />);
