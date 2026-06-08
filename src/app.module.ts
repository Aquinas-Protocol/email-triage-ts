import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ServeStaticModule } from '@nestjs/serve-static';
import { EmailCullModule } from './cull/email-cull.module';
import { HealthController } from './health/health.controller';

/**
 * Root module. EventEmitter backs the SSE ledger; ServeStatic serves the built
 * dashboard SPA (and the raw ledger demo page) from `public/`, with the API +
 * health routes excluded so the SPA's index.html fallback can't shadow them.
 */
@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'public'),
      // Named wildcard (Express 5 / path-to-regexp v8 — a bare '/api/*' throws at
      // boot). Keeps the API + health routes from being shadowed by the SPA's
      // static index.html fallback.
      exclude: ['/api/{*splat}', '/health'],
    }),
    EmailCullModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
