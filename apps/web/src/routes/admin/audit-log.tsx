import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';

interface Entry {
  id: string;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  metadata: unknown;
  createdAt: string;
}

export function AuditLogPage() {
  const list = useQuery({
    queryKey: ['audit'],
    queryFn: () => apiFetch<{ entries: Entry[]; nextCursor: string | null }>(`/audit`),
  });

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Audit log</h1>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <Th>When</Th>
              <Th>Actor</Th>
              <Th>Action</Th>
              <Th>Entity</Th>
              <Th>Entity ID</Th>
              <Th>Metadata</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.isLoading && (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">Loading…</td></tr>
            )}
            {list.data?.entries.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">No entries.</td></tr>
            )}
            {list.data?.entries.map((e) => (
              <tr key={e.id}>
                <Td>{new Date(e.createdAt).toLocaleString()}</Td>
                <Td className="font-mono text-xs">{e.actorId ?? '—'}</Td>
                <Td className="font-mono text-xs">{e.action}</Td>
                <Td>{e.entity}</Td>
                <Td className="font-mono text-xs">{e.entityId ?? '—'}</Td>
                <Td className="font-mono text-xs">
                  {e.metadata ? JSON.stringify(e.metadata) : '—'}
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
function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-3 py-2 align-top ${className ?? ''}`}>{children}</td>;
}
