import { OpenAiSpamScorer } from './openai-spam-scorer';

// The one live test. Skipped unless OPENAI_API_KEY is present, so CI and the
// default `npm test` stay hermetic and keyless.
const describeLive = process.env.OPENAI_API_KEY ? describe : describe.skip;

describeLive('OpenAiSpamScorer (live — gated on OPENAI_API_KEY)', () => {
  jest.setTimeout(30000);

  it('returns a valid 0..100 score with reasons for a blatant promo email', async () => {
    const scorer = new OpenAiSpamScorer();
    const r = await scorer.score(
      {
        subject: '50% OFF — limited time, act now!',
        fromAddr: 'deals@example-shop.test',
        snippet: 'Unsubscribe anytime. Final hours to save big.',
      },
      { signals: ['tld', 'bulk'] },
    );
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.reasons.length).toBeGreaterThan(0);
  });
});
