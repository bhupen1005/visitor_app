import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth-context';
import { ApiError } from '../lib/api';

const Schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Required'),
});
type Form = z.infer<typeof Schema>;

const NEXT_BY_ROLE = {
  ADMIN: '/admin/visits',
  RECEPTION: '/staff/checkin',
  EMPLOYEE: '/employee',
} as const;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const [error, setError] = useState<string | null>(null);

  const form = useForm<Form>({ resolver: zodResolver(Schema), defaultValues: { email: '', password: '' } });

  async function onSubmit(values: Form) {
    setError(null);
    try {
      const user = await login(values.email, values.password);
      const next = location.state?.from || NEXT_BY_ROLE[user.role];
      navigate(next, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setError('Invalid email or password');
      else setError(err instanceof Error ? err.message : 'Login failed');
    }
  }

  return (
    <div className="min-h-screen grid place-items-center p-6 bg-slate-50">
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="w-full max-w-sm bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm"
      >
        <div>
          <h1 className="text-xl font-semibold">Sign in</h1>
          <p className="text-sm text-slate-500 mt-1">Visitor App staff portal</p>
        </div>

        <label className="block">
          <span className="text-sm text-slate-700">Email</span>
          <input
            type="email"
            autoComplete="email"
            {...form.register('email')}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          {form.formState.errors.email && (
            <span className="text-xs text-red-600">{form.formState.errors.email.message}</span>
          )}
        </label>

        <label className="block">
          <span className="text-sm text-slate-700">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            {...form.register('password')}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          {form.formState.errors.password && (
            <span className="text-xs text-red-600">{form.formState.errors.password.message}</span>
          )}
        </label>

        {error && <div className="text-sm text-red-600">{error}</div>}

        <button
          type="submit"
          disabled={form.formState.isSubmitting}
          className="w-full rounded-md bg-brand text-brand-fg py-2 text-sm font-medium disabled:opacity-50"
        >
          {form.formState.isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>

        <div className="text-xs text-slate-500 flex justify-between">
          <Link to="/forgot-password" className="hover:underline">
            Forgot password?
          </Link>
          <span>Visitor? <Link to="/kiosk" className="hover:underline">Open kiosk</Link></span>
        </div>
      </form>
    </div>
  );
}
