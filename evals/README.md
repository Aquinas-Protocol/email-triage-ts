# Evaluations

A standalone harness (run with `tsx`, **not** part of the Jest suite) that holds
the LLM spam scorer accountable. It runs a labeled dataset through four scorers
and gates a committed baseline, so a prompt or model change that regresses
quality fails CI.

## Run

```bash
npm run eval            # against committed gold — free, keyless, deterministic
npm run eval:refresh    # re-hit the live API and rewrite the gold set (needs ANTHROPIC_API_KEY)
```

`npm run eval` prints a precision/recall table and writes `evals/metrics.json` +
`evals/metrics.md` (the latter is lifted into the repo README and posted as a PR
comment by CI). It exits non-zero if precision **or** recall drops below
`baseline − tolerance` (see `baseline.json`), or if any response fails schema
validation.

## How it stays keyless in CI

Every model call is content-addressed:
`sha256(email + promptId + promptVersion + modelId + signals)`. Responses resolve
in this order:

1. **committed gold** — `evals/fixtures/responses-v1.jsonl` (checked in)
2. **local cache** — `evals/.cache/` (gitignored; write-through when a key is present)
3. **live API** — `LlmSpamScorer` / the judge, only if `ANTHROPIC_API_KEY` is set

CI has no key, so it resolves entirely from the committed gold — free and
reproducible. Editing a dataset row, bumping `PROMPT_VERSION`, or changing the
pinned `MODEL_ID` / default signals changes the keys, so you must re-run
`eval:refresh` to regenerate the gold. (That is the prompt-lifecycle discipline a
production system would manage with a prompt registry such as Langfuse — see the
`PROMPT_ID` / `PROMPT_VERSION` seam in `src/scoring/spam-scorer.port.ts`.)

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
