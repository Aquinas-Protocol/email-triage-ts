import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODEL_ID } from '../../src/scoring/llm-spam-scorer';
import { PROMPT_ID, PROMPT_VERSION } from '../../src/scoring/spam-scorer.port';
import { DEFAULT_SIGNALS } from '../../src/scoring/spam-signals';
import { EvalEmail, ScoreResponse } from './types';

// Eval scripts are always run from the repo root (npm run eval / eval:refresh).
const EVALS = join(process.cwd(), 'evals');
const GOLD_FILE = join(EVALS, 'fixtures', 'responses-v1.jsonl');
const CACHE_FILE = join(EVALS, '.cache', 'responses.jsonl');

// The canonical signal config the gold set is generated under — part of every key,
// so changing it (or the prompt/model) deterministically invalidates the gold.
const SIGNALS_SIG = [...DEFAULT_SIGNALS].sort().join(',');

function sha(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

export function scoreKey(email: EvalEmail): string {
  return sha(JSON.stringify(email) + PROMPT_ID + PROMPT_VERSION + MODEL_ID + SIGNALS_SIG);
}

export function judgeKey(email: EvalEmail, resp: ScoreResponse): string {
  return 'judge:' + sha(JSON.stringify(email) + JSON.stringify(resp) + PROMPT_ID + PROMPT_VERSION + MODEL_ID);
}

interface CacheLine {
  key: string;
  payload: unknown;
}

/** Committed gold first, then local .cache — both keyed; CI runs entirely off gold. */
export function loadCache(): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const file of [GOLD_FILE, CACHE_FILE]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const { key, payload } = JSON.parse(line) as CacheLine;
      map.set(key, payload);
    }
  }
  return map;
}

export function appendToLocalCache(key: string, payload: unknown): void {
  mkdirSync(join(EVALS, '.cache'), { recursive: true });
  appendFileSync(CACHE_FILE, JSON.stringify({ key, payload }) + '\n');
}

export function writeGold(entries: CacheLine[]): void {
  mkdirSync(join(EVALS, 'fixtures'), { recursive: true });
  writeFileSync(GOLD_FILE, entries.map((e) => JSON.stringify(e)).join('\n') + '\n');
}
