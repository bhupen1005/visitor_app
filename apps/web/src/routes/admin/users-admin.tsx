import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiFetch, ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: 'RECEPTION' | 'EMPLOYEE' | 'ADMIN';
  isActive: boolean;
  createdAt: string;
}

const InviteSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(1).max(120),
  role: z.enum(['RECEPTION', 'EMPLOYEE', 'ADMIN']),
  phone: z.string().max(40).optional(),
});
type InviteForm = z.infer<typeof InviteSchema>;

export function UsersAdminPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'RECEPTION' | 'EMPLOYEE' | 'ADMIN'>('all');

  const list = useQuery({
    queryKey: ['users', filter],
    queryFn: async () => {
      const params = filter === 'all' ? '' : `?role=${filter}`;
      const res = await apiFetch<{ users: UserRow[] }>(`/users${params}`);
      return res.users;
    },
  });

  const form = useForm<InviteForm>({
    resolver: zodResolver(InviteSchema),
    defaultValues: { email: '', fullName: '', role: 'EMPLOYEE', phone: '' },
  });

  const invite = useMutation({
    mutationFn: (values: InviteForm) =>
      apiFetch<{ user: UserRow }>('/users/invite', { method: 'POST', body: values }),
    onSuccess: (data) => {
      toast.success(`Invited ${data.user.email}`);
      form.reset();
      void qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Invite failed'),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => apiFetch(`/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('User deactivated');
      void qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  const resend = useMutation({
    mutationFn: (id: string) => apiFetch(`/users/${id}/resend-invite`, { method: 'POST' }),
    onSuccess: () => toast.success('Invite resent'),
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Failed'),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold">Users</h1>

      <form
        onSubmit={form.handleSubmit((values) => invite.mutate(values))}
        className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
      >
        <Field label="Email" error={form.formState.errors.email?.message}>
          <input type="email" {...form.register('email')} className="input" />
        </Field>
        <Field label="Full name" error={form.formState.errors.fullName?.message}>
          <input {...form.register('fullName')} className="input" />
        </Field>
        <Field label="Role">
          <select {...form.register('role')} className="input">
            <option value="EMPLOYEE">Employee</option>
            <option value="RECEPTION">Reception</option>
            <option value="ADMIN">Admin</option>
          </select>
        </Field>
        <Field label="Phone (optional)">
          <input {...form.register('phone')} className="input" />
        </Field>
        <button
          type="submit"
          disabled={invite.isPending}
          className="rounded-md bg-brand text-brand-fg px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {invite.isPending ? 'Sending…' : 'Invite'}
        </button>
      </form>

      <div className="flex items-center gap-2">
        <span className="text-sm text-slate-500">Filter:</span>
        {(['all', 'RECEPTION', 'EMPLOYEE', 'ADMIN'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setFilter(r)}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-xs',
              filter === r ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-300',
            )}
          >
            {r === 'all' ? 'All' : r.charAt(0) + r.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <Th>Name</Th>
              <Th>Email</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th> </Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.isLoading && (
              <tr><td colSpan={5} className="p-6 text-center text-slate-500">Loading…</td></tr>
            )}
            {list.data?.length === 0 && (
              <tr><td colSpan={5} className="p-6 text-center text-slate-500">No users.</td></tr>
            )}
            {list.data?.map((u) => (
              <tr key={u.id}>
                <Td><div className="font-medium">{u.fullName}</div></Td>
                <Td>{u.email}</Td>
                <Td>{u.role}</Td>
                <Td>
                  <span className={cn(
                    'rounded-full px-2 py-0.5 text-xs',
                    u.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600',
                  )}>
                    {u.isActive ? 'Active' : 'Inactive'}
                  </span>
                </Td>
                <Td>
                  {!u.isActive && (
                    <button
                      type="button"
                      onClick={() => resend.mutate(u.id)}
                      className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 mr-2"
                    >
                      Resend invite
                    </button>
                  )}
                  {u.isActive && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Deactivate ${u.email}?`)) deactivate.mutate(u.id);
                      }}
                      className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                    >
                      Deactivate
                    </button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <style>{`.input { width: 100%; border-radius: 0.375rem; border: 1px solid rgb(203 213 225); padding: 0.5rem 0.75rem; font-size: 0.875rem; }`}</style>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-slate-700">{label}</span>
      <div className="mt-1">{children}</div>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </label>
  );
}
function Th({ children }: { children: React.ReactNode }) {
  return <th className="text-left px-3 py-2 font-medium text-xs uppercase tracking-wide">{children}</th>;
}
function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-3 py-2 align-top">{children}</td>;
}
