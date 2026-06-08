import { createHash } from 'node:crypto';

/**
 * Single-table key construction for `EmailCull`.
 *   pk = SCAN#<scanId>, sk = META | CAND#<candidateId>
 *   GSI1 (META only): gsi1pk = "SCAN", gsi1sk = <startedAt>#<scanId>
 */
export const scanPk = (scanId: string): string => `SCAN#${scanId}`;
export const META_SK = 'META';
export const candSk = (candidateId: string): string => `CAND#${candidateId}`;
export const CAND_SK_PREFIX = 'CAND#';

export const GSI1_PK = 'SCAN';
export const gsi1Sk = (startedAt: string, scanId: string): string => `${startedAt}#${scanId}`;

export const scanIdFromPk = (pk: string): string => pk.slice('SCAN#'.length);

/**
 * Content-addressed candidate id: a deterministic hash of the (already-opaque)
 * thread token. Because the same thread always yields the same token and thus
 * the same sort key, this makes the upstream `UNIQUE(scan_id, thread_id_opaque)`
 * constraint *structural* — a duplicate is a same-key overwrite, not a new row.
 */
export function candidateIdFor(threadIdOpaque: string): string {
  return createHash('sha256').update(threadIdOpaque).digest('hex').slice(0, 24);
}
