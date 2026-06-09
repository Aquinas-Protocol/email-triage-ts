import { EvalRow, JudgeResponse, Metrics, ScoreResponse } from './types';

/** The fixed evaluation threshold — matches the criteria default the modal ships. */
export const EVAL_THRESHOLD = 85;
/** Numeric-tolerance band for |model_score − gold_score|. */
export const TOLERANCE = 10;

/** Scorer 1 — structured-output / schema validation. */
export function schemaValid(r: unknown): r is ScoreResponse {
  const x = r as ScoreResponse;
  return (
    !!x &&
    typeof x.score === 'number' &&
    Number.isInteger(x.score) &&
    x.score >= 0 &&
    x.score <= 100 &&
    Array.isArray(x.reasons) &&
    x.reasons.length > 0 &&
    x.reasons.every((s) => typeof s === 'string' && s.trim().length > 0)
  );
}

/**
 * Aggregate the four scorers into one Metrics object:
 *  1. schema validation        → schemaPassRate
 *  2. exact-match @ threshold   → precision / recall / f1
 *  3. numeric tolerance (±10)   → tolerancePassRate (only where gold_score present)
 *  4. LLM-as-judge              → judgeAgreementRate
 */
export function computeMetrics(
  rows: EvalRow[],
  responses: ScoreResponse[],
  judges: (JudgeResponse | null)[],
): Metrics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let schemaPass = 0;
  let tolPass = 0;
  let tolN = 0;
  let judgeAgree = 0;
  let judgeN = 0;

  rows.forEach((row, i) => {
    const r = responses[i];
    if (schemaValid(r)) schemaPass++;

    const predSpam = r.score >= EVAL_THRESHOLD;
    const goldSpam = row.label === 'spam';
    if (predSpam && goldSpam) tp++;
    else if (predSpam && !goldSpam) fp++;
    else if (!predSpam && goldSpam) fn++;
    else tn++;

    if (row.gold_score != null) {
      tolN++;
      if (Math.abs(r.score - row.gold_score) <= TOLERANCE) tolPass++;
    }

    const j = judges[i];
    if (j) {
      judgeN++;
      if (j.justified) judgeAgree++;
    }
  });

  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);

  return {
    n: rows.length,
    precision,
    recall,
    f1,
    tp,
    fp,
    fn,
    tn,
    schemaPassRate: schemaPass / rows.length,
    tolerancePassRate: tolN ? tolPass / tolN : 1,
    toleranceN: tolN,
    judgeAgreementRate: judgeN ? judgeAgree / judgeN : 1,
    judgeN,
  };
}
