import { GetCommand, PutCommand, ScanCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DynamoConfig } from '../dynamo/config';
import { decodeThreadId } from '../tokens/thread-token';
import { GmailPort, GmailThread, TrashOptions, TrashResult } from './gmail.port';

const threadPk = (rawId: string): string => `THREAD#${rawId}`;

/**
 * A fake Gmail backed by the `FixtureGmail` DynamoDB table. State lives in the
 * table (not memory) so the API process and the spawned apply worker observe the
 * same threads across the process boundary. Tests script stale-thread failures
 * by re-putting a thread with mutated labels / message count.
 */
export class FixtureGmailAdapter extends GmailPort {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly cfg: DynamoConfig,
    private readonly tokenSecret: string,
  ) {
    super();
  }

  private get table(): string {
    return this.cfg.tables.fixtureGmail;
  }

  /** The demo "inbox": every fixture thread still carrying the INBOX label. */
  async search(_query: string, maxResults: number): Promise<GmailThread[]> {
    const { Items = [] } = await this.doc.send(new ScanCommand({ TableName: this.table }));
    return Items.map(itemToThread)
      .filter((t) => t.labelIds.includes('INBOX'))
      .slice(0, maxResults);
  }

  async trashThread(threadIdOpaque: string, opts: TrashOptions = {}): Promise<TrashResult> {
    const { scanMessageCount, requireInbox = true } = opts;

    let rawId: string;
    try {
      rawId = decodeThreadId(threadIdOpaque, { secret: this.tokenSecret, requireSigned: true });
    } catch {
      return { ok: false, applyError: 'invalid_token' };
    }

    const { Item } = await this.doc.send(
      new GetCommand({ TableName: this.table, Key: { pk: threadPk(rawId) } }),
    );
    if (!Item) return { ok: false, applyError: 'thread_changed: not found' };

    const labels: string[] = Item.labelIds ?? [];
    // Pre-flight stale-thread guards (mirrors the upstream executor).
    if (labels.includes('TRASH')) return { ok: true, alreadyInTrash: true };
    if (requireInbox && !labels.includes('INBOX')) {
      return { ok: false, applyError: 'thread_changed: no longer in INBOX' };
    }
    if (labels.includes('STARRED') || labels.includes('IMPORTANT')) {
      return { ok: false, applyError: 'thread_changed: STARRED/IMPORTANT added since scan' };
    }
    if (scanMessageCount != null && (Item.messageCount ?? 0) > scanMessageCount) {
      return { ok: false, applyError: 'thread_changed: message_count grew' };
    }

    const newLabels = labels.filter((l) => l !== 'INBOX').concat('TRASH');
    await this.doc.send(
      new UpdateCommand({
        TableName: this.table,
        Key: { pk: threadPk(rawId) },
        UpdateExpression: 'SET labelIds = :l',
        ExpressionAttributeValues: { ':l': newLabels },
      }),
    );
    return { ok: true };
  }

  // ----------------------------- seed / test helpers ------------------------

  /** Insert or overwrite a fixture thread (used by the seed script and tests). */
  async putThread(t: GmailThread): Promise<void> {
    await this.doc.send(
      new PutCommand({ TableName: this.table, Item: { pk: threadPk(t.threadId), ...t } }),
    );
  }
}

function itemToThread(i: Record<string, any>): GmailThread {
  return {
    threadId: i.threadId,
    labelIds: i.labelIds ?? [],
    messageCount: i.messageCount ?? 1,
    subject: i.subject ?? '',
    fromAddr: i.fromAddr ?? '',
    snippet: i.snippet ?? '',
    lastDate: i.lastDate ?? '',
  };
}
