import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { SIGNAL_VALUES, SpamSignal } from '../scoring/spam-signals';

export interface CriteriaSnapshot {
  /** 12-char SHA-256 hex prefix of the raw criteria file, or null if missing. */
  criteriaHash: string | null;
  /** `criteria-version` from the file's YAML frontmatter, or null. */
  criteriaVersion: number | null;
  /** `cull-threshold` (0–100): the spam score at/above which a thread is proposed. */
  cullThreshold: number | null;
  /** `cull-signals`: enabled scoring-signal hints fed to the LLM scorer. */
  cullSignals: SpamSignal[];
}

/**
 * Snapshots the active cull-criteria file for the per-scan audit trail — mirrors
 * the upstream Python `_criteria_hash`. The hash fingerprints the exact bytes of
 * the criteria in force at scan time; pairing it with the frontmatter
 * `criteria-version` lets an operator pin which edit changed a scan's behavior.
 * The cull-flag knobs (threshold + signals) live in the same frontmatter, so a
 * change to them re-stamps the hash through the very same mechanism.
 *
 * The hash VALUE is intentionally not cross-stack-stable (the sample criteria
 * here are fictional) — it is the audit *mechanism* that is ported, not the
 * specific digest.
 */
@Injectable()
export class CriteriaService {
  constructor(private readonly criteriaPath: string) {}

  snapshot(): CriteriaSnapshot {
    let body: Buffer;
    try {
      body = readFileSync(this.criteriaPath);
    } catch {
      // Missing file: the scan still proceeds, but the audit trail records the
      // gap (null hash) rather than throwing — same posture as Domo.
      return { criteriaHash: null, criteriaVersion: null, cullThreshold: null, cullSignals: [] };
    }
    const text = body.toString('utf8');
    return {
      criteriaHash: createHash('sha256').update(body).digest('hex').slice(0, 12),
      criteriaVersion: parseCriteriaVersion(text),
      cullThreshold: parseCullThreshold(text),
      cullSignals: parseCullSignals(text),
    };
  }

  /** Raw criteria document for the read-only GET /criteria endpoint. */
  content(): { path: string; content: string } {
    let content = '';
    try {
      content = readFileSync(this.criteriaPath, 'utf8');
    } catch {
      content = '';
    }
    // Display the basename only — never leak the absolute host path.
    return { path: basename(this.criteriaPath), content };
  }

  /**
   * Persist the cull-flag knobs: set `cull-threshold` + `cull-signals` in the
   * frontmatter and bump `criteria-version`. Rewriting the bytes re-stamps the
   * criteriaHash automatically (snapshot hashes the raw file), so the change is
   * audited through the same mechanism as any other criteria edit. Returns the
   * post-write snapshot.
   */
  setCullFlag(input: { threshold: number; signals: SpamSignal[] }): CriteriaSnapshot {
    if (!Number.isInteger(input.threshold) || input.threshold < 0 || input.threshold > 100) {
      throw new RangeError(`threshold must be an integer 0–100, got ${input.threshold}`);
    }
    const signals = input.signals.filter((s) => (SIGNAL_VALUES as string[]).includes(s));
    let text = readFileSync(this.criteriaPath, 'utf8');
    text = upsertFrontmatterLine(text, 'cull-threshold', String(input.threshold));
    text = upsertFrontmatterLine(text, 'cull-signals', signals.join(', '));
    const next = (parseCriteriaVersion(text) ?? 0) + 1;
    text = upsertFrontmatterLine(text, 'criteria-version', String(next));
    writeFileSync(this.criteriaPath, text, 'utf8');
    return this.snapshot();
  }
}

/** Minimal frontmatter scan — avoids a YAML dependency for a single field. */
function parseCriteriaVersion(text: string): number | null {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!fm) return null;
  const m = /^criteria-version:\s*(\d+)\s*$/m.exec(fm[1]);
  return m ? Number(m[1]) : null;
}

function frontmatterBlock(text: string): string | null {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  return fm ? fm[1] : null;
}

function parseCullThreshold(text: string): number | null {
  const fm = frontmatterBlock(text);
  if (!fm) return null;
  const m = /^cull-threshold:\s*(\d+)\s*$/m.exec(fm);
  return m ? Number(m[1]) : null;
}

function parseCullSignals(text: string): SpamSignal[] {
  const fm = frontmatterBlock(text);
  if (!fm) return [];
  const m = /^cull-signals:\s*(.*)$/m.exec(fm);
  if (!m) return [];
  return m[1]
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is SpamSignal => (SIGNAL_VALUES as string[]).includes(s));
}

/**
 * Replace `key: value` inside the frontmatter block, inserting it before the
 * closing `---` if absent. Pure string transform — keeps the no-YAML posture.
 */
function upsertFrontmatterLine(text: string, key: string, value: string): string {
  const fm = /^(---\r?\n)([\s\S]*?)(\r?\n---)/.exec(text);
  if (!fm) return text; // no frontmatter — leave untouched
  const line = `${key}: ${value}`;
  const keyRe = new RegExp(`^${key}:.*$`, 'm');
  const block = keyRe.test(fm[2]) ? fm[2].replace(keyRe, line) : `${fm[2]}\n${line}`;
  return text.slice(0, fm.index) + fm[1] + block + fm[3] + text.slice(fm.index + fm[0].length);
}
