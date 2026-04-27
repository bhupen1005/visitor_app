import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { EmployeeMini } from '@visitorapp/shared';

export function useEmployeeSearch(q: string) {
  return useQuery({
    queryKey: ['employees-search', q],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      const res = await apiFetch<{ employees: EmployeeMini[] }>(
        `/employees/search${params.toString() ? `?${params}` : ''}`,
      );
      return res.employees;
    },
    staleTime: 5_000,
  });
}
