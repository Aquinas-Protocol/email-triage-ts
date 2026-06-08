/** No scan with that id. Controller maps to HTTP 404. */
export class ScanNotFoundError extends Error {
  constructor(scanId: string) {
    super(`no scan ${scanId}`);
    this.name = 'ScanNotFoundError';
  }
}

/** Scan is in a state that forbids the requested op. Controller maps to HTTP 409. */
export class ScanConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScanConflictError';
  }
}
