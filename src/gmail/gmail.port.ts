/** A thread as seen by the (fake or real) Gmail backend. */
export interface GmailThread {
  threadId: string; // raw id (never exposed to clients — always travels as an opaque token)
  labelIds: string[];
  messageCount: number;
  subject: string;
  fromAddr: string;
  snippet: string;
  lastDate: string;
}

export interface TrashResult {
  ok: boolean;
  alreadyInTrash?: boolean;
  applyError?: string;
}

export interface TrashOptions {
  /** Message count captured at scan time — a grown thread is treated as changed. */
  scanMessageCount?: number;
  requireInbox?: boolean;
}

/**
 * The seam between the cull pipeline and Gmail. `FixtureGmailAdapter` implements
 * it against a DynamoDB-backed fake (zero credentials, zero personal data);
 * `GoogleGmailAdapter` (stubbed) is where the real Gmail API plugs in. Abstract
 * class so it doubles as a Nest DI token.
 */
export abstract class GmailPort {
  abstract search(query: string, maxResults: number): Promise<GmailThread[]>;

  /**
   * Trash a thread by its opaque token. Decodes + verifies the signature, then
   * applies the stale-thread pre-flight guards before mutating.
   */
  abstract trashThread(threadIdOpaque: string, opts?: TrashOptions): Promise<TrashResult>;
}
