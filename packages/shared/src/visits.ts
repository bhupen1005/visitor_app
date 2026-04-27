import { z } from 'zod';

export const VisitPurpose = z.enum(['MEETING', 'INTERVIEW', 'DELIVERY', 'VENDOR', 'OTHER']);
export type VisitPurpose = z.infer<typeof VisitPurpose>;

export const VisitStatus = z.enum(['CHECKED_IN', 'CHECKED_OUT']);
export type VisitStatus = z.infer<typeof VisitStatus>;

export const CheckinSource = z.enum(['KIOSK', 'STAFF']);
export type CheckinSource = z.infer<typeof CheckinSource>;

/**
 * Body for both kiosk and staff visit-create endpoints.
 * Same shape; the difference is auth + the source the server stamps onto the row.
 */
export const VisitCreateBody = z.object({
  visitorName: z.string().min(1).max(120),
  visitorPhone: z.string().min(3).max(40),
  visitorEmail: z.string().email().max(160).optional().nullable(),
  visitorCompany: z.string().max(120).optional().nullable(),
  hostId: z.string().uuid(),
  purpose: VisitPurpose,
  notes: z.string().max(500).optional().nullable(),
  photoConsent: z.boolean(),
  photoUploadId: z.string().uuid().optional().nullable(),
});
export type VisitCreateBody = z.infer<typeof VisitCreateBody>;

export const VisitListQuery = z.object({
  status: VisitStatus.optional(),
  hostId: z.string().uuid().optional(),
  q: z.string().max(100).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type VisitListQuery = z.infer<typeof VisitListQuery>;
