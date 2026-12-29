import {
  IsArray,
  IsEmail,
  IsEnum,
  IsHexColor,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { MEMBERSHIP_STATUSES, type MembershipStatus } from '@forge/shared';

export class CreateTenantDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsString()
  @MinLength(3)
  @MaxLength(60)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must contain lowercase letters, numbers, and single hyphens only',
  })
  slug: string;
}

export class UpdateTenantDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsHexColor()
  primaryColor?: string;

  @IsOptional()
  @IsHexColor()
  accentColor?: string;
}

export class AddMemberDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(24)
  @MaxLength(24)
  roleId: string;
}

export class UpdateMemberDto {
  @IsOptional()
  @IsString()
  @MinLength(24)
  @MaxLength(24)
  roleId?: string;

  @IsOptional()
  @IsEnum(MEMBERSHIP_STATUSES)
  status?: MembershipStatus;
}

export class CreateApiKeyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsArray()
  @IsString({ each: true })
  scopes: string[];
}
