/**
 * Injectable clock so time-dependent logic (24h scan expiry) is testable
 * without sleeping. Abstract class (not interface) so it doubles as a Nest DI
 * token.
 */
export abstract class Clock {
  abstract now(): Date;
}

export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}

/** Test clock with a settable instant. */
export class FixedClock extends Clock {
  constructor(private instant: Date) {
    super();
  }
  set(instant: Date): void {
    this.instant = instant;
  }
  now(): Date {
    return this.instant;
  }
}
