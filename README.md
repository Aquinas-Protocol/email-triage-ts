# email-triage-ts

A **NestJS + TypeScript + DynamoDB** sample of a human-in-the-loop **email-triage (cull) pipeline**: a scheduled scanner proposes promotional threads for deletion, a human approves per-thread, and a separate worker trashes the approved ones — with a crash-safe state machine throughout.

It is a sanitized port of the email-cull subsystem from **[Domo](https://github.com/Aquinas-Protocol/domo)** (the public mirror of a personal automation platform), where the original runs in **Python / FastAPI / SQLite**. This repo demonstrates the *same design instincts* on a **NestJS / AWS** stack: an HMAC-signed opaque-token boundary, a SHA-256 criteria audit, a compare-and-set status machine re-expressed as **DynamoDB conditional writes**, and an **LLM spam scorer behind a full evaluation harness** (see [Spam scoring](#spam-scoring) and [Evaluations](#evaluations)).

Everything is fictional — generic `*.test` senders, no credentials, no personal data. It runs entirely against **DynamoDB Local**.

![The operator dashboard — a scan mid-review: per-thread approve/keep decisions, the criteria-audit header, and a live SSE ledger. Built in `web/`, served same-origin from the API.](docs/dashboard.png)

---

## Quickstart

```bash
npm install

# 1. Start DynamoDB Local (pick one):
docker compose up -d        # real DynamoDB Local on :8000   (needs Docker)
npm run db:start            # same JAR, no Docker             (needs Java 11+)

# 2. Create tables + run the whole pipeline (seed -> scan -> approve -> apply)
npm run create-table
npm run demo

# …or drive it over HTTP:
npm run start:dev            # API on :3000
npm run seed && npm run scan # seed the fixture inbox, propose a scan
# then GET /api/email-cull/scans, POST …/decisions, POST …/apply
# and open http://localhost:3000/ledger-demo.html for the raw SSE feed
#   (or run the full operator dashboard — see Dashboard below)
```

> **Run the app via `npm run start:dev`** (Nest CLI → tsc), not `tsx src/main.ts`: esbuild skips the `emitDecoratorMetadata` that NestJS's DI relies on. The `scripts/*` helpers run fine under `tsx` — they don't use the DI container.

`npm test` runs the suite (it launches DynamoDB Local automatically). **43 tests** cover token parity, the conditional-write state machine, crash reconciliation, the REST API (including the in-process `POST /scan` trigger), and the SSE ledger.

---

## Dashboard

A small **React + Vite + TypeScript** operator UI lives in [`web/`](web/). It builds to static assets that the API serves from `public/` via `ServeStaticModule` — **same origin as the API**, so there is no CORS and the live ledger streams over a plain `EventSource`. Every view is backed entirely by the real API; nothing is mocked, and no field is shown that the backend doesn't actually produce.

- **Scans** — recent scans with live state-machine badges and a **Run scan** button (the in-process `POST /api/email-cull/scan` trigger, which also makes `scan.created` stream over SSE).
- **Scan detail** — the candidate queue: per-thread **spam confidence + reason chips**, approve/keep, bulk decisions, an **Apply approved** confirmation step, and the `criteriaHash` / `criteriaVersion` / threshold audit header.
- **Criteria** — renders `GET …/criteria` (the cull rules plus the absolute never-cull allowlist), version-stamped, with the **Setup Email Cull Flag** modal to tune the threshold + signals.
- **SSE ledger** — a live drawer over `GET …/ledger`, one colour-coded row per lifecycle event.

```bash
npm run web:install   # one-time: install web/ deps (kept separate from the backend)

# dev (two terminals) — Vite proxies /api + the SSE stream to :3000, so no CORS:
npm run start:dev     # API on :3000
npm run web:dev       # dashboard on :5173

# …or build it and let the API serve it same-origin:
npm run build         # builds web/ into public/, then compiles the API
npm run start:prod    # open http://localhost:3000
```

---

## Architecture

```
scanner ─▶ scan ─▶ [pending] ─decisions─▶ [reviewing] ─apply─▶ [applying] ─▶ [applied|failed]
(Curator)              │                                           │
                       └─ 24h stale / dismiss ─▶ [expired]         └─ worker crash ─▶ reconcile
```

- **NestJS** controllers + DI; the cull feature is one module (`src/cull`).
- **Single-table DynamoDB** (`@aws-sdk/lib-dynamodb`): `pk = SCAN#<id>`, `sk = META | CAND#<hash>`, plus a sparse `GSI1` for recency + the expiry sweep. One `Query` returns a scan and all its candidates.
- **State machine = conditional writes.** Every transition is an `UpdateItem` guarded by a `ConditionExpression` on `status` — a compare-and-set. A failed condition maps to HTTP `409`.
- **Out-of-process apply.** The API performs the `reviewing → applying` CAS, then spawns a separate worker (`src/apply/apply.main.ts`) that trashes approved threads and finalizes. The worker streams JSONL progress on stdout, which the parent bridges to the SSE ledger.
- **Crash reconciliation.** On every worker exit (including a timeout-kill) the API re-reads the scan: still `applying` with no progress → revert to `reviewing`; with partial progress → finalize. A scan never dangles.

---

## Spam scoring

The scanner doesn't propose every inbox thread — it **scores each one with an LLM and proposes only those above a threshold**. This is the judgment Domo's Curator agent makes from persona + criteria; here it's formalized as a typed, eval-gated `SpamScorer` port (the same adapter shape as `GmailPort`).

- **`LlmSpamScorer`** ([src/scoring/llm-spam-scorer.ts](src/scoring/llm-spam-scorer.ts)) calls **Claude Haiku 4.5** (`claude-haiku-4-5-20251001`, pinned for reproducible evals) via **strict tool use**, returning `{ score: 0–100, reasons: string[] }`. Structured output ignores numeric bounds, so the score is clamped client-side and an empty `reasons` is rejected. The key comes from `ANTHROPIC_API_KEY` — never committed.
- **`OpenAiSpamScorer`** ([src/scoring/openai-spam-scorer.ts](src/scoring/openai-spam-scorer.ts)) is the multi-provider peer — same port, same `{score, reasons}` contract, same shared prompt (`buildPrompt`), just against **OpenAI `gpt-4.1-mini`** (`gpt-4.1-mini-2025-04-14`, pinned). It uses OpenAI's idiomatic structured-outputs path, `response_format: { type: "json_schema", strict: true }`, rather than tool-calling. The key comes from `OPENAI_API_KEY`; opt in with `SPAM_SCORER=openai`. The eval harness compares both providers head-to-head on the same 40-example gold set — see [Evaluations](#evaluations).
- **`FixtureSpamScorer`** ([src/scoring/fixture-spam-scorer.ts](src/scoring/fixture-spam-scorer.ts)) is a deterministic, content-hashed stand-in — the **default adapter**, so the whole test suite and `npm run demo` run with zero credentials. Opt into a real model with `SPAM_SCORER=llm` (Haiku) or `SPAM_SCORER=openai` (gpt-4.1-mini).
- **Threshold + signals** live in the criteria frontmatter ([fixtures/criteria.example.md](fixtures/criteria.example.md)), so editing them re-stamps the `criteria_hash` audit for free. The dashboard's **"Setup Email Cull Flag"** modal — the one SIFT design surface in this repo ([docs/design/sift-handoff](docs/design/sift-handoff)) — saves them via `POST …/criteria/cull-flag` and streams a `criteria.updated` event over the ledger. Each scan records the threshold in force; editing the flag never rescores history.
- **Prompt lifecycle** is stubbed at the `PROMPT_ID` / `PROMPT_VERSION` seam ([src/scoring/spam-scorer.port.ts](src/scoring/spam-scorer.port.ts)) — where a registry like **Langfuse** would resolve a versioned prompt. **Multi-provider** (Anthropic + OpenAI behind the same port) is live and eval-gated in both directions; Google would slot in at the same seam.

> Two of the five cull-flag signals (suspicious attachments, foreign reply-to) reference data not in the sanitized `{subject, fromAddr, snippet}` fixture — they shape the model's attention; full header/attachment inspection is the next layer up.

## Evaluations

A standalone harness ([`evals/`](evals/), run with `tsx` — **not** part of the Jest suite) holds the scorer accountable across the four scorer types a real eval system needs:

| Scorer | Catches |
|---|---|
| Schema validation | structured-output regressions on model swaps |
| Exact-match @ threshold 85 | spam/ham agreement vs the gold label → precision / recall / F1 |
| Numeric tolerance (±10) | score drift vs a human `gold_score` (labeled subset) |
| LLM-as-judge | "right answer, hallucinated reasoning" — a second Haiku judges whether the reasons justify the score |

Every model call is content-addressed and the gold responses are committed, so **CI runs the harness with no API key** ([.github/workflows/evals.yml](.github/workflows/evals.yml)) — free, deterministic, and gated: precision or recall below `baseline − tolerance` fails the build, and the diff is posted as a PR comment.

**Latest run** — 40 examples, same gold set, same prompt (`spam-scorer@v2` with score-band anchors), same DEFAULT_SIGNALS. Anthropic numbers lifted verbatim from [`evals/metrics.md`](evals/metrics.md); OpenAI numbers from [`evals/metrics-openai.md`](evals/metrics-openai.md).

| Metric | Claude Haiku 4.5<br/>`claude-haiku-4-5-20251001` | OpenAI GPT-4.1 mini<br/>`gpt-4.1-mini-2025-04-14` |
|---|---|---|
| Precision @85 | 0.938 | 1.000 |
| Recall @85 | 0.750 | 1.000 |
| F1 @85 | 0.833 | 1.000 |
| Structured-output valid | 100.0% | 100.0% |
| Numeric tolerance (±10, n=33) | 90.9% | 100.0% |
| LLM-judge agreement (n=40) | 90.0% | 100.0% |

<sub>Haiku confusion @85: tp=15 fp=1 fn=5 tn=19; OpenAI confusion @85: tp=20 fp=0 fn=0 tn=20. Both branches run the same 40-example gold set through the same shared prompt (`spam-scorer@v2`, with 0–100 score-band anchors) on the same seam; Haiku via strict tool use, GPT-4.1 mini via `response_format: json_schema` (strict). Small-set caveat: n=40 bounds no confidence intervals — the substantive finding is that the score-band anchors added in prompt v2 calibrate more sharply for GPT-4.1 mini than for Haiku on this corpus, not that GPT will hold a perfect score on a larger set. Regenerate either branch with `[EVAL_PROVIDER=openai] npm run eval:refresh`.</sub>

### Eval-driven prompt iteration

The harness isn't decorative — it drove a real fix. The first prompt (`spam-scorer@v1`) just asked the model to rate "how likely this is unwanted spam," and the eval caught the problem on the very first run: at the threshold of 85, **recall was only 0.45** — Haiku scored promotional and bulk mail conservatively, so 11 of 20 spam examples landed below the bar. The fix was prompt engineering the eval made measurable: I added explicit 0–100 score-band anchors (promotional / marketing / scam → 85–100; wanted personal / transactional → 0–25), **bumped `PROMPT_VERSION` to `v2`** — which invalidates the cached gold by design, the prompt-lifecycle discipline a registry like Langfuse formalizes — and regenerated. Recall jumped **0.45 → 0.75**, F1 **0.60 → 0.83**, and numeric-tolerance agreement **64% → 91%**, with precision holding at **0.94**. Find → measure → fix → re-baseline, in one iteration.

```bash
npm run eval                              # Anthropic branch — against committed gold, keyless
npm run eval:refresh                      # regenerate Anthropic gold live (needs ANTHROPIC_API_KEY)
EVAL_PROVIDER=openai npm run eval         # OpenAI branch — against its own committed gold, keyless
EVAL_PROVIDER=openai npm run eval:refresh # regenerate OpenAI gold live (needs OPENAI_API_KEY)
```

See [evals/README.md](evals/README.md) for the cache layering and how to add a labeled example.

---

## Python (Domo) → TypeScript map

| Concept (Python original) | TypeScript port |
|---|---|
| HMAC opaque-token codec (`gmail_tokens.py`) | [`src/tokens/thread-token.ts`](src/tokens/thread-token.ts) — byte-for-byte identical (frozen parity vector) |
| Scan/candidate store + state machine (`email_cull_store.py`) | [`email-cull.service.ts`](src/cull/email-cull.service.ts) + [`email-cull.repository.ts`](src/cull/email-cull.repository.ts) |
| Two SQLite tables (`store.py`, migration v9) | [`src/dynamo/tables.ts`](src/dynamo/tables.ts) — one table + GSI1 |
| SHA-256 `criteria_hash` audit (`email_cull_tools.py`) | [`src/criteria/criteria.service.ts`](src/criteria/criteria.service.ts) |
| `GmailExecutor.trash_thread` + stale-thread guards | [`src/gmail/fixture-gmail.adapter.ts`](src/gmail/fixture-gmail.adapter.ts) (+ documented real-Gmail stub) |
| Apply subprocess (`scripts/gmail_cull_apply.py`) | [`apply.main.ts`](src/apply/apply.main.ts) + [`apply-runner.ts`](src/apply/apply-runner.ts) |
| Mission Control routes (`web/routes.py`) | [`email-cull.controller.ts`](src/cull/email-cull.controller.ts) |
| Mission Control SSE ledger (`data: {json}\n\n`) | [`ledger.gateway.ts`](src/cull/ledger.gateway.ts) (`@Sse()`) |
| Curator agent's LLM thread judgment (`agents/curator.md` + criteria) | [`src/scoring/`](src/scoring/) — `SpamScorer` port + `LlmSpamScorer` (Haiku 4.5 structured output), **formalized** as a typed, eval-gated scorer |
| `criteria_hash` audit, extended to the cull flag | [`criteria.service.ts`](src/criteria/criteria.service.ts) `setCullFlag` — threshold + signals in frontmatter re-stamp the hash |

---

## Design tradeoffs

**SQLite transactions → DynamoDB conditional writes.** The Python state machine relies on guarded `UPDATE … WHERE status = '<expected>'` returning a row count. Each maps 1:1 onto `UpdateItem` + `ConditionExpression`; `ConditionalCheckFailedException` is the "row count 0" signal. `finalizeApply` is guarded on `status = applying` so a re-trigger or a racing reconciler can't double-finalize a terminal scan.

**Structural uniqueness.** SQLite's `UNIQUE(scan_id, thread_id_opaque)` becomes the sort key: `sk = CAND#<sha256(token)>`. A duplicate thread is a same-key overwrite, not a new row — the constraint is structural, not procedural. An `ordinal` attribute preserves proposal order (the hash key alone would sort by hash).

**Non-transactional multi-item write.** `TransactWriteItems` caps at 100 actions; a scan can have 100 candidates + 1 META = 101, so it can't be used. Instead candidates are written first (idempotent `BatchWriteItem` — content-addressed keys), then the META item is `PutItem`-ed **last as the commit marker** (`attribute_not_exists(pk)`). A scan is only listable/valid once its candidates are durable; orphaned candidates after a failed META put are invisible to every access pattern and heal on retry.

**Bit-identical tokens.** The opaque token is `base64url(json) + "." + base64url(HMAC-SHA256)`. Getting Node to match Python required `base64url` (not standard base64) and a length-guard before `timingSafeEqual` (Python's `compare_digest` tolerates unequal lengths; Node throws). A frozen vector generated by the real Python codec is asserted in CI.

**Apply idempotency.** `markApplyResult` is guarded by `attribute_not_exists(appliedAt)` — `appliedAt` is the only terminal marker, so a prior *error* stays retryable while a *success* can't be clobbered. This mirrors the Python worker's `applied_at IS NULL` resume filter.

**Out-of-process worker.** An in-process task would be simpler, but crash-isolation + timeout-kill + post-mortem reconciliation are the subsystem's most interesting operational behaviors. They're retained behind an `ApplyRunner` interface so Phase 2 swaps the local subprocess for a Fargate task with no change to the controller.

**Right-sized GSI.** `GSI1` uses a constant partition key (`SCAN`) — correct and simplest at low write volume; at scale it's a known single-partition hot key, mitigated by partitioning on status (`STATUS#<status>`). Noted, not built — list-recent is unscoped and the constant key serves it in one query.

**Simplifications vs. Domo.** The scanner scores each thread with an LLM and proposes only those above the cull-threshold — formalizing what Domo's Curator agent does from persona + criteria (see [Spam scoring](#spam-scoring)). The default `FixtureSpamScorer` keeps the suite hermetic; the live Haiku path is opt-in via `SPAM_SCORER=llm`. Gmail is a DynamoDB-backed fixture, so the repo runs with zero credentials — the real OAuth adapter is a documented stub.

---

## Testing

```bash
npm test          # unit + integration (auto-launches DynamoDB Local)
npm run test:e2e  # supertest against the live API
npm run eval      # spam-scorer eval harness (keyless, against committed gold)
```

Coverage: token parity vs. the frozen Python vector; signed-token rejection, dedup, cap, ordinal order, commit-marker visibility; every guarded transition from valid and invalid states; the 24h expiry boundary (injected clock); apply success, the stale-thread guard, retry-vs-terminal `markApplyResult`, and crash reconciliation both ways; the full REST surface (200/400/404/409); the in-process scan trigger streaming `scan.created` over a live SSE connection; and SSE lifecycle emission.

## Phase 2 (separate)

Deploy to AWS: Fargate for the API and the apply task (`FargateTaskApplyRunner`), EventBridge for the scheduled scan + the stale-expiry sweep, the same single-table design on real DynamoDB. The code is already structured for it — only the runtime adapters change.

## License

MIT — see [LICENSE](LICENSE).
