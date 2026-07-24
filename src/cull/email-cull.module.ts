import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { Clock, SystemClock } from '../common/clock';
import { CriteriaService } from '../criteria/criteria.service';
import { DynamoConfig, loadDynamoConfig } from '../dynamo/config';
import { makeDocClient, makeDynamoClient } from '../dynamo/client';
import { ApplyEvent } from '../apply/apply-event';
import { ApplyRunner, LocalSubprocessApplyRunner } from '../apply/apply-runner';
import { FixtureGmailAdapter } from '../gmail/fixture-gmail.adapter';
import { GmailPort } from '../gmail/gmail.port';
import { FixtureSpamScorer } from '../scoring/fixture-spam-scorer';
import { LlmSpamScorer } from '../scoring/llm-spam-scorer';
import { OpenAiSpamScorer } from '../scoring/openai-spam-scorer';
import { SpamScorer } from '../scoring/spam-scorer.port';
import { CullExceptionFilter } from './cull-exception.filter';
import { EmailCullController } from './email-cull.controller';
import { EmailCullRepository } from './email-cull.repository';
import { EmailCullService } from './email-cull.service';
import { ScannerService } from './scanner.service';
import { LedgerGateway } from './ledger.gateway';
import { LEDGER_EVENT } from './ledger.events';

export const DYNAMO_CONFIG = Symbol('DYNAMO_CONFIG');
export const DOC_CLIENT = Symbol('DOC_CLIENT');
export const TOKEN_SECRET = Symbol('TOKEN_SECRET');
export const CRITERIA_PATH = Symbol('CRITERIA_PATH');

/**
 * Wires the cull feature. Factory providers keep the service/repository POJO-
 * constructable (and unit-testable) while DI supplies the doc client, config,
 * clock, criteria path, and token secret.
 */
@Module({
  controllers: [EmailCullController, LedgerGateway],
  providers: [
    { provide: DYNAMO_CONFIG, useFactory: loadDynamoConfig },
    {
      provide: DOC_CLIENT,
      useFactory: (cfg: DynamoConfig) => makeDocClient(makeDynamoClient(cfg)),
      inject: [DYNAMO_CONFIG],
    },
    {
      provide: TOKEN_SECRET,
      useFactory: () => process.env.THREAD_TOKEN_SECRET ?? 'dev-thread-token-secret',
    },
    {
      provide: CRITERIA_PATH,
      useFactory: () =>
        process.env.CRITERIA_PATH ?? join(process.cwd(), 'fixtures', 'criteria.example.md'),
    },
    { provide: Clock, useClass: SystemClock },
    {
      provide: CriteriaService,
      useFactory: (path: string) => new CriteriaService(path),
      inject: [CRITERIA_PATH],
    },
    {
      provide: EmailCullRepository,
      useFactory: (doc: DynamoDBDocumentClient, cfg: DynamoConfig) =>
        new EmailCullRepository(doc, cfg),
      inject: [DOC_CLIENT, DYNAMO_CONFIG],
    },
    {
      provide: GmailPort,
      useFactory: (doc: DynamoDBDocumentClient, cfg: DynamoConfig, secret: string) =>
        new FixtureGmailAdapter(doc, cfg, secret),
      inject: [DOC_CLIENT, DYNAMO_CONFIG, TOKEN_SECRET],
    },
    {
      // Fixture by default (hermetic, zero credentials); SPAM_SCORER=llm selects
      // the Haiku 4.5 scorer (reads ANTHROPIC_API_KEY); SPAM_SCORER=openai selects
      // the gpt-4.1-mini scorer (reads OPENAI_API_KEY).
      provide: SpamScorer,
      useFactory: () => {
        switch (process.env.SPAM_SCORER ?? 'fixture') {
          case 'llm':
            return new LlmSpamScorer();
          case 'openai':
            return new OpenAiSpamScorer();
          default:
            return new FixtureSpamScorer();
        }
      },
    },
    {
      provide: ApplyRunner,
      useFactory: (emitter: EventEmitter2) =>
        new LocalSubprocessApplyRunner((e: ApplyEvent) => emitter.emit(LEDGER_EVENT, e)),
      inject: [EventEmitter2],
    },
    {
      provide: EmailCullService,
      useFactory: (
        repo: EmailCullRepository,
        criteria: CriteriaService,
        clock: Clock,
        secret: string,
        runner: ApplyRunner,
        emitter: EventEmitter2,
      ) => new EmailCullService(repo, criteria, clock, secret, runner, emitter),
      inject: [EmailCullRepository, CriteriaService, Clock, TOKEN_SECRET, ApplyRunner, EventEmitter2],
    },
    {
      provide: ScannerService,
      useFactory: (
        gmail: GmailPort,
        cull: EmailCullService,
        secret: string,
        scorer: SpamScorer,
        criteria: CriteriaService,
      ) => new ScannerService(gmail, cull, secret, scorer, criteria),
      inject: [GmailPort, EmailCullService, TOKEN_SECRET, SpamScorer, CriteriaService],
    },
    { provide: APP_FILTER, useClass: CullExceptionFilter },
  ],
  exports: [
    EmailCullService,
    ScannerService,
    EmailCullRepository,
    CriteriaService,
    GmailPort,
    SpamScorer,
    ApplyRunner,
    DOC_CLIENT,
    DYNAMO_CONFIG,
  ],
})
export class EmailCullModule {}
