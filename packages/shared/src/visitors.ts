// Lightweight visitor + employee DTOs the frontend reuses to render lists.
import type { VisitPurpose, VisitStatus, CheckinSource } from './visits.js';

export interface EmployeeMini {
  id: string;
  fullName: string;
  email: string;
}

export interface VisitView {
  id: string;
  visitorName: string;
  visitorPhone: string;
  visitorEmail: string | null;
  visitorCompany: string | null;
  hostId: string;
  hostName: string;
  hostEmail: string;
  purpose: VisitPurpose;
  notes: string | null;
  status: VisitStatus;
  source: CheckinSource;
  photoConsent: boolean;
  hasPhoto: boolean;
  checkedInAt: string;
  checkedOutAt: string | null;
  checkedOutBy: string | null;
}
