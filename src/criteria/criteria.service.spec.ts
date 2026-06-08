import { join } from 'node:path';
import { CriteriaService } from './criteria.service';

const FIXTURE = join(__dirname, '../../fixtures/criteria.example.md');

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
});
