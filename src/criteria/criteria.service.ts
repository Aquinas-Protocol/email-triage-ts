import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

export interface CriteriaSnapshot {
  /** 12-char SHA-256 hex prefix of the raw criteria file, or null if missing. */
  criteriaHash: string | null;
  /** `criteria-version` from the file's YAML frontmatter, or null. */
  criteriaVersion: number | null;
}

/**
 * Snapshots the active cull-criteria file for the per-scan audit trail —
 * mirrors the upstream Python `_criteria_hash`. The hash fingerprints the exact
 * bytes of the criteria in force at scan time; pairing it with the frontmatter
 * `criteria-version` lets an operator pin which edit changed a scan's behavior.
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
      return { criteriaHash: null, criteriaVersion: null };
    }
    return {
      criteriaHash: createHash('sha256').update(body).digest('hex').slice(0, 12),
      criteriaVersion: parseCriteriaVersion(body.toString('utf8')),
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
}

/** Minimal frontmatter scan — avoids a YAML dependency for a single field. */
function parseCriteriaVersion(text: string): number | null {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!fm) return null;
  const m = /^criteria-version:\s*(\d+)\s*$/m.exec(fm[1]);
  return m ? Number(m[1]) : null;
}
