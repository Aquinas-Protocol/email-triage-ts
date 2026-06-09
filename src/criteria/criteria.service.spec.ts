import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SpamSignal } from '../scoring/spam-signals';
import { CriteriaService } from './criteria.service';

const FIXTURE = join(__dirname, '../../fixtures/criteria.example.md');

/** Run `fn` against a throwaway copy of the committed fixture (basename preserved). */
function withTempCriteria(fn: (path: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'criteria-'));
  const tmp = join(dir, 'criteria.example.md');
  copyFileSync(FIXTURE, tmp);
  try {
    fn(tmp);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('CriteriaService', () => {
  it('computes a 12-char SHA-256 hex prefix of the criteria file', () => {
    const { criteriaHash } = new CriteriaService(FIXTURE).snapshot();
    expect(criteriaHash).toMatch(/^[0-9a-f]{12}$/);
  });

  it('is stable for unchanged file content', () => {
    const a = new CriteriaService(FIXTURE).snapshot();
    const b = new CriteriaService(FIXTURE).snapshot();
    expect(a.criteriaHash).toBe(b.criteriaHash);
  });

  it('parses criteria-version from the frontmatter', () => {
    expect(new CriteriaService(FIXTURE).snapshot().criteriaVersion).toBe(3);
  });

  it('records an audit gap (null) when the file is missing, without throwing', () => {
    const snap = new CriteriaService('does-not-exist.md').snapshot();
    expect(snap.criteriaHash).toBeNull();
    expect(snap.criteriaVersion).toBeNull();
  });

  it('parses cull-threshold and cull-signals from the frontmatter', () => {
    const snap = new CriteriaService(FIXTURE).snapshot();
    expect(snap.cullThreshold).toBe(85);
    expect(snap.cullSignals).toEqual(['tld', 'phishing', 'foreign']);
  });

  it('setCullFlag writes threshold + signals, bumps the version, re-stamps the hash; fixture untouched', () => {
    withTempCriteria((tmp) => {
      const svc = new CriteriaService(tmp);
      const before = svc.snapshot();
      const after = svc.setCullFlag({
        threshold: 70,
        signals: ['bulk', 'attach', 'bogus'] as unknown as SpamSignal[],
      });
      expect(after.cullThreshold).toBe(70);
      expect(after.cullSignals).toEqual(['bulk', 'attach']); // unknown signal filtered out
      expect(after.criteriaVersion).toBe((before.criteriaVersion ?? 0) + 1);
      expect(after.criteriaHash).not.toBe(before.criteriaHash);
      // re-reading the temp file gives the same persisted values (round-trip)
      expect(new CriteriaService(tmp).snapshot().cullThreshold).toBe(70);
    });
    // the committed fixture must NOT have been mutated
    expect(new CriteriaService(FIXTURE).snapshot().criteriaVersion).toBe(3);
  });

  it('setCullFlag rejects an out-of-range threshold', () => {
    withTempCriteria((tmp) => {
      expect(() => new CriteriaService(tmp).setCullFlag({ threshold: 150, signals: [] })).toThrow(
        RangeError,
      );
    });
  });
});
