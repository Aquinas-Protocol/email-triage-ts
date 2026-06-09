import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FixtureSpamScorer } from './fixture-spam-scorer';

const demoInbox = JSON.parse(
  readFileSync(join(__dirname, '../../fixtures/threads.example.json'), 'utf8'),
) as Array<{ subject: string; fromAddr: string; snippet: string }>;

describe('FixtureSpamScorer', () => {
  const scorer = new FixtureSpamScorer();
  const email = { subject: 'x', fromAddr: 'y@z.test', snippet: 's' };

  it('is deterministic, 0..100, with at least one reason', async () => {
    const a = await scorer.score(email);
    const b = await scorer.score(email);
    expect(a).toEqual(b);
    expect(a.score).toBeGreaterThanOrEqual(0);
    expect(a.score).toBeLessThanOrEqual(100);
    expect(a.reasons.length).toBeGreaterThan(0);
  });

  it('is signal-agnostic (toggling signals never changes the score)', async () => {
    const base = await scorer.score(email);
    const withSignals = await scorer.score(email, { signals: ['tld', 'phishing'] });
    expect(withSignals.score).toBe(base.score);
  });

  it('straddles the default threshold (85) across the demo inbox', async () => {
    const scores = await Promise.all(
      demoInbox.map((t) => scorer.score({ subject: t.subject, fromAddr: t.fromAddr, snippet: t.snippet })),
    );
    const vals = scores.map((s) => s.score);
    expect(vals.some((v) => v >= 85)).toBe(true);
    expect(vals.some((v) => v < 85)).toBe(true);
  });
});
