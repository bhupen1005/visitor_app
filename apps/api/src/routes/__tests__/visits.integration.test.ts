import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import type { FastifyInstance } from 'fastify';
import { createTestUser, makeApp, resetDb } from '../../test/helpers.js';
import { prisma } from '../../lib/prisma.js';
import { setMailer, CapturingMailer } from '../../lib/mailer.js';
import { signAccessToken } from '../../lib/jwt.js';
import { resetEnvCache } from '../../lib/env.js';
import { runAutoCheckout } from '../../jobs/auto-checkout.js';

let app: FastifyInstance;
let mailer: CapturingMailer;
let tmpRoot: string;

async function bearer(userId: string, role: 'ADMIN' | 'RECEPTION' | 'EMPLOYEE', email: string) {
  const token = await signAccessToken({ sub: userId, role, email });
  return `Bearer ${token}`;
}

async function jpegFixture(width = 200, height = 200): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 100, b: 50 } } })
    .jpeg()
    .toBuffer();
}

describe('visits (integration)', () => {
  beforeAll(async () => {
    tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'visits-it-'));
    process.env.PHOTO_ROOT = tmpRoot;
    resetEnvCache();
    app = await makeApp();
  });

  beforeEach(async () => {
    await resetDb();
    mailer = new CapturingMailer();
    setMailer(mailer);
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
    if (tmpRoot) await rm(tmpRoot, { recursive: true, force: true });
  });

  it('kiosk check-in creates a visit, notifies the host, writes audit', async () => {
    const host = await createTestUser({ email: 'host@x.com', role: 'EMPLOYEE', fullName: 'Host User' });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/visits/kiosk',
      payload: {
        visitorName: 'Mira Sharma',
        visitorPhone: '+910000000010',
        hostId: host.id,
        purpose: 'MEETING',
        photoConsent: false,
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.visitId).toBeTypeOf('string');
    expect(body.hostName).toBe('Host User');

    const stored = await prisma.visit.findUnique({ where: { id: body.visitId } });
    expect(stored?.checkedInBy).toBe('KIOSK');
    expect(stored?.status).toBe('CHECKED_IN');

    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]?.to).toBe('host@x.com');

    const audit = await prisma.auditLog.findMany({ where: { entity: 'visit' } });
    expect(audit.some((a) => a.action === 'visit.create')).toBe(true);
  });

  it('staff check-in requires auth and stamps the user', async () => {
    const host = await createTestUser({ email: 'host@x.com', role: 'EMPLOYEE' });
    const reception = await createTestUser({ email: 'r@x.com', role: 'RECEPTION' });

    const noauth = await app.inject({
      method: 'POST',
      url: '/api/v1/visits/staff',
      payload: { visitorName: 'X', visitorPhone: '+910000000099', hostId: host.id, purpose: 'MEETING', photoConsent: false },
    });
    expect(noauth.statusCode).toBe(401);

    const ok = await app.inject({
      method: 'POST',
      url: '/api/v1/visits/staff',
      headers: { authorization: await bearer(reception.id, 'RECEPTION', reception.email) },
      payload: { visitorName: 'Y', visitorPhone: '+910000000088', hostId: host.id, purpose: 'INTERVIEW', photoConsent: false },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().visit.source).toBe('STAFF');
  });

  it('rejects check-in for inactive or non-employee host', async () => {
    const inactive = await createTestUser({ email: 'i@x.com', role: 'EMPLOYEE', isActive: false });
    const admin = await createTestUser({ email: 'a@x.com', role: 'ADMIN' });

    const r1 = await app.inject({
      method: 'POST',
      url: '/api/v1/visits/kiosk',
      payload: { visitorName: 'X', visitorPhone: '+910000000099', hostId: inactive.id, purpose: 'MEETING', photoConsent: false },
    });
    expect(r1.statusCode).toBe(400);

    const r2 = await app.inject({
      method: 'POST',
      url: '/api/v1/visits/kiosk',
      payload: { visitorName: 'X', visitorPhone: '+910000000099', hostId: admin.id, purpose: 'MEETING', photoConsent: false },
    });
    expect(r2.statusCode).toBe(400);
  });

  it('full photo upload → attach → fetch via signed URL flow', async () => {
    const host = await createTestUser({ email: 'host@x.com', role: 'EMPLOYEE' });
    const reception = await createTestUser({ email: 'r@x.com', role: 'RECEPTION' });

    // 1. Upload a selfie via the public photos endpoint.
    const jpg = await jpegFixture();
    const boundary = '----visitorapp-test-boundary';
    const payload = Buffer.concat([
      Buffer.from(`--${boundary}\r\n`),
      Buffer.from(`Content-Disposition: form-data; name="file"; filename="selfie.jpg"\r\n`),
      Buffer.from(`Content-Type: image/jpeg\r\n\r\n`),
      jpg,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const upload = await app.inject({
      method: 'POST',
      url: '/api/v1/photos/upload',
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
        'content-length': String(payload.length),
      },
      payload,
    });
    expect(upload.statusCode).toBe(200);
    const { photoUploadId } = upload.json();
    expect(photoUploadId).toBeTypeOf('string');

    // 2. Create visit attaching the photoUploadId.
    const create = await app.inject({
      method: 'POST',
      url: '/api/v1/visits/staff',
      headers: { authorization: await bearer(reception.id, 'RECEPTION', reception.email) },
      payload: {
        visitorName: 'P',
        visitorPhone: '+910000000099',
        hostId: host.id,
        purpose: 'MEETING',
        photoConsent: true,
        photoUploadId,
      },
    });
    expect(create.statusCode).toBe(200);
    const visitId = create.json().visit.id;

    const stored = await prisma.visit.findUnique({ where: { id: visitId } });
    expect(stored?.photoPath).toBeTruthy();

    // The pending upload row is consumed.
    expect(await prisma.pendingUpload.count()).toBe(0);

    // 3. Fetch detail to get signed photo URL, then GET it.
    const detail = await app.inject({
      method: 'GET',
      url: `/api/v1/visits/${visitId}`,
      headers: { authorization: await bearer(reception.id, 'RECEPTION', reception.email) },
    });
    expect(detail.statusCode).toBe(200);
    const photoUrl: string = detail.json().photoUrl;
    expect(photoUrl).toContain(`/api/v1/visits/${visitId}/photo`);

    const photo = await app.inject({
      method: 'GET',
      url: photoUrl,
      headers: { authorization: await bearer(reception.id, 'RECEPTION', reception.email) },
    });
    expect(photo.statusCode).toBe(200);
    expect(photo.headers['content-type']).toContain('image/jpeg');
    expect(photo.rawPayload.length).toBeGreaterThan(0);
  });

  it('rejects photoUploadId without consent', async () => {
    const host = await createTestUser({ email: 'host@x.com', role: 'EMPLOYEE' });
    // Create a fake pendingUpload row directly.
    const pending = await prisma.pendingUpload.create({
      data: { filePath: 'fake.jpg', expiresAt: new Date(Date.now() + 60_000) },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/visits/kiosk',
      payload: { visitorName: 'X', visitorPhone: '+910000000099', hostId: host.id, purpose: 'MEETING', photoConsent: false, photoUploadId: pending.id },
    });
    expect(res.statusCode).toBe(400);
  });

  it('manual checkout flips status and writes audit', async () => {
    const host = await createTestUser({ email: 'h@x.com', role: 'EMPLOYEE' });
    const reception = await createTestUser({ email: 'r@x.com', role: 'RECEPTION' });
    const create = await app.inject({
      method: 'POST',
      url: '/api/v1/visits/staff',
      headers: { authorization: await bearer(reception.id, 'RECEPTION', reception.email) },
      payload: { visitorName: 'A', visitorPhone: '+910000000099', hostId: host.id, purpose: 'MEETING', photoConsent: false },
    });
    const visitId = create.json().visit.id;

    const out = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitId}/checkout`,
      headers: { authorization: await bearer(reception.id, 'RECEPTION', reception.email) },
    });
    expect(out.statusCode).toBe(200);
    expect(out.json().visit.status).toBe('CHECKED_OUT');

    const dup = await app.inject({
      method: 'POST',
      url: `/api/v1/visits/${visitId}/checkout`,
      headers: { authorization: await bearer(reception.id, 'RECEPTION', reception.email) },
    });
    expect(dup.statusCode).toBe(400);
  });

  it('list scopes EMPLOYEE to their own hosted visits', async () => {
    const a = await createTestUser({ email: 'a@x.com', role: 'EMPLOYEE' });
    const b = await createTestUser({ email: 'b@x.com', role: 'EMPLOYEE' });
    const reception = await createTestUser({ email: 'r@x.com', role: 'RECEPTION' });
    const auth = { authorization: await bearer(reception.id, 'RECEPTION', reception.email) };

    await app.inject({
      method: 'POST',
      url: '/api/v1/visits/staff',
      headers: auth,
      payload: { visitorName: 'For A', visitorPhone: '+910000000099', hostId: a.id, purpose: 'MEETING', photoConsent: false },
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/visits/staff',
      headers: auth,
      payload: { visitorName: 'For B', visitorPhone: '+910000000099', hostId: b.id, purpose: 'MEETING', photoConsent: false },
    });

    const aList = await app.inject({
      method: 'GET',
      url: '/api/v1/visits',
      headers: { authorization: await bearer(a.id, 'EMPLOYEE', a.email) },
    });
    const items = aList.json().visits as Array<{ visitorName: string }>;
    expect(items).toHaveLength(1);
    expect(items[0]?.visitorName).toBe('For A');
  });

  it('auto-checkout sweeps stale visits and stamps "auto"', async () => {
    const host = await createTestUser({ email: 'h@x.com', role: 'EMPLOYEE' });
    // Create a visit, then back-date it.
    const v = await prisma.visit.create({
      data: {
        visitorName: 'old',
        visitorPhone: '+910000000099',
        hostId: host.id,
        purpose: 'MEETING',
        photoConsent: false,
        checkedInBy: 'KIOSK',
        checkedInAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      },
    });
    const result = await runAutoCheckout();
    expect(result.swept).toBeGreaterThanOrEqual(1);
    const refreshed = await prisma.visit.findUnique({ where: { id: v.id } });
    expect(refreshed?.status).toBe('CHECKED_OUT');
    expect(refreshed?.checkedOutBy).toBe('auto');
  });
});
