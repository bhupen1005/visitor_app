import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../lib/api';

const Schema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
type Form = z.infer<typeof Schema>;

export function AcceptInvitePage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const form = useForm<Form>({ resolver: zodResolver(Schema), defaultValues: { password: '', confirm: '' } });

  async function onSubmit(values: Form) {
    setErr(null);
    try {
      await apiFetch('/auth/accept-invite', { method: 'POST', body: { token, password: values.password } });
      setDone(true);
      setTimeout(() => navigate('/login', { replace: true }), 1500);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'Could not accept invite');
    }
  }

  if (done) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-50 p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-sm text-center">
          <h1 className="text-lg font-semibold">Account activated</h1>
          <p className="text-sm text-slate-600 mt-1">Redirecting to sign in…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid place-items-center bg-slate-50 p-6">
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="w-full max-w-sm bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm"
      >
        <h1 className="text-xl font-semibold">Set your password</h1>
        <label className="block">
          <span className="text-sm text-slate-700">Password</span>
          <input
            type="password"
            autoComplete="new-password"
            {...form.register('password')}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          {form.formState.errors.password && (
            <span className="text-xs text-red-600">{form.formState.errors.password.message}</span>
          )}
        </label>
        <label className="block">
          <span className="text-sm text-slate-700">Confirm password</span>
          <input
            type="password"
            autoComplete="new-password"
            {...form.register('confirm')}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          {form.formState.errors.confirm && (
            <span className="text-xs text-red-600">{form.formState.errors.confirm.message}</span>
          )}
        </label>
        {err && <div className="text-sm text-red-600">{err}</div>}
        <button
          type="submit"
          disabled={form.formState.isSubmitting}
          className="w-full rounded-md bg-brand text-brand-fg py-2 text-sm font-medium disabled:opacity-50"
        >
          {form.formState.isSubmitting ? 'Saving…' : 'Activate account'}
        </button>
        <div className="text-xs text-slate-500 text-center">
          Already have a password? <Link to="/login" className="hover:underline">Sign in</Link>
        </div>
      </form>
    </div>
  );
}
