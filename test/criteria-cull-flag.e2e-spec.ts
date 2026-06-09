import { INestApplication, ValidationPipe } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { LedgerEvent, LEDGER_EVENT } from '../src/cull/ledger.events';
import { AppModule } from '../src/app.module';

const FIXTURE = join(__dirname, '../fixtures/criteria.example.md');

/**
 * The cull-flag endpoint writes the criteria file, so the app is pointed at a
 * throwaway copy (basename preserved, since GET /criteria asserts it). The env
 * override is restored in afterAll so it can't leak to other e2e files.
 */
describe('POST /criteria/cull-flag (e2e)', () => {
  let app: INestApplication;
  let tmpDir: string;
  let prevEnv: string | undefined;

  beforeAll(async () => {
    prevEnv = process.env.CRITERIA_PATH;
    tmpDir = mkdtempSync(join(tmpdir(), 'criteria-'));
    copyFileSync(FIXTURE, join(tmpDir, 'criteria.example.md'));
    process.env.CRITERIA_PATH = join(tmpDir, 'criteria.example.md');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (prevEnv === undefined) delete process.env.CRITERIA_PATH;
    else process.env.CRITERIA_PATH = prevEnv;
    rmSync(tmpDir, { recursive: true, force: true });
  });

  const server = () => app.getHttpServer();

  it('saves threshold + signals, bumps the version, re-stamps the hash, and streams criteria.updated', async () => {
    const before = await request(server()).get('/api/email-cull/criteria').expect(200);
    expect(before.body.path).toBe('criteria.example.md'); // GET shape unchanged
    expect(before.body.criteriaVersion).toBe(3);
    expect(before.body.cullThreshold).toBe(85);

    const events: LedgerEvent[] = [];
    app.get(EventEmitter2).on(LEDGER_EVENT, (e: LedgerEvent) => events.push(e));

    const res = await request(server())
      .post('/api/email-cull/criteria/cull-flag')
      .send({ threshold: 92, signals: ['tld', 'bulk'] })
      .expect(200);
    expect(res.body.cullThreshold).toBe(92);
    expect(res.body.cullSignals).toEqual(['tld', 'bulk']);
    expect(res.body.criteriaVersion).toBe(4); // bumped
    expect(res.body.criteriaHash).not.toBe(before.body.criteriaHash); // re-stamped

    const evt = events.find((e) => e.event === 'criteria.updated');
    expect(evt).toMatchObject({ event: 'criteria.updated', threshold: 92, criteriaVersion: 4 });
  });

  it('400s on an out-of-range threshold and leaves the committed fixture untouched', async () => {
    await request(server())
      .post('/api/email-cull/criteria/cull-flag')
      .send({ threshold: 250, signals: [] })
      .expect(400);
    expect(readFileSync(FIXTURE, 'utf8')).toContain('criteria-version: 3');
  });
});
