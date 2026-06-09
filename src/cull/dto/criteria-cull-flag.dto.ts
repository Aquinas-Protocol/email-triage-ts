import { IsArray, IsIn, IsInt, Max, Min } from 'class-validator';
import { SIGNAL_VALUES, SpamSignal } from '../../scoring/spam-signals';

/** Body for POST /criteria/cull-flag — the SIFT "Setup Email Cull Flag" modal. */
export class CriteriaCullFlagDto {
  @IsInt()
  @Min(0)
  @Max(100)
  threshold!: number;

  @IsArray()
  @IsIn(SIGNAL_VALUES, { each: true })
  signals!: SpamSignal[];
}
