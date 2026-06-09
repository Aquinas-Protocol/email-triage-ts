import Anthropic from '@anthropic-ai/sdk';
import { MODEL_ID } from '../../src/scoring/llm-spam-scorer';
import { EvalEmail, JudgeResponse, ScoreResponse } from './types';

// Scorer 4 — LLM-as-judge: a second Haiku 4.5 call that checks whether the
// reasons actually justify the score (catches "right answer, hallucinated
// reasoning"). Same structured-output discipline as the scorer (strict tool use,
// no output_config.effort).
const JUDGE_TOOL: Anthropic.Tool = {
  name: 'report_judgment',
  description: 'Report whether the reasons justify the spam score. Call exactly once.',
  strict: true,
  input_schema: {
    type: 'object',
    additionalProperties: false,
    required: ['justified', 'rationale'],
    properties: {
      justified: { type: 'boolean', description: 'Do the reasons adequately justify the score?' },
      rationale: { type: 'string', description: 'One-sentence explanation of the judgment.' },
    },
  },
};

const JUDGE_SYSTEM =
  'You are an evaluation judge for a spam classifier. Given an email and the ' +
  'classifier\'s score (0 = clearly wanted, 100 = certainly spam) plus its reasons, ' +
  'decide whether the reasons adequately justify the score for this email. ' +
  'Call report_judgment exactly once.';

export async function judgeLive(
  client: Anthropic,
  email: EvalEmail,
  resp: ScoreResponse,
): Promise<JudgeResponse> {
  const msg = await client.messages.create({
    model: MODEL_ID,
    max_tokens: 256,
    system: JUDGE_SYSTEM,
    tools: [JUDGE_TOOL],
    tool_choice: { type: 'tool', name: 'report_judgment' },
    messages: [
      {
        role: 'user',
        content:
          `Email:\nSubject: ${email.subject}\nFrom: ${email.fromAddr}\nSnippet: ${email.snippet}\n\n` +
          `Score: ${resp.score}\nReasons:\n${resp.reasons.map((r) => `- ${r}`).join('\n')}`,
      },
    ],
  });
  const block = msg.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
  if (!block) throw new Error('judge returned no tool_use block');
  const input = block.input as { justified?: unknown; rationale?: unknown };
  return { justified: Boolean(input.justified), rationale: String(input.rationale ?? '') };
}
