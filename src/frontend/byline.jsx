// Still True byline popup (UI Kit, render: native). The byline title shows the
// cached verdict; opening this popup re-checks the page live, as the viewer.
import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Text, Heading, Button, Stack, Inline, Box, SectionMessage, Checkbox, Textfield, Strong, Code,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { FindingBody, adminSteps, card, day, safeText, verdictLozenge } from './common.jsx';

const App = () => {
  const [rb, setRb] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('main');
  const [confirmed, setConfirmed] = useState(false);
  const [flag, setFlag] = useState({ step: '', note: '' });
  const [dismissing, setDismissing] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setError(null);
    const r = await invoke('getRunbook', {});
    if (r.ok === false) setError(r.errors.join('; ')); else setRb(r.runbook);
  }, []);
  useEffect(() => { load().catch((e) => setError(e.message || 'Could not check this page')); }, [load]);

  const act = async (fn, success) => {
    setBusy(true); setNotice(null);
    try {
      const r = await fn();
      if (r.ok === false) setNotice({ appearance: 'error', text: r.errors.join('; ') });
      else { if (success) setNotice({ appearance: 'success', text: success(r) }); if (r.runbook) setRb(r.runbook); else await load(); }
      return r;
    } catch (e) { setNotice({ appearance: 'error', text: e.message || 'action failed' }); return null; } finally { setBusy(false); }
  };

  if (error) {
    return (
      <Stack space="space.200">
        <SectionMessage appearance="error"><Text>{safeText(error)}</Text></SectionMessage>
        <Button onClick={() => load().catch((e) => setError(e.message))}>Retry</Button>
      </Stack>
    );
  }
  if (!rb) return <Text>Checking this page against Jira work and the owning team…</Text>;

  const unknown = rb.findings.filter((f) => f.rule === 'UNKNOWN');
  const open = rb.findings.filter((f) => f.rule !== 'UNKNOWN');
  const pid = rb.pageId;

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        {verdictLozenge(rb.verdict, rb.label)}
        <Heading size="small">{safeText(rb.title)}</Heading>
      </Inline>
      <Text>
        Checked just now as you. Last reviewed {day(rb.reviewedAt)} ({rb.reviewedSource}), page version {rb.pageVersion}.
        {rb.projects?.length ? ` Jira: ${rb.projects.map(safeText).join(', ')}.` : ''}
      </Text>
      <SectionMessage appearance="info">
        <Text>{rb.demo
          ? 'Source: demo dataset stored in Still True (PAY work items and the SRE On-call team). Runbook Health, Demo tab, Set up demo reads live Jira and Teams data instead when the site has a team linked to this space that owns PAY.'
          : 'Source: live Jira work items and Atlassian Teams membership, read through Teamwork Graph as you.'}</Text>
      </SectionMessage>
      {notice ? <SectionMessage appearance={notice.appearance}><Text>{safeText(notice.text)}</Text></SectionMessage> : null}

      {mode === 'main' && (
        <Stack space="space.200">
          {unknown.length ? (
            <SectionMessage appearance="warning" title="Cannot call this runbook trusted">
              <Stack space="space.100">
                {unknown.map((f) => <FindingBody key={f.id} f={f} />)}
                {adminSteps}
              </Stack>
            </SectionMessage>
          ) : null}

          {rb.verdict === 'TRUSTED' ? (
            <SectionMessage appearance="success"><Text>No step contradicts anything that shipped since the last review, every escalation contact is on the team, and the review is current.</Text></SectionMessage>
          ) : null}

          {open.map((f) => (
            <Box key={f.id} xcss={card}>
              <Stack space="space.150">
                <FindingBody f={f} />
                <Inline space="space.100">
                  {f.suggestion ? (
                    <Button appearance="primary" isDisabled={busy} onClick={() => act(() => invoke('applyFinding', { findingId: f.id }), (r) => `Applied. Page is now version ${r.receipt.pageVersion}; receipt #${r.receipt.seq}.`)}>Apply suggestion</Button>
                  ) : null}
                  <Button isDisabled={busy} onClick={() => { setDismissing(f); setReason(''); setMode('dismiss'); }}>Dismiss with a reason</Button>
                </Inline>
              </Stack>
            </Box>
          ))}

          {rb.proposals?.map((p) => (
            <Box key={p.id} xcss={card}>
              <Stack space="space.100">
                <Text><Strong>Proposed fix ({p.source === 'rovo' ? 'from the Rovo agent' : 'from a rule'})</Strong>, step {p.stepIndex}</Text>
                <Text><Code>{safeText(p.before)}</Code> to <Code>{safeText(p.after)}</Code></Text>
                {p.rationale ? <Text>{safeText(p.rationale)}</Text> : null}
                <Inline space="space.100">
                  <Button appearance="primary" isDisabled={busy} onClick={() => act(() => invoke('decideProposal', { proposalId: p.id, decision: 'apply' }), (r) => `Applied. Receipt #${r.receipt.seq}.`)}>Apply</Button>
                  <Button isDisabled={busy} onClick={() => act(() => invoke('decideProposal', { proposalId: p.id, decision: 'reject' }), () => 'Rejected. Page unchanged.')}>Reject</Button>
                </Inline>
              </Stack>
            </Box>
          ))}

          {rb.flags?.length ? (
            <Stack space="space.050">
              <Text><Strong>Open responder flags</Strong></Text>
              {rb.flags.map((f) => <Text key={f.id}>Step {f.stepIndex}: {safeText(f.note)} ({day(f.at)})</Text>)}
            </Stack>
          ) : null}

          {rb.dismissed?.length ? <Text>{rb.dismissed.length} finding(s) dismissed on this page version, each with a receipt.</Text> : null}

          <Box xcss={card}>
            <Stack space="space.100">
              <Text><Strong>Mark verified</Strong></Text>
              <Text>Starts a new review period at this moment and writes a verified receipt. Only people who can edit the page can do this.</Text>
              <Checkbox label="I reviewed every step" isChecked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              <Inline space="space.100">
                <Button appearance="primary" isDisabled={busy || !confirmed} onClick={async () => { const r = await act(() => invoke('markVerified', { confirmed }), (x) => `Verified. Receipt #${x.receipt.seq}.`); if (r?.ok) setConfirmed(false); }}>Mark verified</Button>
                <Button isDisabled={busy} onClick={() => { setFlag({ step: '', note: '' }); setMode('flag'); }}>Flag a step</Button>
                <Button isDisabled={busy} onClick={() => setMode('receipts')}>Receipts</Button>
              </Inline>
            </Stack>
          </Box>
        </Stack>
      )}

      {mode === 'flag' && (
        <Stack space="space.100">
          <Heading size="small">Flag a step</Heading>
          <Text>Tell the next responder this step is wrong. A flag makes the page STALE until someone marks it verified.</Text>
          <Textfield placeholder="Step number, for example 3" value={flag.step} onChange={(e) => setFlag({ ...flag, step: e.target.value })} />
          <Textfield placeholder="What is wrong (3 to 300 characters)" value={flag.note} onChange={(e) => setFlag({ ...flag, note: e.target.value })} />
          <Inline space="space.100">
            <Button appearance="primary" isDisabled={busy} onClick={async () => { const r = await act(() => invoke('flagStep', { stepIndex: Number(flag.step), note: flag.note }), (x) => `Flag recorded. Receipt #${x.receipt.seq}.`); if (r?.ok) setMode('main'); }}>Flag step</Button>
            <Button onClick={() => setMode('main')}>Cancel</Button>
          </Inline>
        </Stack>
      )}

      {mode === 'dismiss' && dismissing && (
        <Stack space="space.100">
          <Heading size="small">Dismiss this finding</Heading>
          <FindingBody f={dismissing} />
          <Text>The finding stops counting for this page version. The dismissal and your reason are written to the receipt chain.</Text>
          <Textfield placeholder="Reason (3 to 300 characters)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Inline space="space.100">
            <Button appearance="primary" isDisabled={busy} onClick={async () => { const r = await act(() => invoke('dismissFinding', { findingId: dismissing.id, reason }), (x) => `Dismissed. Receipt #${x.receipt.seq}.`); if (r?.ok) setMode('main'); }}>Dismiss</Button>
            <Button onClick={() => setMode('main')}>Cancel</Button>
          </Inline>
        </Stack>
      )}

      {mode === 'receipts' && (
        <Stack space="space.100">
          <Heading size="small">Receipts for this page</Heading>
          {rb.receipts?.length ? rb.receipts.map((r) => (
            <Text key={r.seq}>#{r.seq} {r.type}, page version {r.pageVersion ?? 'n/a'}, by {safeText(r.actor)}, {r.at}. Hash {r.hash.slice(0, 12)}, previous {r.prevHash.slice(0, 12)}.</Text>
          )) : <Text>No receipts yet. A fix, a flag, a dismissal or Mark verified writes the first one.</Text>}
          <Button onClick={() => setMode('main')}>Back</Button>
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<App />);
