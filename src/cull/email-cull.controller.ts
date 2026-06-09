import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CriteriaService } from '../criteria/criteria.service';
import { CriteriaCullFlagDto } from './dto/criteria-cull-flag.dto';
import { DecisionsDto } from './dto/decisions.dto';
import { EmailCullService } from './email-cull.service';
import { ScannerService } from './scanner.service';

/**
 * REST surface mirroring Domo's Mission Control cull routes. Reads are polled;
 * the additive SSE ledger (ledger.gateway) streams lifecycle events on top.
 */
@Controller('api/email-cull')
export class EmailCullController {
  constructor(
    private readonly service: EmailCullService,
    private readonly criteria: CriteriaService,
    private readonly scanner: ScannerService,
  ) {}

  @Post('scan')
  @HttpCode(201)
  runScan() {
    // Propose the fixture inbox in-process. Running here (not a separate CLI
    // process) is what lets scan.created reach the SSE ledger. -> SaveScanResult.
    return this.scanner.scan();
  }

  @Get('scans')
  async listScans(@Query('limit') limit?: string) {
    const scans = await this.service.listRecentScans(limit ? Number(limit) : 20);
    return { scans };
  }

  @Get('scans/:scanId')
  async getScan(@Param('scanId') scanId: string) {
    const got = await this.service.getScanWithCandidates(scanId);
    if (!got) throw new NotFoundException(`no scan ${scanId}`);
    return got;
  }

  @Post('scans/:scanId/decisions')
  @HttpCode(200)
  setDecisions(@Param('scanId') scanId: string, @Body() body: DecisionsDto) {
    // ScanNotFoundError -> 404, ScanConflictError -> 409 via CullExceptionFilter.
    return this.service.setDecisions(scanId, body.decisions);
  }

  @Post('scans/:scanId/apply')
  @HttpCode(200)
  apply(@Param('scanId') scanId: string) {
    // reviewing -> applying via CAS; ScanConflictError -> 409 if not reviewing.
    return this.service.apply(scanId);
  }

  @Post('scans/:scanId/dismiss')
  @HttpCode(200)
  async dismiss(@Param('scanId') scanId: string) {
    return { dismissed: await this.service.dismiss(scanId) };
  }

  @Get('criteria')
  criteriaDoc() {
    // Document body + audit snapshot (version/hash/threshold/signals) so the
    // dashboard header and the cull-flag modal hydrate from one call.
    return { ...this.criteria.content(), ...this.criteria.snapshot() };
  }

  @Post('criteria/cull-flag')
  @HttpCode(200)
  setCullFlag(@Body() body: CriteriaCullFlagDto) {
    // Writes the criteria file (re-stamps criteriaHash, bumps the version) and
    // streams a criteria.updated event over the SSE ledger.
    const snapshot = this.criteria.setCullFlag(body);
    this.service.emitCriteriaUpdated(snapshot);
    return { ...this.criteria.content(), ...snapshot };
  }
}
