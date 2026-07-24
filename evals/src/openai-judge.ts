import OpenAI from 'openai';
import { OPENAI_MODEL_ID } from '../../src/scoring/openai-spam-scorer';
import { EvalEmail, JudgeResponse, ScoreResponse } from './types';

// OpenAI branch of Scorer 4 — LLM-as-judge. Same contract as judge.ts (a single
// {justified, rationale} verdict), just via response_format:json_schema so the
// OpenAI branch is fully self-contained (same-family judge, parallel to
// Haiku-judges-Haiku on the Anthropic side).
const JUDGE_RESPONSE_FORMAT = {
  type: 'json_schema' as const,
  json_schema: {
    name: 'report_judgment',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['justified', 'rationale'],
      properties: {
        justified: {
          type: 'boolean',
          description: 'Do the reasons adequately justify the score?',
        },
        rationale: {
          type: 'string',
          description: 'One-sentence explanation of the judgment.',
        },
      },
    },
  },
};

const JUDGE_SYSTEM =
  'You are an evaluation judge for a spam classifier. Given an email and the ' +
  "classifier's score (0 = clearly wanted, 100 = certainly spam) plus its reasons, " +
  'decide whether the reasons adequately justify the score for this email. ' +
  'Respond with a single JSON object matching the schema.';

export async function openaiJudgeLive(
  client: OpenAI,
  email: EvalEmail,
  resp: ScoreResponse,
): Promise<JudgeResponse> {
  const completion = await client.chat.completions.create({
    model: OPENAI_MODEL_ID,
    messages: [
      { role: 'system', content: JUDGE_SYSTEM },
      {
        role: 'user',
        content:
          `Email:\nSubject: ${email.subject}\nFrom: ${email.fromAddr}\nSnippet: ${email.snippet}\n\n` +
          `Score: ${resp.score}\nReasons:\n${resp.reasons.map((r) => `- ${r}`).join('\n')}`,
      },
    ],
    response_format: JUDGE_RESPONSE_FORMAT,
    max_completion_tokens: 256,
  });
  const content = completion.choices[0]?.message?.content;
  if (typeof content !== 'string' || content.length === 0) {
    throw new Error('openai judge returned empty content');
  }
  const parsed = JSON.parse(content) as { justified?: unknown; rationale?: unknown };
  return { justified: Boolean(parsed.justified), rationale: String(parsed.rationale ?? '') };
}
