import { CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api/client';
import { CullCandidate, CullScan, Decision } from '../api/types';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { Checkbox } from '../components/Checkbox';
import { Chip } from '../components/Chip';
import { Confidence } from '../components/Confidence';
import { Icons } from '../components/icons';
import { Modal } from '../components/Modal';
import { Segmented } from '../components/Segmented';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { displayName, domainOf, formatDateTime, relTime, shortId } from '../lib/format';
import { navigate, routes } from '../lib/router';

type SortKey = 'date' | 'sender';
const sortOptions: ReadonlyArray<readonly [SortKey, string]> = [
  ['date', 'Date'],
  ['sender', 'Sender'],
];

const GRID = '26px auto minmax(0,1.5fr) minmax(0,2fr) auto auto auto';

export function ScanDetailView({ id }: { id: string }) {
  const toast = useToast();
  const [data, setData] = useState<{ scan: CullScan; candidates: CullCandidate[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<SortKey>('date');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.getScan(id);
      setData(d);
      setError(null);
      setSelected((sel) => {
        const ids = new Set(d.candidates.map((c) => c.candidateId));
        const next = new Set<string>();
        sel.forEach((s) => ids.has(s) && next.add(s));
        return next;
      });
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? 'Scan not found.'
          : e instanceof Error
            ? e.message
            : 'Failed to load scan',
      );
    }
  }, [id]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 2500);
    return () => window.clearInterval(t);
  }, [load]);

  const sorted = useMemo(() => {
    const list = [...(data?.candidates ?? [])];
    if (sort === 'sender') {
      list.sort((a, b) => (a.fromAddr ?? '').localeCompare(b.fromAddr ?? ''));
    } else {
      list.sort((a, b) => (b.lastDate ?? '').localeCompare(a.lastDate ?? ''));
    }
    return list;
  }, [data, sort]);

  if (error) {
    return (
      <div style={{ padding: '22px 28px' }}>
        <BackLink />
        <div
          style={{
            marginTop: 16,
            padding: '14px 16px',
            borderRadius: 12,
            border: '1px solid var(--danger-line)',
            background: 'var(--danger-wash)',
            color: 'var(--danger-text)',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div style={{ padding: '22px 28px' }}>
        <BackLink />
        <div style={{ marginTop: 16, color: 'var(--ink-faint)', fontSize: 13.5 }}>Loading…</div>
      </div>
    );
  }

  const { scan, candidates } = data;
  const editable = scan.status === 'pending' || scan.status === 'reviewing';
  const approved = candidates.filter((c) => c.decision === 'approve');
  const canApply = scan.status === 'reviewing' && approved.length > 0;

  const selectedCands = candidates.filter((c) => selected.has(c.candidateId));
  const allSel = candidates.length > 0 && selected.size === candidates.length;
  const someSel = selected.size > 0 && !allSel;
  const selectedMsgs = selectedCands.reduce((a, c) => a + (c.messageCount ?? 1), 0);

  const setSel = (cid: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(cid);
      else next.delete(cid);
      return next;
    });
  const selectAll = (on: boolean) =>
    setSelected(on ? new Set(candidates.map((c) => c.candidateId)) : new Set());

  const decide = async (ids: string[], decision: Decision) => {
    if (!ids.length) return;
    setBusy(true);
    try {
      const res = await api.setDecisions(id, ids.map((candidateId) => ({ candidateId, decision })));
      toast(`${res.updated} ${decision === 'approve' ? 'approved' : decision === 'reject' ? 'kept' : 'reset'}`);
      await load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const applyApproved = async () => {
    setConfirming(false);
    setBusy(true);
    try {
      const updated = await api.apply(id);
      toast(`Apply finished (${updated.status}) · ${updated.appliedCount} trashed`);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Apply failed');
    } finally {
      await load();
      setBusy(false);
    }
  };

  const dismiss = async () => {
    setBusy(true);
    try {
      await api.dismiss(id);
      toast('Scan dismissed');
      navigate(routes.scans());
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Dismiss failed');
      setBusy(false);
    }
  };

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* header */}
      <div style={{ padding: '20px 28px 0' }}>
        <BackLink />
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            marginTop: 10,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <h1 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: '-.02em' }}>
                Scan{' '}
                <span style={{ fontFamily: 'var(--mono)', fontSize: 19, color: 'var(--ink-soft)' }}>
                  {shortId(scan.scanId)}
                </span>
              </h1>
              <StatusBadge status={scan.status} />
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ink-soft)' }}>
              {scan.candidateCount} candidate{scan.candidateCount === 1 ? '' : 's'} · started{' '}
              {relTime(scan.startedAt)}
              {scan.completedAt ? ` · completed ${relTime(scan.completedAt)}` : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 9 }}>
            {editable ? (
              <Button variant="ghost" onClick={dismiss} disabled={busy}>
                Dismiss
              </Button>
            ) : null}
            <Button
              variant="danger"
              icon={Icons.Trash}
              disabled={!canApply || busy}
              onClick={() => setConfirming(true)}
              style={{ opacity: canApply && !busy ? 1 : 0.5 }}
            >
              {busy && scan.status === 'applying' ? 'Applying…' : `Apply approved (${approved.length})`}
            </Button>
          </div>
        </div>

        {/* audit chips */}
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 14 }}>
          {scan.criteriaVersion != null ? <Chip>criteria v{scan.criteriaVersion}</Chip> : null}
          {scan.criteriaHash ? <Chip>hash {scan.criteriaHash}</Chip> : null}
          {scan.scannedCount != null ? <Chip>scanned {scan.scannedCount}</Chip> : null}
          {scan.appliedCount > 0 ? <Chip>{scan.appliedCount} trashed</Chip> : null}
          {scan.warnings.map((w) => (
            <Chip key={w} tone="hot">
              {w}
            </Chip>
          ))}
          {scan.applySummary ? <Chip>{scan.applySummary}</Chip> : null}
        </div>
      </div>

      {/* bulk action bar */}
      <div style={{ padding: '16px 28px 0' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '11px 14px 11px 16px',
            borderRadius: 13,
            border: '1px solid var(--line)',
            background: selected.size ? 'var(--accent-wash)' : 'var(--surface)',
            boxShadow: '0 1px 2px rgba(33,29,24,.03)',
            transition: 'background .15s',
            opacity: editable ? 1 : 0.7,
          }}
        >
          <Checkbox checked={allSel} indeterminate={someSel} onChange={selectAll} />
          <div style={{ fontSize: 13, color: 'var(--ink)' }}>
            {selected.size ? (
              <>
                <strong style={{ fontWeight: 700 }}>{selected.size}</strong> selected ·{' '}
                <span style={{ fontFamily: 'var(--mono)', color: 'var(--ink-soft)' }}>
                  {selectedMsgs} message{selectedMsgs === 1 ? '' : 's'}
                </span>
              </>
            ) : (
              <span style={{ color: 'var(--ink-soft)' }}>
                {editable ? 'Select candidates to set a decision' : 'This scan is read-only'}
              </span>
            )}
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 9 }}>
            <Button
              variant="ghost"
              size="sm"
              disabled={!selected.size}
              onClick={() => selectAll(false)}
              style={{ opacity: selected.size ? 1 : 0.4 }}
            >
              Clear
            </Button>
            <Button
              variant="default"
              size="sm"
              icon={Icons.Check}
              disabled={!editable || !selected.size || busy}
              onClick={() => decide([...selected], 'reject')}
              style={{ opacity: editable && selected.size ? 1 : 0.5 }}
            >
              Keep
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={Icons.Trash}
              disabled={!editable || !selected.size || busy}
              onClick={() => decide([...selected], 'approve')}
              style={{ opacity: editable && selected.size ? 1 : 0.5 }}
            >
              Approve{selected.size ? ` (${selected.size})` : ''}
            </Button>
          </div>
        </div>
      </div>

      {/* candidate list */}
      <div style={{ padding: '16px 28px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: 'var(--ink-faint)' }}>sort</span>
            <Segmented value={sort} onChange={setSort} options={sortOptions} />
          </div>
        </div>
        {candidates.length === 0 ? (
          <div
            style={{
              padding: '56px 24px',
              textAlign: 'center',
              border: '1px dashed var(--line-strong)',
              borderRadius: 14,
              color: 'var(--ink-faint)',
              fontSize: 13.5,
            }}
          >
            No candidates in this scan.
          </div>
        ) : (
          <div
            style={{
              border: '1px solid var(--line)',
              borderRadius: 14,
              overflow: 'hidden',
              background: 'var(--surface)',
              boxShadow: '0 1px 2px rgba(33,29,24,.03)',
            }}
          >
            {sorted.map((c) => (
              <CandidateRow
                key={c.candidateId}
                c={c}
                selected={selected.has(c.candidateId)}
                editable={editable}
                busy={busy}
                onSelect={setSel}
                onDecide={(decision) => decide([c.candidateId], decision)}
              />
            ))}
          </div>
        )}
      </div>

      {confirming ? (
        <ApplyConfirmModal
          approved={approved}
          onClose={() => setConfirming(false)}
          onConfirm={applyApproved}
        />
      ) : null}
    </div>
  );
}

function BackLink() {
  return (
    <button
      onClick={() => navigate(routes.scans())}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        color: 'var(--ink-soft)',
        fontFamily: 'inherit',
        fontSize: 12.5,
        fontWeight: 600,
        padding: 0,
      }}
    >
      <Icons.ChevronLeft size={15} /> Scans
    </button>
  );
}

const rowAct = (kind: 'safe' | 'danger'): CSSProperties => ({
  width: 30,
  height: 30,
  borderRadius: 8,
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer',
  background: 'var(--surface)',
  border: `1px solid ${kind === 'safe' ? 'var(--safe)' : 'var(--danger-line)'}`,
  color: kind === 'safe' ? 'var(--safe)' : 'var(--danger)',
});

function DecisionCell({ decision }: { decision: Decision }) {
  if (decision === 'approve') return <Chip tone="hot">approve</Chip>;
  if (decision === 'reject') return <Chip>keep</Chip>;
  return <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-faint)' }}>—</span>;
}

function CandidateRow({
  c,
  selected,
  editable,
  busy,
  onSelect,
  onDecide,
}: {
  c: CullCandidate;
  selected: boolean;
  editable: boolean;
  busy: boolean;
  onSelect: (cid: string, on: boolean) => void;
  onDecide: (decision: Decision) => void;
}) {
  const [hover, setHover] = useState(false);
  const msgs = c.messageCount ?? 1;
  // Fall back to matchReason so pre-Bridge-2 / service-seeded candidates still explain themselves.
  const reasonChips = c.spamReasons?.length ? c.spamReasons : c.matchReason ? [c.matchReason] : [];

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={() => editable && onSelect(c.candidateId, !selected)}
      style={{
        display: 'grid',
        gridTemplateColumns: GRID,
        alignItems: 'center',
        gap: 14,
        padding: '13px 16px',
        cursor: editable ? 'pointer' : 'default',
        background: selected ? 'var(--accent-wash)' : hover && editable ? 'var(--canvas)' : 'var(--surface)',
        borderBottom: '1px solid var(--line-faint)',
        transition: 'background .1s',
      }}
    >
      <Checkbox checked={selected} onChange={(v) => onSelect(c.candidateId, v)} />
      <Avatar name={c.fromAddr ?? 'unknown'} size={36} />

      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--ink)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {displayName(c.fromAddr)}
        </div>
        <div
          style={{
            fontFamily: 'var(--mono)',
            fontSize: 11,
            color: 'var(--ink-faint)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {c.fromAddr ?? '—'}
        </div>
      </div>

      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: 13,
            color: 'var(--ink)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            marginBottom: 5,
          }}
        >
          {c.subject ?? '(no subject)'}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', minWidth: 0, overflow: 'hidden' }}>
          {reasonChips.map((r, i) => (
            <Chip key={i} tone={i === 0 ? 'hot' : 'neutral'}>
              {r}
            </Chip>
          ))}
          {msgs > 1 ? <Chip>{msgs} msgs</Chip> : null}
        </div>
      </div>

      <div style={{ justifySelf: 'start' }}>
        {c.spamScore != null ? (
          <Confidence score={c.spamScore} />
        ) : (
          <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-faint)' }}>—</span>
        )}
      </div>

      <div style={{ justifySelf: 'start' }}>
        <DecisionCell decision={c.decision} />
      </div>

      <div
        style={{
          position: 'relative',
          justifySelf: 'end',
          minWidth: 92,
          display: 'flex',
          justifyContent: 'flex-end',
        }}
      >
        {hover && editable && !busy ? (
          <div style={{ display: 'flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
            <button title="Keep" onClick={() => onDecide('reject')} style={rowAct('safe')}>
              <Icons.Check size={15} />
            </button>
            <button title="Approve" onClick={() => onDecide('approve')} style={rowAct('danger')}>
              <Icons.Trash size={15} />
            </button>
          </div>
        ) : (
          <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
            {c.applyError ? (
              <div style={{ fontSize: 11, color: 'var(--danger)', fontWeight: 600 }}>failed</div>
            ) : c.appliedAt ? (
              <div style={{ fontSize: 12, color: 'var(--safe)', fontWeight: 600 }}>trashed</div>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{relTime(c.lastDate)}</div>
            )}
            <div style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: 'var(--ink-faint)', marginTop: 2 }}>
              {msgs} msg{msgs === 1 ? '' : 's'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ApplyConfirmModal({
  approved,
  onClose,
  onConfirm,
}: {
  approved: CullCandidate[];
  onClose: () => void;
  onConfirm: () => void;
}) {
  const senders = new Set(approved.map((c) => domainOf(c.fromAddr)).filter(Boolean)).size;
  const oldest = approved
    .map((c) => c.lastDate)
    .filter((d): d is string => !!d)
    .sort()[0];

  const tile = (value: string | number, k: string) => (
    <div
      key={k}
      style={{
        flex: 1,
        padding: '11px 13px',
        borderRadius: 11,
        background: 'var(--canvas)',
        border: '1px solid var(--line)',
      }}
    >
      <div style={{ fontFamily: 'var(--mono)', fontSize: 20, fontWeight: 700, color: 'var(--ink)' }}>
        {value}
      </div>
      <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', marginTop: 2 }}>{k}</div>
    </div>
  );

  return (
    <Modal
      title={`Apply ${approved.length} approved candidate${approved.length === 1 ? '' : 's'}?`}
      subtitle="Approved threads are moved to Trash via the apply worker. Rejected and pending candidates are untouched."
      icon={Icons.Trash}
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep reviewing
          </Button>
          <Button variant="danger" icon={Icons.Trash} onClick={onConfirm}>
            Apply {approved.length}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
        {tile(approved.length, 'Approved')}
        {tile(senders, senders === 1 ? 'Sender' : 'Senders')}
        {tile(oldest ? relTime(oldest) : '—', 'Oldest')}
      </div>
      <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 11 }}>
        {approved.map((c, i) => (
          <div
            key={c.candidateId}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '9px 12px',
              borderBottom: i < approved.length - 1 ? '1px solid var(--line-faint)' : 'none',
            }}
            title={formatDateTime(c.lastDate)}
          >
            <span style={{ width: 6, height: 6, borderRadius: 99, background: 'var(--danger)', flexShrink: 0 }} />
            <span
              style={{
                flex: 1,
                minWidth: 0,
                fontSize: 12.5,
                color: 'var(--ink)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {c.subject ?? '(no subject)'}
            </span>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-faint)', flexShrink: 0 }}>
              {domainOf(c.fromAddr)}
            </span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
