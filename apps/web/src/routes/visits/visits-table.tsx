import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { VisitView } from '@visitorapp/shared';
import { apiFetch, ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';

interface Props {
  /** Optional title rendered above the table. */
  title?: string;
  /** Default status filter. */
  defaultStatus?: 'CHECKED_IN' | 'CHECKED_OUT' | 'all';
}

export function VisitsTable({ title, defaultStatus = 'CHECKED_IN' }: Props) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'CHECKED_IN' | 'CHECKED_OUT' | 'all'>(defaultStatus);
  const [q, setQ] = useState('');

  const list = useQuery({
    queryKey: ['visits', { status, q }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (status !== 'all') params.set('status', status);
      if (q) params.set('q', q);
      const res = await apiFetch<{ visits: VisitView[]; nextCursor: string | null }>(
        `/visits${params.toString() ? `?${params}` : ''}`,
      );
      return res;
    },
  });

  const checkout = useMutation({
    mutationFn: (id: string) => apiFetch(`/visits/${id}/checkout`, { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['visits'] });
      toast.success('Visitor checked out');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not check out'),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        {title && <h1 className="text-lg font-semibold">{title}</h1>}
        <div className="flex items-end gap-2">
          <label className="text-sm">
            <span className="block text-slate-600">Search</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, phone or company"
              className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm w-64"
            />
          </label>
          <label className="text-sm">
            <span className="block text-slate-600">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="CHECKED_IN">Currently in</option>
              <option value="CHECKED_OUT">Checked out</option>
              <option value="all">All</option>
            </select>
          </label>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <Th>Visitor</Th>
              <Th>Host</Th>
              <Th>Purpose</Th>
              <Th>Checked in</Th>
              <Th>Status</Th>
              <Th> </Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.isLoading && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-500">Loading…</td>
              </tr>
            )}
            {list.data?.visits.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-500">No visits.</td>
              </tr>
            )}
            {list.data?.visits.map((v) => (
              <tr key={v.id}>
                <Td>
                  <div className="font-medium text-slate-900">{v.visitorName}</div>
                  {v.visitorCompany && <div className="text-xs text-slate-500">{v.visitorCompany}</div>}
                </Td>
                <Td>{v.hostName}</Td>
                <Td>{titleCase(v.purpose)}</Td>
                <Td>{new Date(v.checkedInAt).toLocaleString()}</Td>
                <Td>
                  <span className={cn(
                    'rounded-full px-2 py-0.5 text-xs',
                    v.status === 'CHECKED_IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700',
                  )}>
                    {v.status === 'CHECKED_IN' ? 'In' : 'Out'}
                  </span>
                </Td>
                <Td>
                  {v.status === 'CHECKED_IN' && (
                    <button
                      type="button"
                      onClick={() => checkout.mutate(v.id)}
                      disabled={checkout.isPending}
                      className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50"
                      data-testid={`checkout-${v.id}`}
                    >
                      Check out
                    </button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="text-left px-3 py-2 font-medium text-xs uppercase tracking-wide">{children}</th>;
}
function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-3 py-2 align-top">{children}</td>;
}

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}
