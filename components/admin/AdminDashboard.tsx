'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { BUSINESS_INFO } from '@/data/wellclean-config';
import ThemeToggle from '@/components/ThemeToggle';

const AdminAuthenticatedWorkspace = dynamic(
  () => import('@/components/admin/AdminAuthenticatedWorkspace'),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#06090c] dark:text-slate-100 flex items-center justify-center px-4">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Cargando panel administrativo...
        </p>
      </div>
    ),
  }
);

interface AuthState {
  loading: boolean;
  configuredViaEnv: boolean;
  authenticated: boolean;
}

export default function AdminDashboard() {
  const [auth, setAuth] = useState<AuthState>({
    loading: true,
    configuredViaEnv: false,
    authenticated: false,
  });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/admin/auth', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          configuredViaEnv?: boolean;
          authenticated?: boolean;
        };
        if (!active) return;
        setAuth({
          loading: false,
          configuredViaEnv: Boolean(data.configuredViaEnv),
          authenticated: Boolean(data.authenticated),
        });
      } catch {
        if (!active) return;
        setAuth((prev) => ({ ...prev, loading: false }));
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!auth.configuredViaEnv) {
      setAuthError(
        'El acceso administrativo requiere configurar ADMIN_PASSCODE y ADMIN_SESSION_SECRET en el servidor.'
      );
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          passcode: passcodeInput.trim(),
        }),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        error?: string;
        configuredViaEnv?: boolean;
      };

      if (!res.ok || !data.authenticated) {
        setAuthError(data.error ?? 'No se pudo iniciar sesión.');
        return;
      }

      setAuth({
        loading: false,
        configuredViaEnv: Boolean(data.configuredViaEnv),
        authenticated: true,
      });
      setPasscodeInput('');
    } catch {
      setAuthError('Error de conexión al verificar la clave.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = useCallback(async () => {
    try {
      await fetch('/api/admin/auth', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
    } catch {
      // Limpia el estado local incluso si falla la petición
    }
    setAuth((prev) => ({ ...prev, authenticated: false }));
    setPasscodeInput('');
  }, []);

  const handleSessionExpired = useCallback((message: string) => {
    setAuth((prev) => ({ ...prev, authenticated: false }));
    setAuthError(message);
  }, []);

  if (!auth.authenticated) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#06090c] dark:text-slate-100 flex flex-col transition-colors duration-150">
        <header className="border-b border-slate-200 bg-white/95 dark:border-slate-800/80 dark:bg-[#06090c]">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6">
            <Link
              href="/"
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              {BUSINESS_INFO.brandName}
            </Link>
            <div className="flex items-center gap-3 shrink-0">
              <ThemeToggle />
              <Link
                href="/"
                className="text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap shrink-0"
              >
                Volver al sitio público
              </Link>
            </div>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-sm dark:shadow-none dark:border-slate-800 dark:bg-[#0e151b] p-6 sm:p-8">
            <div className="flex items-center gap-2.5 text-[#0D77A8] dark:text-[#08AFEB]">
              <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium">
                Panel de Horarios y Citas
              </span>
            </div>

            <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              Acceso administrativo
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Ingresa la clave de administración para gestionar la disponibilidad semanal y las citas.
            </p>

            {auth.loading ? (
              <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
                Verificando acceso...
              </p>
            ) : !auth.configuredViaEnv ? (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-200"
              >
                El panel administrativo requiere definir{' '}
                <code className="font-mono font-semibold">ADMIN_PASSCODE</code> y{' '}
                <code className="font-mono font-semibold">ADMIN_SESSION_SECRET</code>{' '}
                en la configuración del servidor para habilitar el acceso.
              </div>
            ) : (
              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-200"
                  >
                    {authError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="admin-passcode"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Clave de acceso
                  </label>
                  <input
                    id="admin-passcode"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#159DD7] focus:outline-none focus:ring-2 focus:ring-[#159DD7]/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#08AFEB] dark:focus:ring-[#08AFEB]/25"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="min-h-[48px] w-full rounded-xl bg-[#159DD7] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] disabled:opacity-60"
                >
                  {authSubmitting ? 'Verificando...' : 'Entrar al panel'}
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <AdminAuthenticatedWorkspace
      onSessionExpired={handleSessionExpired}
      onLogout={handleLogout}
    />
  );
}
