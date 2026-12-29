import { z } from 'zod';
import {
  ASSET_KINDS,
  LEAD_STATUSES,
  MEMBERSHIP_STATUSES,
  PIPELINE_TYPES,
  PRODUCT_STATUSES,
  PROJECT_STATUSES,
  TENANT_STATUSES,
} from '@forge/shared';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
}).strict();

export const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().min(3).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
}).strict();

export const updateTenantSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
}).strict();

export const addMemberSchema = z.object({
  email: z.string().trim().email().max(254),
  roleId: z.string().length(24),
}).strict();

export const updateMemberSchema = z.object({
  roleId: z.string().length(24).optional(),
  status: z.enum(Object.values(MEMBERSHIP_STATUSES) as [string, ...string[]]).optional(),
}).strict();

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
  scopes: z.array(z.string()).min(1),
}).strict();

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  pipelineType: z.enum(Object.values(PIPELINE_TYPES) as [string, ...string[]]),
}).strict();

export const createProductSchema = z.object({
  categoryId: z.string().length(24),
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().min(2).max(160),
  description: z.string().max(2000).optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
  tags: z.array(z.string()).optional(),
  status: z.enum(Object.values(PRODUCT_STATUSES) as [string, ...string[]]).optional(),
}).strict();

export const updateProductSchema = z.object({
  categoryId: z.string().length(24).optional(),
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().max(2000).optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
  tags: z.array(z.string()).optional(),
  status: z.enum(Object.values(PRODUCT_STATUSES) as [string, ...string[]]).optional(),
}).strict();

export const assetKindSchema = z.enum(Object.values(ASSET_KINDS) as [string, ...string[]]);

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(160),
  roomId: z.string().length(24).optional(),
  productIds: z.array(z.string().length(24)).optional(),
  notes: z.string().max(2000).optional(),
}).strict();

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  status: z.enum(Object.values(PROJECT_STATUSES) as [string, ...string[]]).optional(),
  notes: z.string().max(2000).optional(),
}).strict();

export const createPublicLeadSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerEmail: z.string().trim().email().max(254),
  customerPhone: z.string().max(40).optional(),
  message: z.string().max(2000).optional(),
  roomId: z.string().length(24).optional(),
  productIds: z.array(z.string().length(24)).optional(),
}).strict();

export const updateLeadStatusSchema = z.object({
  status: z.enum(Object.values(LEAD_STATUSES) as [string, ...string[]]),
}).strict();

export const createVisualizationSchema = z.object({
  roomId: z.string().length(24),
  productId: z.string().length(24),
  idempotencyKey: z.string().min(8).max(128),
  targetSurface: z.enum(['floor', 'wall']).optional(),
}).strict();

export const updateTenantStatusSchema = z.object({
  status: z.enum(Object.values(TENANT_STATUSES) as [string, ...string[]]),
}).strict();

export const adminGrantCreditsSchema = z.object({
  amount: z.number().int().min(1).max(1_000_000),
  reason: z.string().min(3).max(200),
  idempotencyKey: z.string().min(8).max(128),
}).strict();

export const createPlanSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(80),
  monthlyCredits: z.number().int().min(0),
  maxUsers: z.number().int().min(1),
  maxProducts: z.number().int().min(1),
  maxConcurrentJobs: z.number().int().min(1),
  priceCents: z.number().int().min(0),
  active: z.boolean().optional(),
}).strict();

export const upsertCmsSchema = z.object({
  namespace: z.string().trim().min(1).max(64),
  key: z.string().trim().min(1).max(120),
  locale: z.string().trim().min(2).max(10).optional(),
  value: z.string().max(4000),
}).strict();

export const upsertSettingSchema = z.object({
  key: z.string().trim().min(2).max(80),
  value: z.string().max(2000),
  description: z.string().max(300).optional(),
}).strict();
