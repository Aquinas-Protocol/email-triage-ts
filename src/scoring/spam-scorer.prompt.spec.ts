import { buildPrompt } from './llm-spam-scorer';

describe('buildPrompt', () => {
  it('includes only the enabled signals', () => {
    const p = buildPrompt(['tld']);
    expect(p).toContain('High-risk TLDs');
    expect(p).not.toContain('Credential phishing patterns');
  });

  it('with no signals, emits the base prompt only', () => {
    const p = buildPrompt([]);
    expect(p).not.toContain('Weight these signals');
  });
});
