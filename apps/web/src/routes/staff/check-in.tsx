import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { type EmployeeMini, type VisitView, VisitPurpose, VisitCreateBody } from '@visitorapp/shared';
import { apiFetch, ApiError } from '../../lib/api';
import { useEmployeeSearch } from '../kiosk/use-employee-search';
import { cn } from '../../lib/cn';

const Schema = z
  .object({
    visitorName: z.string().min(1, 'Required').max(120),
    visitorPhone: z.string().min(3, 'Required').max(40),
    visitorEmail: z.string().email().or(z.literal('')).optional(),
    visitorCompany: z.string().max(120).optional(),
    purpose: VisitPurpose,
    notes: z.string().max(500).optional(),
  })
  .strict();
type Form = z.infer<typeof Schema>;

const PURPOSES = [
  ['MEETING', 'Meeting'],
  ['INTERVIEW', 'Interview'],
  ['DELIVERY', 'Delivery'],
  ['VENDOR', 'Vendor'],
  ['OTHER', 'Other'],
] as const;

export function StaffCheckInPage() {
  const navigate = useNavigate();
  const [host, setHost] = useState<EmployeeMini | null>(null);
  const [hostQ, setHostQ] = useState('');
  const { data: employees = [], isLoading } = useEmployeeSearch(hostQ);

  const form = useForm<Form>({
    resolver: zodResolver(Schema),
    defaultValues: {
      visitorName: '', visitorPhone: '', visitorEmail: '', visitorCompany: '',
      purpose: 'MEETING', notes: '',
    },
  });

  async function onSubmit(values: Form) {
    if (!host) {
      toast.error('Pick a host before submitting');
      return;
    }
    try {
      const body = VisitCreateBody.parse({
        visitorName: values.visitorName,
        visitorPhone: values.visitorPhone,
        visitorEmail: values.visitorEmail || null,
        visitorCompany: values.visitorCompany || null,
        hostId: host.id,
        purpose: values.purpose,
        notes: values.notes || null,
        photoConsent: false,
        photoUploadId: null,
      });
      const res = await apiFetch<{ visit: VisitView }>('/visits/staff', { method: 'POST', body });
      toast.success(`Checked in ${res.visit.visitorName}`);
      navigate('/staff/visits');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not check in');
    }
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-3xl">
      <h1 className="text-lg font-semibold mb-4">Check in a visitor</h1>
      <form className="grid grid-cols-1 md:grid-cols-2 gap-4" onSubmit={form.handleSubmit(onSubmit)}>
        <Field label="Full name" error={form.formState.errors.visitorName?.message}>
          <input {...form.register('visitorName')} autoFocus className="input" data-testid="staff-visitor-name" />
        </Field>
        <Field label="Phone" error={form.formState.errors.visitorPhone?.message}>
          <input {...form.register('visitorPhone')} inputMode="tel" className="input" data-testid="staff-visitor-phone" />
        </Field>
        <Field label="Email (optional)" error={form.formState.errors.visitorEmail?.message}>
          <input {...form.register('visitorEmail')} inputMode="email" className="input" />
        </Field>
        <Field label="Company (optional)">
          <input {...form.register('visitorCompany')} className="input" />
        </Field>

        <div className="md:col-span-2">
          <Field label="Host">
            <input
              value={host ? host.fullName : hostQ}
              onChange={(e) => {
                setHost(null);
                setHostQ(e.target.value);
              }}
              className="input"
              placeholder="Search employees…"
              data-testid="staff-host-search"
            />
          </Field>
          {!host && hostQ.length > 0 && (
            <ul className="mt-1 max-h-48 overflow-auto rounded-md border border-slate-200 bg-white">
              {isLoading && <li className="p-2 text-sm text-slate-500">Loading…</li>}
              {!isLoading && employees.length === 0 && <li className="p-2 text-sm text-slate-500">No matches.</li>}
              {employees.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    className={cn('w-full text-left p-2 text-sm hover:bg-slate-50')}
                    onClick={() => {
                      setHost(e);
                      setHostQ('');
                    }}
                    data-testid={`staff-host-option-${e.id}`}
                  >
                    <span className="font-medium">{e.fullName}</span>
                    <span className="ml-2 text-slate-500">{e.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Field label="Purpose">
          <select {...form.register('purpose')} className="input" data-testid="staff-purpose">
            {PURPOSES.map(([v, label]) => (
              <option key={v} value={v}>{label}</option>
            ))}
          </select>
        </Field>

        <Field label="Notes (optional)">
          <input {...form.register('notes')} className="input" />
        </Field>

        <div className="md:col-span-2 flex justify-end pt-2">
          <button
            type="submit"
            disabled={form.formState.isSubmitting || !host}
            className="rounded-md bg-brand text-brand-fg px-4 py-2 text-sm font-medium disabled:opacity-50"
            data-testid="staff-submit"
          >
            {form.formState.isSubmitting ? 'Submitting…' : 'Check in'}
          </button>
        </div>
      </form>

      <style>{`.input { width: 100%; border-radius: 0.375rem; border: 1px solid rgb(203 213 225); padding: 0.5rem 0.75rem; font-size: 0.875rem; }`}</style>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm text-slate-700">{label}</span>
      <div className="mt-1">{children}</div>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </label>
  );
}
