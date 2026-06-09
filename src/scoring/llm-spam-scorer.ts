import Anthropic from '@anthropic-ai/sdk';
import { SpamSignal, SPAM_SIGNALS } from './spam-signals';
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
 * Pinned dated snapshot (alias: `claude-haiku-4-5`). Pinning keeps committed eval
 * gold and cache keys reproducible — a model-snapshot change is then an explicit,
 * versioned event rather than silent drift.
 */
export const MODEL_ID = 'claude-haiku-4-5-20251001';

const TOOL: Anthropic.Tool = {
  name: 'report_spam_score',
  description: 'Report the promotional-spam confidence for one email. Call exactly once.',
  // strict:true makes the args validate against the schema (Haiku 4.5 supports strict
  // tool use). NOTE: structured outputs ignore numeric min/max — score is clamped client-side.
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['score', 'reasons'],
    properties: {
      score: { type: 'integer', description: '0 (clearly wanted) … 100 (certainly promotional spam)' },
      reasons: { type: 'array', items: { type: 'string' }, description: 'Short justifications for the score.' },
    },
  },
};

const BASE_PROMPT =
  'You are a precise email spam classifier for an inbox-cleanup tool. Given one email ' +
  '(subject, sender, snippet), score how unwanted it is on a 0–100 scale and give short, ' +
  'specific reasons. Use the full range:\n' +
  '- 85–100: clearly unwanted promotional, marketing, bulk, or scam mail — sales and discount ' +
  'blasts, newsletters, giveaways and prize claims, crypto/SEO/followers/get-rich pitches, phishing.\n' +
  '- 0–25: clearly wanted personal, work, or transactional mail — receipts, invoices, shipping and ' +
  'delivery notices, password resets and security alerts, calendar, messages from colleagues.\n' +
  '- 26–84: genuine gray-mail you are unsure about.\n' +
  'Call report_spam_score exactly once.';

/** Base prompt + the enabled cull-flag signals as scoring hints (the Langfuse seam). */
export function buildPrompt(signals: SpamSignal[] = []): string {
  if (signals.length === 0) return BASE_PROMPT;
  const lines = signals.map((s) => `- ${SPAM_SIGNALS[s].title} (${SPAM_SIGNALS[s].note})`).join('\n');
  return `${BASE_PROMPT}\n\nWeight these signals heavily where observable from the subject, sender, or snippet:\n${lines}`;
}

/**
 * Formalizes Domo's Curator-agent judgment into a typed, eval-gated scorer: one
 * Haiku 4.5 call per thread, structured output via strict tool use. The API key is
 * read from ANTHROPIC_API_KEY (never committed); selected via SPAM_SCORER=llm.
 */
export class LlmSpamScorer extends SpamScorer {
  constructor(
    private readonly model: string = MODEL_ID,
    private readonly client: Anthropic = new Anthropic(),
  ) {
    super();
  }

  async score(email: ScoreableEmail, opts?: ScoreOptions): Promise<SpamScore> {
    let msg: Anthropic.Message;
    try {
      msg = await this.client.messages.create({
        model: this.model,
        max_tokens: 512,
        system: buildPrompt(opts?.signals),
        tools: [TOOL],
        tool_choice: { type: 'tool', name: 'report_spam_score' },
        messages: [{ role: 'user', content: renderEmail(email) }],
        // No output_config.effort — Haiku 4.5 rejects it. No output_config.format —
        // strict tool use is the single structured-output mechanism here.
      });
    } catch (err) {
      throw new SpamScoreError('Anthropic request failed', err);
    }

    const block = msg.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
    );
    if (!block) throw new SpamScoreError('model returned no tool_use block');

    const input = block.input as { score?: unknown; reasons?: unknown };
    const score = clamp(Math.round(Number(input.score)), 0, 100); // structured outputs ignore min/max
    const reasons = Array.isArray(input.reasons)
      ? input.reasons.filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
      : [];
    if (!Number.isFinite(score) || reasons.length === 0) {
      throw new SpamScoreError('malformed score/reasons from model');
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
