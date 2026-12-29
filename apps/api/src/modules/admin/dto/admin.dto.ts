import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TENANT_STATUSES, type TenantStatus } from '@forge/shared';

export class UpdateTenantStatusDto {
  @IsEnum(TENANT_STATUSES)
  status: TenantStatus;
}

export class AdminGrantCreditsDto {
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  amount: number;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  reason: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  idempotencyKey: string;
}

export class CreatePlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsInt()
  @Min(0)
  monthlyCredits: number;

  @IsInt()
  @Min(1)
  maxUsers: number;

  @IsInt()
  @Min(1)
  maxProducts: number;

  @IsInt()
  @Min(1)
  maxConcurrentJobs: number;

  @IsInt()
  @Min(0)
  priceCents: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpsertCmsEntryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  namespace: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  key: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  locale?: string;

  @IsString()
  @MaxLength(4000)
  value: string;
}

export class UpsertPlatformSettingDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  key: string;

  @IsString()
  @MaxLength(2000)
  value: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}
