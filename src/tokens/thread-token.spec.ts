import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeThreadId, encodeThreadId, TokenError } from './thread-token';

interface ParityVector {
  secret: string;
  tid: string;
  expectedToken: string;
}

const vector: ParityVector = JSON.parse(
  readFileSync(join(__dirname, '../../fixtures/token-parity.vector.json'), 'utf8'),
);

describe('thread-token codec (parity with the upstream Python codec)', () => {
  it('reproduces the frozen Python golden vector byte-for-byte', () => {
    // This is the load-bearing assertion: if base64url, the canonical-JSON
    // separators, or the HMAC input bytes drift from Python, this fails.
    expect(encodeThreadId(vector.tid, vector.secret)).toBe(vector.expectedToken);
  });

  it('round-trips a signed token', () => {
    const token = encodeThreadId('THREAD_ABC', 'sekret');
    expect(decodeThreadId(token, { secret: 'sekret', requireSigned: true })).toBe('THREAD_ABC');
  });

  it('rejects a tampered signature', () => {
    const token = encodeThreadId('THREAD_ABC', 'sekret');
    const tampered = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    expect(() => decodeThreadId(tampered, { secret: 'sekret', requireSigned: true })).toThrow(
      TokenError,
    );
  });

  it('rejects a signature made with the wrong secret', () => {
    const token = encodeThreadId('THREAD_ABC', 'sekret');
    expect(() => decodeThreadId(token, { secret: 'other-secret', requireSigned: true })).toThrow(
      TokenError,
    );
  });

  it('rejects an unsigned token when requireSigned=true (the cull path)', () => {
    const unsigned = encodeThreadId('THREAD_ABC'); // no secret => no signature
    expect(unsigned).not.toContain('.');
    expect(() => decodeThreadId(unsigned, { secret: 'sekret', requireSigned: true })).toThrow(
      TokenError,
    );
  });

  it('tolerates a rotated secret when requireSigned=false (accepts without verifying)', () => {
    const token = encodeThreadId('THREAD_ABC', 'old-secret');
    expect(decodeThreadId(token, {})).toBe('THREAD_ABC');
  });
});
