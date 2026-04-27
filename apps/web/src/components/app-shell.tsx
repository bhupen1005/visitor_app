import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../lib/auth-context';
import { cn } from '../lib/cn';
import { loadBranding } from '../lib/branding';

function navByRole(t: (k: string) => string) {
  return {
    ADMIN: [
      { to: '/staff/checkin', label: t('nav.checkIn') },
      { to: '/admin/visits', label: t('nav.visits') },
      { to: '/admin/users', label: t('nav.users') },
      { to: '/admin/audit', label: t('nav.audit') },
    ],
    RECEPTION: [
      { to: '/staff/checkin', label: t('nav.checkIn') },
      { to: '/staff/visits', label: t('nav.visits') },
    ],
    EMPLOYEE: [{ to: '/employee', label: t('nav.myVisitors') }],
  } as const;
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const branding = loadBranding();

  const links = user ? navByRole(t)[user.role] : [];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            {branding.logoUrl && (
              <img src={branding.logoUrl} alt="" className="h-6 w-auto" />
            )}
            <span>{t('app.name')}</span>
          </Link>
          <nav className="flex items-center gap-1">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn(
                    'px-3 py-1.5 rounded-md text-sm',
                    isActive ? 'bg-brand text-brand-fg' : 'text-slate-700 hover:bg-slate-100',
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login', { replace: true });
              }}
              className="ml-4 rounded-md text-sm text-slate-600 hover:text-slate-900"
            >
              {t('auth.signOut')}
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 p-6">
        <Outlet />
      </main>
    </div>
  );
}
