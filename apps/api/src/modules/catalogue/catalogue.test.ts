import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { ERROR_CODES, LEAD_STATUSES, PRODUCT_STATUSES } from '@forge/shared';
import { AppError } from '../../common/app.error';
import {
  detectImageMimeType,
  validateUploadedImage,
} from '../../common/image-validation.util';
import { CatalogueService } from './catalogue.service';
import { CustomerFlowService } from './customer-flow.service';

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
]);
const JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0,
]);
const WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
]);

test('detects valid JPEG, PNG, and WebP magic bytes and rejects disguised files', () => {
  assert.equal(detectImageMimeType(PNG_BYTES), 'image/png');
  assert.equal(detectImageMimeType(JPEG_BYTES), 'image/jpeg');
  assert.equal(detectImageMimeType(WEBP_BYTES), 'image/webp');

  const disguisedSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
  assert.equal(detectImageMimeType(disguisedSvg), null);

  assert.throws(
    () => validateUploadedImage(disguisedSvg, 1024 * 1024),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.UPLOAD_INVALID_TYPE,
  );
  assert.throws(
    () => validateUploadedImage(PNG_BYTES, 8),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.UPLOAD_TOO_LARGE,
  );
});

test('public storefront hides draft product assets and cross-tenant assets', async () => {
  const tenantAId = new Types.ObjectId().toString();
  const draftProductId = new Types.ObjectId();
  const activeProductId = new Types.ObjectId();
  const draftAssetId = new Types.ObjectId();
  const activeAssetId = new Types.ObjectId();

  const assets = new Map<string, { _id: Types.ObjectId; tenantId: string; productId: Types.ObjectId; storageKey: string }>([
    [draftAssetId.toString(), { _id: draftAssetId, tenantId: tenantAId, productId: draftProductId, storageKey: `${tenantAId}/products/d.png` }],
    [activeAssetId.toString(), { _id: activeAssetId, tenantId: tenantAId, productId: activeProductId, storageKey: `${tenantAId}/products/a.png` }],
  ]);
  const products = new Map<string, { _id: Types.ObjectId; tenantId: string; status: string }>([
    [draftProductId.toString(), { _id: draftProductId, tenantId: tenantAId, status: PRODUCT_STATUSES.DRAFT }],
    [activeProductId.toString(), { _id: activeProductId, tenantId: tenantAId, status: PRODUCT_STATUSES.ACTIVE }],
  ]);

  const service = new CatalogueService(
    {} as never,
    {
      findById: async (ctx: { tenantId: string }, id: string) => {
        const p = products.get(id);
        return p && p.tenantId === ctx.tenantId ? p : null;
      },
    } as never,
    {
      findById: async (ctx: { tenantId: string }, id: string) => {
        const a = assets.get(id);
        return a && a.tenantId === ctx.tenantId ? a : null;
      },
    } as never,
    {
      getObject: async (tenantId: string, key: string) => ({
        meta: { key, tenantId, mimeType: 'image/png', bytes: 1, checksumSha256: 'x' },
        bytes: new Uint8Array([1]),
      }),
    } as never,
    { all: { MAX_UPLOAD_BYTES: 1024 * 1024 } } as never,
    { recordTenantAction: async () => undefined } as never,
  );

  // Draft product asset cannot be streamed publicly.
  await assert.rejects(
    () => service.readPublicAssetBytes(tenantAId, draftAssetId.toString()),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.NOT_FOUND,
  );

  // Tenant B cannot stream Tenant A's active asset.
  const tenantBId = new Types.ObjectId().toString();
  await assert.rejects(
    () => service.readPublicAssetBytes(tenantBId, activeAssetId.toString()),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.NOT_FOUND,
  );

  // Tenant A active asset streams cleanly.
  const ok = await service.readPublicAssetBytes(tenantAId, activeAssetId.toString());
  assert.equal(ok.meta.tenantId, tenantAId);
});

test('public room reads and lead submissions enforce session and tenant ownership', async () => {
  const tenantAId = new Types.ObjectId().toString();
  const tenantBId = new Types.ObjectId().toString();
  const roomId = new Types.ObjectId();
  const activeProductId = new Types.ObjectId();
  const foreignProductId = new Types.ObjectId();

  const service = new CustomerFlowService(
    {
      create: async (_ctx: { tenantId: string }, data: Record<string, unknown>) => ({
        _id: roomId,
        ...data,
      }),
      findById: async (ctx: { tenantId: string }, id: string) => {
        if (ctx.tenantId === tenantAId && id === roomId.toString()) {
          return {
            _id: roomId,
            storageKey: `${tenantAId}/rooms/r.png`,
            customerSessionHash: require('crypto')
              .createHash('sha256')
              .update('session-token-owner-12345')
              .digest('hex'),
          };
        }
        return null;
      },
    } as never,
    {} as never,
    {
      create: async (_ctx: { tenantId: string }, data: Record<string, unknown>) => ({
        _id: new Types.ObjectId(),
        status: data.status ?? LEAD_STATUSES.NEW,
      }),
    } as never,
    {
      findById: async (ctx: { tenantId: string }, id: string) => {
        if (ctx.tenantId === tenantAId && id === activeProductId.toString()) {
          return { _id: activeProductId, status: PRODUCT_STATUSES.ACTIVE };
        }
        if (ctx.tenantId === tenantBId && id === foreignProductId.toString()) {
          return { _id: foreignProductId, status: PRODUCT_STATUSES.ACTIVE };
        }
        return null;
      },
    } as never,
    {
      putObject: async () => ({
        key: `${tenantAId}/rooms/r.png`,
        tenantId: tenantAId,
        mimeType: 'image/png',
        bytes: PNG_BYTES.byteLength,
        checksumSha256: 'abc',
      }),
      getObject: async (tenantId: string, key: string) => ({
        meta: { key, tenantId, mimeType: 'image/png', bytes: 1, checksumSha256: 'abc' },
        bytes: new Uint8Array([1]),
      }),
    } as never,
    { all: { MAX_UPLOAD_BYTES: 1024 * 1024 } } as never,
    { recordTenantAction: async () => undefined } as never,
  );

  // Wrong customer session cannot read room photo.
  await assert.rejects(
    () =>
      service.readPublicRoomBytes(tenantAId, roomId.toString(), 'session-token-attacker-999'),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.NOT_FOUND,
  );

  // Correct owner session can read room photo.
  const ok = await service.readPublicRoomBytes(
    tenantAId,
    roomId.toString(),
    'session-token-owner-12345',
  );
  assert.equal(ok.meta.tenantId, tenantAId);

  // Lead referencing Tenant B product inside Tenant A is rejected.
  await assert.rejects(
    () =>
      service.submitPublicLead(tenantAId, {
        customerName: 'Alex',
        customerEmail: 'alex@example.com',
        productIds: [foreignProductId.toString()],
      }),
    (err: unknown) => err instanceof AppError && err.code === ERROR_CODES.FORBIDDEN,
  );

  // Lead referencing Tenant A active product + own room succeeds.
  const lead = await service.submitPublicLead(
    tenantAId,
    {
      customerName: 'Alex',
      customerEmail: 'alex@example.com',
      roomId: roomId.toString(),
      productIds: [activeProductId.toString()],
    },
    'session-token-owner-12345',
  );
  assert.equal(lead.status, LEAD_STATUSES.NEW);
});
