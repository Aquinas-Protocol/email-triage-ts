import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { ScanConflictError, ScanNotFoundError } from './cull.errors';

/**
 * Maps domain errors to HTTP: a missing scan -> 404, a forbidden-state op -> 409.
 * Keeping the mapping here lets the service throw plain typed errors and stay
 * transport-agnostic.
 */
@Catch(ScanNotFoundError, ScanConflictError)
export class CullExceptionFilter implements ExceptionFilter {
  catch(err: ScanNotFoundError | ScanConflictError, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const status =
      err instanceof ScanNotFoundError ? HttpStatus.NOT_FOUND : HttpStatus.CONFLICT;
    res.status(status).json({ statusCode: status, error: err.name, message: err.message });
  }
}
