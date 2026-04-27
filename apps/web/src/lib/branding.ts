// Branding pulled from build-time env vars. Set these in your build environment:
//   VITE_BRAND_LOGO_URL=/logo.svg
//   VITE_BRAND_PRIMARY=#0f172a
//   VITE_BRAND_ON_PRIMARY=#ffffff
// They're applied as CSS variables which Tailwind's `bg-brand` / `text-brand-fg`
// classes consume via tailwind.config.js.

export interface Branding {
  logoUrl: string | null;
  primary: string;
  onPrimary: string;
}

export function loadBranding(): Branding {
  return {
    logoUrl: (import.meta.env.VITE_BRAND_LOGO_URL as string | undefined) ?? null,
    primary: (import.meta.env.VITE_BRAND_PRIMARY as string | undefined) ?? '#0f172a',
    onPrimary: (import.meta.env.VITE_BRAND_ON_PRIMARY as string | undefined) ?? '#ffffff',
  };
}

export function applyBranding(b: Branding) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--brand-primary', b.primary);
  document.documentElement.style.setProperty('--brand-on-primary', b.onPrimary);
}
