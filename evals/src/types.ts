export type Provider = 'anthropic' | 'openai';

export interface EvalEmail {
  subject: string;
  fromAddr: string;
  snippet: string;
}

export interface EvalRow {
  email: EvalEmail;
  label: 'spam' | 'ham';
  /** Optional human-assigned 0–100 score, present on a subset (numeric-tolerance scorer). */
  gold_score?: number;
}

export interface ScoreResponse {
  score: number;
  reasons: string[];
}

export interface JudgeResponse {
  justified: boolean;
  rationale: string;
}

export interface Metrics {
  n: number;
  precision: number;
  recall: number;
  f1: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  schemaPassRate: number;
  tolerancePassRate: number;
  toleranceN: number;
  judgeAgreementRate: number;
  judgeN: number;
}
