import {
  IsArray,
  IsEmail,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ASSET_KINDS,
  LEAD_STATUSES,
  PIPELINE_TYPES,
  PRODUCT_STATUSES,
  PROJECT_STATUSES,
  type AssetKind,
  type LeadStatus,
  type PipelineType,
  type ProductStatus,
  type ProjectStatus,
} from '@forge/shared';

export class CreateCategoryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must use lowercase alphanumeric characters and hyphens',
  })
  slug: string;

  @IsEnum(PIPELINE_TYPES)
  pipelineType: PipelineType;
}

export class CreateProductDto {
  @IsString()
  @MinLength(24)
  @MaxLength(24)
  categoryId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  sku: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsEnum(PRODUCT_STATUSES)
  status?: ProductStatus;
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @MinLength(24)
  @MaxLength(24)
  categoryId?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsEnum(PRODUCT_STATUSES)
  status?: ProductStatus;
}

export class UploadAssetMetaDto {
  @IsOptional()
  @IsEnum(ASSET_KINDS)
  kind?: AssetKind;
}

export class CreateProjectDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name: string;

  @IsOptional()
  @IsString()
  @MinLength(24)
  @MaxLength(24)
  roomId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  productIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class UpdateProjectDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsEnum(PROJECT_STATUSES)
  status?: ProjectStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CreatePublicLeadDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  customerName: string;

  @IsEmail()
  @MaxLength(254)
  customerEmail: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  customerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  @IsOptional()
  @IsString()
  @MinLength(24)
  @MaxLength(24)
  roomId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  productIds?: string[];
}

export class UpdateLeadStatusDto {
  @IsEnum(LEAD_STATUSES)
  status: LeadStatus;
}
