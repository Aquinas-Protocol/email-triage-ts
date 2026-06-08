import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { fromEvent, map, Observable } from 'rxjs';
import { LEDGER_EVENT, LedgerEvent } from './ledger.events';

/**
 * The additive live feed: polling REST stays the source of truth, while this
 * streams cull lifecycle events in Mission Control's `data: {json}\n\n` format.
 * Per-candidate apply events originate in the spawned worker and reach here via
 * the runner's stdout->EventEmitter2 bridge.
 */
@Controller('api/email-cull')
export class LedgerGateway {
  constructor(private readonly emitter: EventEmitter2) {}

  @Sse('ledger')
  stream(): Observable<MessageEvent> {
    return fromEvent(this.emitter, LEDGER_EVENT).pipe(
      map((event) => ({ data: event as LedgerEvent }) as MessageEvent),
    );
  }
}
