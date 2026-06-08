import { Clock } from '../common/clock';
import { EmailCullRepository } from '../cull/email-cull.repository';
import { GmailPort } from '../gmail/gmail.port';
import { ApplyEventSink } from './apply-event';

export interface ApplyDeps {
  repo: EmailCullRepository;
  gmail: GmailPort;
  clock: Clock;
}

const noopSink: ApplyEventSink = () => {};

/**
 * Trash every approved-unapplied candidate, record each outcome, then finalize.
 * Idempotent: `listPendingApply` filters already-applied rows and
 * `markApplyResult` is guarded, so a re-run after a crash resumes safely. A
 * throw here (process death) leaves the scan in `applying` for the reconciler.
 */
export async function applyScan(
  deps: ApplyDeps,
  scanId: string,
  sink: ApplyEventSink = noopSink,
): Promise<void> {
  const { repo, gmail, clock } = deps;
  sink({ event: 'apply.started', scanId });

  for (const c of await repo.listPendingApply(scanId)) {
    const res = await gmail.trashThread(c.threadIdOpaque, {
      scanMessageCount: c.messageCount ?? undefined,
      requireInbox: true,
    });
    if (res.ok) {
      await repo.markApplyResult(scanId, c.candidateId, {
        appliedAt: clock.now().toISOString(),
        applyError: null,
      });
      sink({ event: 'apply.candidate', scanId, candidateId: c.candidateId, ok: true });
    } else {
      await repo.markApplyResult(scanId, c.candidateId, {
        appliedAt: null,
        applyError: res.applyError ?? 'trash_error',
      });
      sink({
        event: 'apply.candidate',
        scanId,
        candidateId: c.candidateId,
        ok: false,
        applyError: res.applyError,
      });
      // Hard stop on auth failure (mirrors the upstream executor).
      if (res.applyError?.startsWith('auth')) break;
    }
  }

  const final = await repo.finalizeApply(scanId, clock.now().toISOString());
  sink({ event: 'apply.finished', scanId, status: final.status, appliedCount: final.appliedCount });
}
