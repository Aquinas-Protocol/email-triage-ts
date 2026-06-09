import { SpamSignal } from './spam-signals';

/**
 * Stable identifier for the scoring prompt. Part of every eval cache key, so a
 * prompt or schema change invalidates cached responses. This is the seam where a
 * prompt-registry (e.g. Langfuse) would resolve a versioned prompt — stubbed here
 * as two constants; bump PROMPT_VERSION on any wording/schema change.
 */
export const PROMPT_ID = 'spam-scorer';
// v2: added explicit 0–100 score-band anchors so promotional/bulk mail scores on
// the same scale the cull threshold operates at (v1 under-scored it → low recall).
export const PROMPT_VERSION = 'v2';

/** The subset of a GmailThread the scorer sees — all available BEFORE trash. */
export interface ScoreableEmail {
  subject: string;
  fromAddr: string;
  snippet: string;
}

/** Per-call options — the enabled cull-flag signals, fed to the prompt as hints. */
export interface ScoreOptions {
  signals?: SpamSignal[];
}

/** 0–100 promotional-spam confidence plus the model's stated reasons. */
export interface SpamScore {
  score: number; // integer 0–100 (clamped); higher = more likely promotional spam
  reasons: string[]; // >=1 short justification
  promptId: string; // echoed for cache/audit provenance
  promptVersion: string;
}

/** Thrown when scoring cannot produce a valid SpamScore (API failure, malformed output). */
export class SpamScoreError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'SpamScoreError';
  }
}

/**
 * The seam between the scanner and the spam judge — the genericized stand-in for
 * Domo's Curator agent, formalized as a typed, eval-gated scorer.
 * `FixtureSpamScorer` is a deterministic, credential-free default; `LlmSpamScorer`
 * is the real Haiku 4.5 call. Abstract class so it doubles as a Nest DI token
 * (same pattern as GmailPort).
 */
export abstract class SpamScorer {
  abstract score(email: ScoreableEmail, opts?: ScoreOptions): Promise<SpamScore>;
}
