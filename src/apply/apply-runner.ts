import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { ApplyEvent, ApplyEventSink } from './apply-event';
import { ApplyDeps, applyScan } from './apply-scan';

/**
 * The seam that localizes the apply-execution choice. Phase 1 ships
 * `LocalSubprocessApplyRunner`; Phase 2 swaps in a `FargateTaskApplyRunner`
 * (ECS RunTask via EventBridge) without touching the controller's
 * transition + reconcile logic.
 */
export abstract class ApplyRunner {
  abstract run(scanId: string): Promise<void>;
}

/** In-process runner — fast, deterministic apply for tests and the demo. */
export class InProcessApplyRunner extends ApplyRunner {
  constructor(
    private readonly deps: ApplyDeps,
    private readonly sink?: ApplyEventSink,
  ) {
    super();
  }

  run(scanId: string): Promise<void> {
    return applyScan(this.deps, scanId, this.sink);
  }
}

const APPLY_TIMEOUT_MS = 600_000;

/**
 * Production runner: spawns the apply worker as a SEPARATE OS process (crash
 * isolation) with a hard timeout, bridging its JSONL stdout to a sink. On
 * timeout it kills the child and resolves anyway — the scan is left in
 * `applying` for the route-side reconciler to settle.
 */
export class LocalSubprocessApplyRunner extends ApplyRunner {
  constructor(
    private readonly sink?: ApplyEventSink,
    private readonly timeoutMs = APPLY_TIMEOUT_MS,
  ) {
    super();
  }

  run(scanId: string): Promise<void> {
    return new Promise((resolve) => {
      // In dev the worker is .ts (run via `node --import tsx`); after build it is
      // plain .js. No shell — process.execPath + an args array is cross-platform.
      const dev = __filename.endsWith('.ts');
      const entry = join(__dirname, dev ? 'apply.main.ts' : 'apply.main.js');
      const args = dev
        ? ['--import', 'tsx', entry, '--scan-id', scanId]
        : [entry, '--scan-id', scanId];

      const child = spawn(process.execPath, args, { env: process.env });

      let buffer = '';
      child.stdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) this.emit(line);
      });
      child.stderr.on('data', (chunk: Buffer) => process.stderr.write(chunk));

      const timer = setTimeout(() => child.kill(), this.timeoutMs);
      child.on('close', () => {
        clearTimeout(timer);
        if (buffer) this.emit(buffer);
        resolve();
      });
      child.on('error', () => {
        clearTimeout(timer);
        resolve(); // the reconciler settles a failed spawn
      });
    });
  }

  private emit(line: string): void {
    const trimmed = line.trim();
    if (!trimmed || !this.sink) return;
    try {
      this.sink(JSON.parse(trimmed) as ApplyEvent);
    } catch {
      /* non-JSON log line from the child */
    }
  }
}
