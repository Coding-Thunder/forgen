export const API_VERSION = 'v1';
export const API_PREFIX = `api/${API_VERSION}`;

export const AUTH_SCOPES = {
  TENANT: 'TENANT',
  ADMIN: 'ADMIN',
} as const;
export type AuthScope = (typeof AUTH_SCOPES)[keyof typeof AUTH_SCOPES];

export const ROLE_SCOPES = {
  TENANT: 'TENANT',
  PLATFORM: 'PLATFORM',
} as const;
export type RoleScope = (typeof ROLE_SCOPES)[keyof typeof ROLE_SCOPES];

export const AUDIT_SCOPES = {
  TENANT: 'TENANT',
  PLATFORM: 'PLATFORM',
} as const;
export type AuditScope = (typeof AUDIT_SCOPES)[keyof typeof AUDIT_SCOPES];

export const MEMBERSHIP_STATUSES = {
  INVITED: 'INVITED',
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
} as const;
export type MembershipStatus =
  (typeof MEMBERSHIP_STATUSES)[keyof typeof MEMBERSHIP_STATUSES];

export const JOB_STATUSES = {
  PENDING: 'PENDING',
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;
export type JobStatus = (typeof JOB_STATUSES)[keyof typeof JOB_STATUSES];

export const PIPELINE_TYPES = {
  SURFACE_COMPOSITE: 'SURFACE_COMPOSITE',
  OBJECT_EDIT: 'OBJECT_EDIT',
  FULL_REDESIGN: 'FULL_REDESIGN',
} as const;
export type PipelineType = (typeof PIPELINE_TYPES)[keyof typeof PIPELINE_TYPES];

export const INITIAL_CATEGORY_SLUGS = [
  'tiles',
  'marble',
  'granite',
  'flooring',
  'paint',
  'wallpaper',
  'wall-panels',
  'furniture',
  'curtains',
  'kitchen-interiors',
  'bathroom-interiors',
  'complete-interior-redesign',
] as const;
export type InitialCategorySlug = (typeof INITIAL_CATEGORY_SLUGS)[number];

export const INITIAL_CATEGORY_DEFINITIONS: ReadonlyArray<{
  slug: InitialCategorySlug;
  name: string;
  pipelineType: PipelineType;
  sortOrder: number;
}> = [
  { slug: 'tiles', name: 'Tiles', pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE, sortOrder: 1 },
  { slug: 'marble', name: 'Marble', pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE, sortOrder: 2 },
  { slug: 'granite', name: 'Granite', pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE, sortOrder: 3 },
  { slug: 'flooring', name: 'Flooring', pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE, sortOrder: 4 },
  { slug: 'paint', name: 'Paint', pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE, sortOrder: 5 },
  { slug: 'wallpaper', name: 'Wallpaper', pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE, sortOrder: 6 },
  { slug: 'wall-panels', name: 'Wall Panels', pipelineType: PIPELINE_TYPES.SURFACE_COMPOSITE, sortOrder: 7 },
  { slug: 'furniture', name: 'Furniture', pipelineType: PIPELINE_TYPES.OBJECT_EDIT, sortOrder: 8 },
  { slug: 'curtains', name: 'Curtains', pipelineType: PIPELINE_TYPES.OBJECT_EDIT, sortOrder: 9 },
  { slug: 'kitchen-interiors', name: 'Kitchen Interiors', pipelineType: PIPELINE_TYPES.FULL_REDESIGN, sortOrder: 10 },
  { slug: 'bathroom-interiors', name: 'Bathroom Interiors', pipelineType: PIPELINE_TYPES.FULL_REDESIGN, sortOrder: 11 },
  { slug: 'complete-interior-redesign', name: 'Complete Interior Redesign', pipelineType: PIPELINE_TYPES.FULL_REDESIGN, sortOrder: 12 },
];

export const PRODUCT_STATUSES = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED',
} as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[keyof typeof PRODUCT_STATUSES];

export const ASSET_KINDS = {
  SWATCH: 'SWATCH',
  HERO: 'HERO',
  TEXTURE_TILE: 'TEXTURE_TILE',
  MASK_HINT: 'MASK_HINT',
} as const;
export type AssetKind = (typeof ASSET_KINDS)[keyof typeof ASSET_KINDS];

export const LEAD_STATUSES = {
  NEW: 'NEW',
  CONTACTED: 'CONTACTED',
  QUALIFIED: 'QUALIFIED',
  CLOSED: 'CLOSED',
} as const;
export type LeadStatus = (typeof LEAD_STATUSES)[keyof typeof LEAD_STATUSES];

export const PROJECT_STATUSES = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED',
} as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[keyof typeof PROJECT_STATUSES];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const CREDIT_TX_TYPES = {
  GRANT: 'GRANT',
  RESERVE: 'RESERVE',
  SETTLE: 'SETTLE',
  REFUND: 'REFUND',
  ADJUST: 'ADJUST',
  EXPIRE: 'EXPIRE',
} as const;
export type CreditTxType = (typeof CREDIT_TX_TYPES)[keyof typeof CREDIT_TX_TYPES];

export const TENANT_STATUSES = {
  TRIAL: 'TRIAL',
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
} as const;
export type TenantStatus = (typeof TENANT_STATUSES)[keyof typeof TENANT_STATUSES];

export const USER_STATUSES = {
  ACTIVE: 'ACTIVE',
  INVITED: 'INVITED',
  SUSPENDED: 'SUSPENDED',
} as const;
export type UserStatus = (typeof USER_STATUSES)[keyof typeof USER_STATUSES];

export const TENANT_PERMISSIONS = [
  'tenant:read',
  'tenant:update',
  'members:read',
  'members:manage',
  'roles:manage',
  'catalogue:read',
  'catalogue:write',
  'assets:read',
  'assets:write',
  'rooms:read',
  'rooms:write',
  'visualizations:read',
  'visualizations:create',
  'projects:read',
  'projects:write',
  'leads:read',
  'leads:manage',
  'credits:read',
  'analytics:read',
  'api-keys:manage',
  'audit:read',
] as const;
export type TenantPermission = (typeof TENANT_PERMISSIONS)[number];

export const DEFAULT_TENANT_ROLE_PERMISSIONS: Record<
  'owner' | 'admin' | 'editor' | 'viewer',
  readonly TenantPermission[]
> = {
  owner: TENANT_PERMISSIONS,
  admin: [
    'tenant:read',
    'tenant:update',
    'members:read',
    'members:manage',
    'roles:manage',
    'catalogue:read',
    'catalogue:write',
    'assets:read',
    'assets:write',
    'rooms:read',
    'rooms:write',
    'visualizations:read',
    'visualizations:create',
    'projects:read',
    'projects:write',
    'leads:read',
    'leads:manage',
    'credits:read',
    'analytics:read',
    'api-keys:manage',
    'audit:read',
  ],
  editor: [
    'tenant:read',
    'catalogue:read',
    'catalogue:write',
    'assets:read',
    'assets:write',
    'rooms:read',
    'visualizations:read',
    'visualizations:create',
    'projects:read',
    'projects:write',
    'leads:read',
    'leads:manage',
  ],
  viewer: [
    'tenant:read',
    'catalogue:read',
    'assets:read',
    'rooms:read',
    'visualizations:read',
    'projects:read',
    'leads:read',
    'analytics:read',
  ],
};

export const PLATFORM_PERMISSIONS = [
  'platform:tenants:read',
  'platform:tenants:manage',
  'platform:users:read',
  'platform:users:manage',
  'platform:plans:manage',
  'platform:subscriptions:manage',
  'platform:credits:manage',
  'platform:ai-usage:read',
  'platform:analytics:read',
  'platform:cms:manage',
  'platform:settings:manage',
  'platform:audit:read',
  'platform:health:read',
] as const;
export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];

export const ERROR_CODES = {
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  BAD_REQUEST: 'BAD_REQUEST',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ADMIN_ACCESS_REQUIRED: 'ADMIN_ACCESS_REQUIRED',
  TENANT_ISOLATION_VIOLATION: 'TENANT_ISOLATION_VIOLATION',
  TENANT_CONTEXT_REQUIRED: 'TENANT_CONTEXT_REQUIRED',
  TENANT_SUSPENDED: 'TENANT_SUSPENDED',
  API_KEY_INVALID: 'API_KEY_INVALID',
  LAST_OWNER_PROTECTED: 'LAST_OWNER_PROTECTED',
  INSUFFICIENT_CREDITS: 'INSUFFICIENT_CREDITS',
  CONCURRENCY_LIMIT_REACHED: 'CONCURRENCY_LIMIT_REACHED',
  JOB_INVALID_STATE: 'JOB_INVALID_STATE',
  SHARE_LINK_INVALID: 'SHARE_LINK_INVALID',
  AI_FEATURE_DISABLED: 'AI_FEATURE_DISABLED',
  AI_PROVIDER_DISABLED: 'AI_PROVIDER_DISABLED',
  STORAGE_INVALID_PATH: 'STORAGE_INVALID_PATH',
  STORAGE_NOT_FOUND: 'STORAGE_NOT_FOUND',
  UPLOAD_INVALID_TYPE: 'UPLOAD_INVALID_TYPE',
  UPLOAD_TOO_LARGE: 'UPLOAD_TOO_LARGE',
} as const;
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
