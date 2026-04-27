import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  VisitCreateBody,
  type EmployeeMini,
  type VisitPurpose,
} from '@visitorapp/shared';
import { apiFetch, ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { useEmployeeSearch } from './use-employee-search';
import { CameraCapture } from './camera-capture';

type Step = 'welcome' | 'visitor' | 'host' | 'purpose' | 'photo' | 'review' | 'done';

const VisitorSchema = z.object({
  visitorName: z.string().min(1, 'Required').max(120),
  visitorPhone: z.string().min(3, 'Required').max(40),
  visitorEmail: z.string().email().or(z.literal('')).optional(),
  visitorCompany: z.string().max(120).optional(),
});
type VisitorForm = z.infer<typeof VisitorSchema>;

const PURPOSES: VisitPurpose[] = ['MEETING', 'INTERVIEW', 'DELIVERY', 'VENDOR', 'OTHER'];

interface DraftState {
  visitor: VisitorForm | null;
  host: EmployeeMini | null;
  purpose: VisitPurpose | null;
  photoBlob: Blob | null;
  photoConsent: boolean;
  photoUploadId: string | null;
}

const EMPTY_DRAFT: DraftState = {
  visitor: null,
  host: null,
  purpose: null,
  photoBlob: null,
  photoConsent: false,
  photoUploadId: null,
};

export function KioskPage() {
  const [step, setStep] = useState<Step>('welcome');
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{ hostName: string } | null>(null);

  function reset() {
    setDraft(EMPTY_DRAFT);
    setConfirmation(null);
    setStep('welcome');
  }

  // Auto-reset after the confirmation screen.
  useEffect(() => {
    if (step !== 'done') return;
    const t = window.setTimeout(reset, 10_000);
    return () => window.clearTimeout(t);
  }, [step]);

  async function submit() {
    if (!draft.visitor || !draft.host || !draft.purpose) return;
    setSubmitting(true);
    try {
      let photoUploadId: string | null = draft.photoUploadId;

      if (draft.photoConsent && draft.photoBlob && !photoUploadId) {
        const fd = new FormData();
        fd.append('file', draft.photoBlob, 'selfie.jpg');
        const up = await apiFetch<{ photoUploadId: string }>('/photos/upload', { method: 'POST', body: fd });
        photoUploadId = up.photoUploadId;
        setDraft((d) => ({ ...d, photoUploadId }));
      }

      const body = VisitCreateBody.parse({
        visitorName: draft.visitor.visitorName,
        visitorPhone: draft.visitor.visitorPhone,
        visitorEmail: draft.visitor.visitorEmail || null,
        visitorCompany: draft.visitor.visitorCompany || null,
        hostId: draft.host.id,
        purpose: draft.purpose,
        photoConsent: draft.photoConsent,
        photoUploadId,
      });

      const res = await apiFetch<{ hostName: string }>('/visits/kiosk', { method: 'POST', body });
      setConfirmation({ hostName: res.hostName });
      setStep('done');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not check you in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div data-testid="kiosk-root" className="min-h-screen bg-slate-50 grid place-items-center p-6">
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-sm border border-slate-200 p-8 space-y-6">
        <Header step={step} />

        {step === 'welcome' && <WelcomeStep onStart={() => setStep('visitor')} />}

        {step === 'visitor' && (
          <VisitorStep
            initial={draft.visitor}
            onBack={() => setStep('welcome')}
            onNext={(values) => {
              setDraft((d) => ({ ...d, visitor: values }));
              setStep('host');
            }}
          />
        )}

        {step === 'host' && (
          <HostStep
            value={draft.host}
            onBack={() => setStep('visitor')}
            onNext={(host) => {
              setDraft((d) => ({ ...d, host }));
              setStep('purpose');
            }}
          />
        )}

        {step === 'purpose' && (
          <PurposeStep
            value={draft.purpose}
            onBack={() => setStep('host')}
            onNext={(p) => {
              setDraft((d) => ({ ...d, purpose: p }));
              setStep('photo');
            }}
          />
        )}

        {step === 'photo' && (
          <PhotoStep
            consent={draft.photoConsent}
            blob={draft.photoBlob}
            onBack={() => setStep('purpose')}
            onConsentChange={(c) => setDraft((d) => ({ ...d, photoConsent: c, photoBlob: c ? d.photoBlob : null }))}
            onCapture={(blob) => setDraft((d) => ({ ...d, photoBlob: blob }))}
            onClear={() => setDraft((d) => ({ ...d, photoBlob: null }))}
            onNext={() => setStep('review')}
          />
        )}

        {step === 'review' && draft.visitor && draft.host && draft.purpose && (
          <ReviewStep
            draft={draft}
            submitting={submitting}
            onBack={() => setStep('photo')}
            onSubmit={submit}
          />
        )}

        {step === 'done' && confirmation && <ConfirmationStep hostName={confirmation.hostName} onAgain={reset} />}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────────
// Steps

function Header({ step }: { step: Step }) {
  const order: Step[] = ['welcome', 'visitor', 'host', 'purpose', 'photo', 'review', 'done'];
  const idx = order.indexOf(step);
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome</h1>
        {step !== 'welcome' && step !== 'done' && (
          <span className="text-xs text-slate-500">Step {idx} of {order.length - 2}</span>
        )}
      </div>
      <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full bg-brand transition-all"
          style={{ width: `${Math.max(0, Math.min(1, idx / (order.length - 1))) * 100}%` }}
        />
      </div>
    </div>
  );
}

function WelcomeStep({ onStart }: { onStart(): void }) {
  return (
    <div className="text-center py-6 space-y-4">
      <p className="text-slate-600">Tap below to check in for your visit.</p>
      <button
        type="button"
        onClick={onStart}
        data-testid="kiosk-start"
        className="rounded-lg bg-brand text-brand-fg px-6 py-3 text-base font-medium"
      >
        Start check-in
      </button>
    </div>
  );
}

function VisitorStep({
  initial,
  onNext,
  onBack,
}: {
  initial: VisitorForm | null;
  onNext(v: VisitorForm): void;
  onBack(): void;
}) {
  const form = useForm<VisitorForm>({
    resolver: zodResolver(VisitorSchema),
    defaultValues: initial ?? { visitorName: '', visitorPhone: '', visitorEmail: '', visitorCompany: '' },
  });

  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onNext)}>
      <Field label="Full name" error={form.formState.errors.visitorName?.message}>
        <input
          {...form.register('visitorName')}
          autoFocus
          className="w-full rounded-md border border-slate-300 px-3 py-3 text-base"
          data-testid="visitor-name"
        />
      </Field>
      <Field label="Phone" error={form.formState.errors.visitorPhone?.message}>
        <input
          {...form.register('visitorPhone')}
          inputMode="tel"
          className="w-full rounded-md border border-slate-300 px-3 py-3 text-base"
          data-testid="visitor-phone"
        />
      </Field>
      <Field label="Email (optional)" error={form.formState.errors.visitorEmail?.message}>
        <input
          {...form.register('visitorEmail')}
          inputMode="email"
          className="w-full rounded-md border border-slate-300 px-3 py-3 text-base"
        />
      </Field>
      <Field label="Company (optional)">
        <input
          {...form.register('visitorCompany')}
          className="w-full rounded-md border border-slate-300 px-3 py-3 text-base"
        />
      </Field>
      <Footer onBack={onBack} primaryLabel="Next" />
    </form>
  );
}

function HostStep({
  value,
  onNext,
  onBack,
}: {
  value: EmployeeMini | null;
  onNext(host: EmployeeMini): void;
  onBack(): void;
}) {
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<EmployeeMini | null>(value);
  const { data: employees = [], isLoading } = useEmployeeSearch(q);

  return (
    <div className="space-y-4">
      <Field label="Who are you here to see?">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Type a name or email"
          className="w-full rounded-md border border-slate-300 px-3 py-3 text-base"
          data-testid="host-search"
        />
      </Field>
      <ul role="listbox" className="max-h-64 overflow-auto rounded-md border border-slate-200 divide-y divide-slate-100">
        {isLoading && <li className="p-3 text-sm text-slate-500">Loading…</li>}
        {!isLoading && employees.length === 0 && <li className="p-3 text-sm text-slate-500">No matches.</li>}
        {employees.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => setSelected(e)}
              data-testid={`host-option-${e.id}`}
              className={cn(
                'w-full text-left p-3 hover:bg-slate-50',
                selected?.id === e.id && 'bg-slate-100',
              )}
            >
              <div className="text-sm font-medium text-slate-900">{e.fullName}</div>
              <div className="text-xs text-slate-500">{e.email}</div>
            </button>
          </li>
        ))}
      </ul>
      <Footer
        onBack={onBack}
        primaryLabel="Next"
        primaryDisabled={!selected}
        onPrimary={() => selected && onNext(selected)}
      />
    </div>
  );
}

function PurposeStep({
  value,
  onNext,
  onBack,
}: {
  value: VisitPurpose | null;
  onNext(p: VisitPurpose): void;
  onBack(): void;
}) {
  const [selected, setSelected] = useState<VisitPurpose | null>(value);
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Why are you visiting?</p>
      <div className="grid grid-cols-2 gap-2">
        {PURPOSES.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setSelected(p)}
            data-testid={`purpose-${p}`}
            className={cn(
              'rounded-lg border px-4 py-3 text-base text-left',
              selected === p ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white',
            )}
          >
            {prettyPurpose(p)}
          </button>
        ))}
      </div>
      <Footer
        onBack={onBack}
        primaryLabel="Next"
        primaryDisabled={!selected}
        onPrimary={() => selected && onNext(selected)}
      />
    </div>
  );
}

function PhotoStep({
  consent,
  blob,
  onConsentChange,
  onCapture,
  onClear,
  onNext,
  onBack,
}: {
  consent: boolean;
  blob: Blob | null;
  onConsentChange(c: boolean): void;
  onCapture(blob: Blob): void;
  onClear(): void;
  onNext(): void;
  onBack(): void;
}) {
  const [showCamera, setShowCamera] = useState(false);
  const previewUrl = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        A selfie helps reception identify you. Sharing your photo is optional — you can skip and continue.
      </p>
      <label className="flex items-start gap-3 rounded-md border border-slate-200 p-3">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => onConsentChange(e.target.checked)}
          data-testid="photo-consent"
          className="mt-1 h-4 w-4"
        />
        <span className="text-sm">
          I consent to the kiosk capturing a photo of me. Stored on the host’s server and used only for this visit log.
        </span>
      </label>

      {consent && !blob && !showCamera && (
        <button
          type="button"
          onClick={() => setShowCamera(true)}
          className="w-full rounded-md border border-slate-300 px-4 py-3 text-sm"
          data-testid="open-camera"
        >
          Open camera
        </button>
      )}

      {consent && showCamera && !blob && (
        <CameraCapture
          onCapture={(b) => {
            onCapture(b);
            setShowCamera(false);
          }}
          onCancel={() => setShowCamera(false)}
        />
      )}

      {blob && previewUrl && (
        <div className="space-y-3">
          <img src={previewUrl} alt="selfie preview" className="aspect-video w-full object-cover rounded-xl" />
          <button
            type="button"
            onClick={onClear}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm"
          >
            Retake
          </button>
        </div>
      )}

      <Footer onBack={onBack} primaryLabel="Next" onPrimary={onNext} />
    </div>
  );
}

function ReviewStep({
  draft,
  submitting,
  onSubmit,
  onBack,
}: {
  draft: DraftState;
  submitting: boolean;
  onSubmit(): void;
  onBack(): void;
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Please confirm your details.</p>
      <dl className="rounded-md border border-slate-200 divide-y divide-slate-100 text-sm">
        <Row k="Name" v={draft.visitor!.visitorName} />
        <Row k="Phone" v={draft.visitor!.visitorPhone} />
        {draft.visitor!.visitorCompany && <Row k="Company" v={draft.visitor!.visitorCompany} />}
        <Row k="Host" v={draft.host!.fullName} />
        <Row k="Purpose" v={prettyPurpose(draft.purpose!)} />
        <Row k="Photo" v={draft.photoBlob ? 'Captured' : draft.photoConsent ? 'Consented (no capture)' : 'Skipped'} />
      </dl>
      <Footer
        onBack={onBack}
        primaryLabel={submitting ? 'Submitting…' : 'Check in'}
        onPrimary={onSubmit}
        primaryDisabled={submitting}
        primaryTestId="kiosk-submit"
      />
    </div>
  );
}

function ConfirmationStep({ hostName, onAgain }: { hostName: string; onAgain(): void }) {
  return (
    <div className="text-center space-y-4 py-8" data-testid="kiosk-confirmation">
      <div className="mx-auto h-16 w-16 grid place-items-center rounded-full bg-emerald-100 text-emerald-700 text-3xl">✓</div>
      <h2 className="text-xl font-semibold">You’re checked in</h2>
      <p className="text-slate-600">{hostName} has been notified.</p>
      <p className="text-xs text-slate-400">This screen will reset in 10 seconds.</p>
      <button type="button" onClick={onAgain} className="text-sm text-slate-500 hover:underline">
        Reset now
      </button>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────────
// Helpers

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm text-slate-700">{label}</span>
      <div className="mt-1">{children}</div>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </label>
  );
}

function Footer({
  onBack,
  primaryLabel,
  onPrimary,
  primaryDisabled,
  primaryTestId,
}: {
  onBack(): void;
  primaryLabel: string;
  onPrimary?: () => void;
  primaryDisabled?: boolean;
  primaryTestId?: string;
}) {
  return (
    <div className="flex items-center justify-between pt-2">
      <button type="button" onClick={onBack} className="text-sm text-slate-500 hover:underline">
        Back
      </button>
      {onPrimary ? (
        <button
          type="button"
          onClick={onPrimary}
          disabled={primaryDisabled}
          data-testid={primaryTestId}
          className="rounded-md bg-brand text-brand-fg px-5 py-2.5 text-base font-medium disabled:opacity-50"
        >
          {primaryLabel}
        </button>
      ) : (
        <button
          type="submit"
          disabled={primaryDisabled}
          data-testid={primaryTestId}
          className="rounded-md bg-brand text-brand-fg px-5 py-2.5 text-base font-medium disabled:opacity-50"
        >
          {primaryLabel}
        </button>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between p-3">
      <dt className="text-slate-500">{k}</dt>
      <dd className="text-slate-900 font-medium">{v}</dd>
    </div>
  );
}

function prettyPurpose(p: VisitPurpose): string {
  switch (p) {
    case 'MEETING': return 'Meeting';
    case 'INTERVIEW': return 'Interview';
    case 'DELIVERY': return 'Delivery';
    case 'VENDOR': return 'Vendor';
    case 'OTHER': return 'Other';
  }
}
