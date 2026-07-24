# Evaluations

A standalone harness (run with `tsx`, **not** part of the Jest suite) that holds
the LLM spam scorer accountable. It runs a labeled dataset through four scorers
and gates a committed baseline, so a prompt or model change that regresses
quality fails CI.

## Run

```bash
npm run eval                              # Anthropic branch — free, keyless, deterministic
npm run eval:refresh                      # re-hit Anthropic live and rewrite its gold (needs ANTHROPIC_API_KEY)

EVAL_PROVIDER=openai npm run eval         # OpenAI branch — same gold discipline, its own committed gold
EVAL_PROVIDER=openai npm run eval:refresh # re-hit OpenAI live and rewrite its gold (needs OPENAI_API_KEY)
```

`npm run eval` prints a precision/recall table and writes `evals/metrics.json` +
`evals/metrics.md` (Anthropic) or `evals/metrics-openai.json` +
`evals/metrics-openai.md` (OpenAI). The Anthropic Markdown is lifted into the
repo README and posted as a PR comment by CI. It exits non-zero if precision
**or** recall drops below `baseline − tolerance` (per-provider `baseline.json` /
`baseline-openai.json`), or if any response fails schema validation.

## How it stays keyless in CI

Every model call is content-addressed:
`sha256(email + promptId + promptVersion + modelId + signals)`. The `modelId`
component naturally partitions cache keys per provider, so the Anthropic and
OpenAI gold files never collide. Responses resolve in this order:

1. **committed gold** — `evals/fixtures/responses-v1.jsonl` (Anthropic) or
   `evals/fixtures/responses-openai-v1.jsonl` (OpenAI), both checked in
2. **local cache** — `evals/.cache/responses.jsonl` /
   `evals/.cache/responses-openai.jsonl` (gitignored; write-through when a key
   is present)
3. **live API** — `LlmSpamScorer` / `OpenAiSpamScorer` / the judge, only if the
   provider's key is set (`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`)

CI has no key, so it resolves entirely from the committed gold — free and
reproducible. Editing a dataset row, bumping `PROMPT_VERSION`, or changing the
pinned `MODEL_ID` / `OPENAI_MODEL_ID` / default signals changes the keys, so you
must re-run `eval:refresh` (per provider) to regenerate the gold. (That is the
prompt-lifecycle discipline a production system would manage with a prompt
registry such as Langfuse — see the `PROMPT_ID` / `PROMPT_VERSION` seam in
`src/scoring/spam-scorer.port.ts`.)

## The four scorers

| Scorer | What it catches |
| --- | --- |
| Schema validation | structured-output regressions (`{score:0–100, reasons:string[]}`) on model swaps |
| Exact-match @ threshold | binary spam/ham agreement vs the gold label at score ≥ 85 → precision / recall / F1 |
| Numeric tolerance (±10) | score drift vs `gold_score` (on the labeled subset) |
| LLM-as-judge | "right answer, hallucinated reasoning" — a second Haiku judges whether `reasons` justify `score` |

## Add a labeled example

Append one line to `datasets/spam-v1.jsonl` (generic `*.test` domains only;
`gold_score` is optional and drives the numeric-tolerance scorer):

```json
{"email":{"subject":"…","fromAddr":"someone@example-foo.test","snippet":"…"},"label":"spam","gold_score":92}
```

Then run `npm run eval:refresh` (with a key) to add its gold response and
re-baseline.
