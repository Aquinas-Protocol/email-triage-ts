import { createHash } from 'node:crypto';
import {
  PROMPT_ID,
  PROMPT_VERSION,
  ScoreableEmail,
  ScoreOptions,
  SpamScore,
  SpamScorer,
} from './spam-scorer.port';

/**
 * Deterministic, hermetic stand-in for the LLM scorer. Maps the email content to
 * a stable 0–100 score by hashing — content-agnostic to spam *semantics*, so it
 * produces a realistic spread across an inbox (the real judgment lives in
 * LlmSpamScorer). It is the default adapter, which lets the whole test suite and
 * the demo run with zero credentials.
 *
 * Intentionally signal-agnostic: toggling the cull-flag signals never changes a
 * fixture score, so unit/e2e tests stay stable regardless of criteria state. The
 * signal→score relationship is exercised by the eval harness against the LLM path.
 */
export class FixtureSpamScorer extends SpamScorer {
  score(email: ScoreableEmail, _opts?: ScoreOptions): Promise<SpamScore> {
    const digest = createHash('sha256')
      .update(`${email.subject}\n${email.fromAddr}\n${email.snippet}`)
      .digest('hex');
    const score = parseInt(digest.slice(0, 8), 16) % 101; // 0..100, deterministic
    return Promise.resolve({
      score,
      reasons: reasonsFor(score),
      promptId: PROMPT_ID,
      promptVersion: PROMPT_VERSION,
    });
  }
}

function reasonsFor(score: number): string[] {
  if (score >= 85) return ['matches promotional bulk profile', 'urgency / discount phrasing'];
  if (score >= 50) return ['partial promotional profile'];
  return ['below promotional profile'];
}
