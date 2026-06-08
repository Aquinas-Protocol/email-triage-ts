import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsString, ValidateNested } from 'class-validator';
import { CANDIDATES_PER_SCAN_MAX } from '../cull.constants';

export class DecisionItemDto {
  @IsString()
  candidateId!: string;

  @IsIn(['approve', 'reject', 'pending'])
  decision!: 'approve' | 'reject' | 'pending';
}

export class DecisionsDto {
  @IsArray()
  @ArrayMaxSize(CANDIDATES_PER_SCAN_MAX)
  @ValidateNested({ each: true })
  @Type(() => DecisionItemDto)
  decisions!: DecisionItemDto[];
}
