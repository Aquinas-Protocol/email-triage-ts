import { GmailPort, GmailThread, TrashOptions, TrashResult } from './gmail.port';

/**
 * Where the real Gmail API would plug in — intentionally a stub. The public
 * mirror ships zero credentials and zero personal data, so this is never wired;
 * it documents the contract a production adapter fulfils.
 *
 * A real implementation would:
 *  - hold an OAuth client scoped to gmail.modify (a SEPARATE token from the
 *    read-only scan path), as the upstream executor does;
 *  - `search` via `users.threads.list` with the criteria-derived query;
 *  - `trashThread` via `users.threads.get` (metadata) for the same stale-thread
 *    pre-flight guards, then `users.threads.trash`, with 429 backoff and a hard
 *    stop on 401/403 (auth) errors.
 */
export class GoogleGmailAdapter extends GmailPort {
  search(_query: string, _maxResults: number): Promise<GmailThread[]> {
    throw new Error('GoogleGmailAdapter is a stub — wire a real OAuth client to use it.');
  }

  trashThread(_threadIdOpaque: string, _opts?: TrashOptions): Promise<TrashResult> {
    throw new Error('GoogleGmailAdapter is a stub — wire a real OAuth client to use it.');
  }
}
