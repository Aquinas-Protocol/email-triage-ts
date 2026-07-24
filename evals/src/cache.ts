import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODEL_ID } from '../../src/scoring/llm-spam-scorer';
import { OPENAI_MODEL_ID } from '../../src/scoring/openai-spam-scorer';
import { PROMPT_ID, PROMPT_VERSION } from '../../src/scoring/spam-scorer.port';
import { DEFAULT_SIGNALS } from '../../src/scoring/spam-signals';
import { EvalEmail, Provider, ScoreResponse } from './types';

// Eval scripts are always run from the repo root (npm run eval / eval:refresh).
const EVALS = join(process.cwd(), 'evals');

/** The provider-specific pinned model that goes into every cache key. */
export function modelIdFor(provider: Provider): string {
  return provider === 'openai' ? OPENAI_MODEL_ID : MODEL_ID;
}

/** Committed gold + local cache paths, partitioned per provider. */
export function goldFile(provider: Provider): string {
  return provider === 'openai'
    ? join(EVALS, 'fixtures', 'responses-openai-v1.jsonl')
    : join(EVALS, 'fixtures', 'responses-v1.jsonl');
}

export function cacheFile(provider: Provider): string {
  return provider === 'openai'
    ? join(EVALS, '.cache', 'responses-openai.jsonl')
    : join(EVALS, '.cache', 'responses.jsonl');
}

// The canonical signal config the gold set is generated under — part of every key,
// so changing it (or the prompt/model) deterministically invalidates the gold.
const SIGNALS_SIG = [...DEFAULT_SIGNALS].sort().join(',');

function sha(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

export function scoreKey(email: EvalEmail, provider: Provider): string {
  return sha(JSON.stringify(email) + PROMPT_ID + PROMPT_VERSION + modelIdFor(provider) + SIGNALS_SIG);
}

export function judgeKey(email: EvalEmail, resp: ScoreResponse, provider: Provider): string {
  return (
    'judge:' +
    sha(JSON.stringify(email) + JSON.stringify(resp) + PROMPT_ID + PROMPT_VERSION + modelIdFor(provider))
  );
}

interface CacheLine {
  key: string;
  payload: unknown;
}

/** Committed gold first, then local .cache — both keyed; CI runs entirely off gold. */
export function loadCache(provider: Provider): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const file of [goldFile(provider), cacheFile(provider)]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const { key, payload } = JSON.parse(line) as CacheLine;
      map.set(key, payload);
    }
  }
  return map;
}

export function appendToLocalCache(key: string, payload: unknown, provider: Provider): void {
  mkdirSync(join(EVALS, '.cache'), { recursive: true });
  appendFileSync(cacheFile(provider), JSON.stringify({ key, payload }) + '\n');
}

export function writeGold(entries: CacheLine[], provider: Provider): void {
  mkdirSync(join(EVALS, 'fixtures'), { recursive: true });
  writeFileSync(goldFile(provider), entries.map((e) => JSON.stringify(e)).join('\n') + '\n');
}
