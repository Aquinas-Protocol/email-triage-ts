import OpenAI from 'openai';
import { SpamSignal } from './spam-signals';
import { buildPrompt } from './llm-spam-scorer';
import {
  PROMPT_ID,
  PROMPT_VERSION,
  ScoreableEmail,
  ScoreOptions,
  SpamScore,
  SpamScoreError,
  SpamScorer,
} from './spam-scorer.port';

/**
 * Pinned dated snapshot (alias: `gpt-4.1-mini`). Same reasoning as MODEL_ID in
 * llm-spam-scorer.ts — pinning keeps committed eval gold and cache keys
 * reproducible. Verified against developers.openai.com/api/docs/models/gpt-4.1-mini.
 */
export const OPENAI_MODEL_ID = 'gpt-4.1-mini-2025-04-14';

/**
 * OpenAI-idiomatic structured output: `response_format: { type: "json_schema" }`
 * with `strict: true`. Same {score, reasons} contract as the Haiku path. Numeric
 * min/max in JSON Schema are still ignored by structured outputs (parallel to
 * Anthropic strict tool use), so the score is clamped client-side.
 */
const RESPONSE_FORMAT = {
  type: 'json_schema' as const,
  json_schema: {
    name: 'report_spam_score',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['score', 'reasons'],
      properties: {
        score: {
          type: 'integer',
          description: '0 (clearly wanted) … 100 (certainly promotional spam)',
        },
        reasons: {
          type: 'array',
          items: { type: 'string' },
          description: 'Short justifications for the score.',
        },
      },
    },
  },
};

/**
 * OpenAI branch of the SpamScorer port — mirrors LlmSpamScorer's contract exactly
 * so the eval harness can compare providers apples-to-apples. Reuses the shared
 * `buildPrompt` (score-band anchors + optional signals) rather than restating it,
 * so a prompt change moves both branches together. `OPENAI_API_KEY` is read from
 * the environment by the SDK constructor; select via `SPAM_SCORER=openai`.
 */
export class OpenAiSpamScorer extends SpamScorer {
  constructor(
    private readonly model: string = OPENAI_MODEL_ID,
    private readonly client: OpenAI = new OpenAI(),
  ) {
    super();
  }

  async score(email: ScoreableEmail, opts?: ScoreOptions): Promise<SpamScore> {
    const signals: SpamSignal[] = opts?.signals ?? [];
    let completion: OpenAI.Chat.Completions.ChatCompletion;
    try {
      completion = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: buildPrompt(signals) },
          { role: 'user', content: renderEmail(email) },
        ],
        response_format: RESPONSE_FORMAT,
        max_completion_tokens: 512,
      });
    } catch (err) {
      throw new SpamScoreError('OpenAI request failed', err);
    }

    const choice = completion.choices[0];
    if (choice?.finish_reason === 'length') {
      throw new SpamScoreError('OpenAI response truncated (finish_reason=length)');
    }
    const content = choice?.message?.content;
    if (typeof content !== 'string' || content.length === 0) {
      throw new SpamScoreError('OpenAI returned empty message content');
    }

    let parsed: { score?: unknown; reasons?: unknown };
    try {
      parsed = JSON.parse(content) as { score?: unknown; reasons?: unknown };
    } catch (err) {
      throw new SpamScoreError('OpenAI structured output was not valid JSON', err);
    }

    const score = clamp(Math.round(Number(parsed.score)), 0, 100); // structured outputs ignore min/max
    const reasons = Array.isArray(parsed.reasons)
      ? parsed.reasons.filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
      : [];
    if (!Number.isFinite(score) || reasons.length === 0) {
      throw new SpamScoreError('malformed score/reasons from OpenAI');
    }
    return { score, reasons, promptId: PROMPT_ID, promptVersion: PROMPT_VERSION };
  }
}

function renderEmail(e: ScoreableEmail): string {
  return `Subject: ${e.subject}\nFrom: ${e.fromAddr}\nSnippet: ${e.snippet}`;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
