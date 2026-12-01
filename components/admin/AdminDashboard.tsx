'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { BUSINESS_INFO } from '@/data/wellclean-config';
import {
  AVAILABILITY_UPDATED_EVENT,
  AvailabilityConflictError,
  localAvailabilityService,
} from '@/lib/availability-service';
import {
  buildClientWhatsAppUrl,
  formatIsoDateShort,
  generateAdminSlotsForDay,
  generateWeekDays,
} from '@/lib/quote-logic';
import type {
  AppointmentRecord,
  AppointmentStatus,
} from '@/types/wellclean';
import ManualAppointmentModal from '@/components/admin/ManualAppointmentModal';
import ThemeToggle from '@/components/ThemeToggle';

type AdminTab = 'disponibilidad' | 'citas';
type AppointmentFilter = 'hoy' | 'proximas' | 'todas';

interface AuthState {
  loading: boolean;
  configuredViaEnv: boolean;
  hasClaimedPasscode: boolean;
  authenticated: boolean;
}

const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
};

const SOURCE_LABELS: Record<AppointmentRecord['source'], string> = {
  web: 'Cotizador Web',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  otro: 'Otro canal',
};

function getTodayIso(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function AdminDashboard() {
  const [auth, setAuth] = useState<AuthState>({
    loading: true,
    configuredViaEnv: false,
    hasClaimedPasscode: false,
    authenticated: false,
  });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('disponibilidad');
  const [weekOffset, setWeekOffset] = useState<number>(0); // 0 = actual, 1..4 = próximas 4
  const [appointmentFilter, setAppointmentFilter] =
    useState<AppointmentFilter>('proximas');
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  const [manualBlockedSlots, setManualBlockedSlots] = useState<string[]>([]);
  const [combinedBlockedSlots, setCombinedBlockedSlots] = useState<string[]>(
    []
  );
  const [blockedDays, setBlockedDays] = useState<string[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [storageMode, setStorageMode] = useState<'supabase' | 'local'>('local');
  const [adminActionError, setAdminActionError] = useState<string | null>(null);

  const loadAvailabilityData = useCallback(async () => {
    if (!auth.authenticated) return;
    try {
      const snapshot = await localAvailabilityService.getSnapshot(true);
      setManualBlockedSlots(
        snapshot.manualBlockedSlots ??
          localAvailabilityService.getManualBlockedSlotsSync()
      );
      setCombinedBlockedSlots(snapshot.blockedSlots);
      setBlockedDays(snapshot.blockedDays);
      setAppointments(
        [...snapshot.appointments].sort((a, b) => {
          const dateCmp = a.dateIso.localeCompare(b.dateIso);
          if (dateCmp !== 0) return dateCmp;
          return (a.timeSlotId ?? '').localeCompare(b.timeSlotId ?? '');
        })
      );
      setStorageMode(snapshot.storageMode ?? 'local');
      setAdminActionError(null);
    } catch (err) {
      if (err instanceof AvailabilityConflictError && err.statusCode === 401) {
        setAuth((prev) => ({ ...prev, authenticated: false }));
        setAuthError('Tu sesión expiró. Ingresa nuevamente.');
        return;
      }
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo sincronizar la agenda.'
      );
    }
  }, [auth.authenticated]);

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
          hasClaimedPasscode?: boolean;
          authenticated?: boolean;
        };
        if (!active) return;
        setAuth({
          loading: false,
          configuredViaEnv: Boolean(data.configuredViaEnv),
          hasClaimedPasscode: Boolean(data.hasClaimedPasscode),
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

  useEffect(() => {
    if (!auth.authenticated) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAvailabilityData();
    });

    const handleSync = () => {
      void loadAvailabilityData();
    };
    window.addEventListener(AVAILABILITY_UPDATED_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    window.addEventListener('focus', handleSync);
    return () => {
      active = false;
      window.removeEventListener(AVAILABILITY_UPDATED_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('focus', handleSync);
    };
  }, [auth.authenticated, loadAvailabilityData]);

  const handleLoginOrClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const isClaimMode = !auth.configuredViaEnv && !auth.hasClaimedPasscode;
    if (isClaimMode) {
      if (passcodeInput.trim().length < 6) {
        setAuthError('La clave inicial debe tener al menos 6 caracteres.');
        return;
      }
      if (passcodeInput.trim() !== confirmPasscodeInput.trim()) {
        setAuthError('Las claves no coinciden.');
        return;
      }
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
          action: isClaimMode ? 'claim' : 'login',
          passcode: passcodeInput.trim(),
        }),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        error?: string;
        configuredViaEnv?: boolean;
        hasClaimedPasscode?: boolean;
      };

      if (!res.ok || !data.authenticated) {
        setAuthError(data.error ?? 'No se pudo iniciar sesión.');
        return;
      }

      setAuth({
        loading: false,
        configuredViaEnv: Boolean(data.configuredViaEnv),
        hasClaimedPasscode: Boolean(data.hasClaimedPasscode),
        authenticated: true,
      });
      setPasscodeInput('');
      setConfirmPasscodeInput('');
    } catch {
      setAuthError('Error de conexión al verificar la clave.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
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
  };

  const weekData = useMemo(
    () => generateWeekDays(new Date(), weekOffset, blockedDays),
    [weekOffset, blockedDays]
  );

  const todayIso = useMemo(() => getTodayIso(), []);

  const filteredAppointments = useMemo(() => {
    if (appointmentFilter === 'hoy') {
      return appointments.filter((a) => a.dateIso === todayIso);
    }
    if (appointmentFilter === 'proximas') {
      return appointments.filter(
        (a) => a.dateIso >= todayIso && a.status !== 'cancelada'
      );
    }
    return appointments;
  }, [appointments, appointmentFilter, todayIso]);

  const metrics = useMemo(() => {
    const activeCount = appointments.filter(
      (a) => a.status !== 'cancelada'
    ).length;
    const todayCount = appointments.filter(
      (a) => a.dateIso === todayIso && a.status !== 'cancelada'
    ).length;
    const pendingCount = appointments.filter(
      (a) => a.status === 'pendiente'
    ).length;
    const confirmedCount = appointments.filter(
      (a) => a.status === 'confirmada'
    ).length;
    return {
      activeCount,
      todayCount,
      pendingCount,
      confirmedCount,
      blockedCount: combinedBlockedSlots.length,
    };
  }, [appointments, combinedBlockedSlots.length, todayIso]);

  const handleToggleDayBlock = async (dateIso: string, nextBlocked: boolean) => {
    if (!auth.authenticated) return;
    setAdminActionError(null);
    try {
      await localAvailabilityService.toggleDayBlock(
        dateIso,
        nextBlocked,
        true
      );
      await loadAvailabilityData();
    } catch (err) {
      setAdminActionError(
        err instanceof Error ? err.message : 'No se pudo actualizar el día.'
      );
    }
  };

  const handleToggleSlotBlock = async (slotId: string, nextBlocked: boolean) => {
    if (!auth.authenticated) return;
    setAdminActionError(null);
    try {
      await localAvailabilityService.toggleSlotBlock(
        slotId,
        nextBlocked,
        true
      );
      await loadAvailabilityData();
    } catch (err) {
      setAdminActionError(
        err instanceof Error ? err.message : 'No se pudo actualizar el horario.'
      );
    }
  };

  const handleUpdateStatus = async (
    appointmentId: string,
    status: AppointmentStatus
  ) => {
    if (!auth.authenticated) return;
    setAdminActionError(null);
    try {
      await localAvailabilityService.updateAppointmentStatus(
        appointmentId,
        status,
        true
      );
      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? { ...a, status } : a))
      );
      await loadAvailabilityData();
    } catch (err) {
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el estado de la cita.'
      );
    }
  };

  const handleCreateManualAppointment = async (
    input: Omit<AppointmentRecord, 'id' | 'createdAt'>
  ) => {
    if (!auth.authenticated) return;
    setAdminActionError(null);
    await localAvailabilityService.createAppointment(input, true);
    await loadAvailabilityData();
    setActiveTab('citas');
  };

  // Pantalla de acceso protegido
  if (!auth.authenticated) {
    const isClaimMode = !auth.loading && !auth.configuredViaEnv && !auth.hasClaimedPasscode;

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
            <div className="flex items-center gap-2.5 text-cyan-700 dark:text-cyan-400">
              <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium">
                {isClaimMode
                  ? 'Configuración inicial de acceso'
                  : 'Panel de Horarios y Citas'}
              </span>
            </div>

            <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              {isClaimMode
                ? 'Crea tu clave de administrador'
                : 'Acceso administrativo'}
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {isClaimMode
                ? 'Aún no se ha definido ADMIN_PASSCODE en el entorno. Crea una clave inicial para proteger /admin mientras conectas Supabase Auth.'
                : 'Ingresa la clave de administración para gestionar la disponibilidad semanal y las citas.'}
            </p>

            {auth.loading ? (
              <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">Verificando acceso...</p>
            ) : (
              <form onSubmit={handleLoginOrClaim} className="mt-6 space-y-4">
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
                    {isClaimMode ? 'Nueva clave (mín. 6 caracteres)' : 'Clave de acceso'}
                  </label>
                  <input
                    id="admin-passcode"
                    type="password"
                    required
                    autoComplete={isClaimMode ? 'new-password' : 'current-password'}
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                  />
                </div>

                {isClaimMode && (
                  <div>
                    <label
                      htmlFor="admin-passcode-confirm"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Confirmar clave
                    </label>
                    <input
                      id="admin-passcode-confirm"
                      type="password"
                      required
                      autoComplete="new-password"
                      value={confirmPasscodeInput}
                      onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                      placeholder="••••••••"
                      className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="min-h-[48px] w-full rounded-xl bg-cyan-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-cyan-800 dark:bg-teal-500 dark:text-[#061312] dark:hover:bg-teal-400 disabled:opacity-60"
                >
                  {authSubmitting
                    ? 'Verificando...'
                    : isClaimMode
                    ? 'Guardar clave y entrar'
                    : 'Entrar al panel'}
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#06090c] dark:text-slate-100 transition-colors duration-150">
      {/* Top Bar de administración (contrato 3 zonas) */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 dark:border-slate-800/80 dark:bg-[#06090c]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 sm:gap-6 px-4 sm:px-6 lg:px-8">
          <Link
            href="/admin"
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            {BUSINESS_INFO.brandName}
          </Link>

          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setActiveTab('disponibilidad')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'disponibilidad'
                  ? 'text-cyan-700 font-semibold dark:text-cyan-300'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              Disponibilidad
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('citas')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'citas'
                  ? 'text-cyan-700 font-semibold dark:text-cyan-300'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              Citas ({metrics.activeCount})
            </button>
            <Link
              href="/"
              className="whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-slate-100"
            >
              Sitio público
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        {/* Encabezado y botón principal Registrar cita manual */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-cyan-700 dark:text-cyan-400">
              Panel de Control ·{' '}
              {storageMode === 'supabase'
                ? 'Conectado a Supabase'
                : 'Modo local (respaldo sin variables Supabase)'}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Horarios y Agenda de Citas
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-800 dark:bg-teal-500 dark:text-[#061312] dark:hover:bg-teal-400 active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Registrar cita manual</span>
          </button>
        </div>

        {adminActionError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {adminActionError}
          </div>
        )}

        {/* Métricas operativas */}
        <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 lg:grid-cols-4">
          <div className="bg-white dark:bg-[#0e151b] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Citas activas hoy</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.todayCount}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0e151b] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Pendientes por confirmar</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-300">
              {metrics.pendingCount}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0e151b] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Citas confirmadas</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-cyan-700 dark:text-cyan-300">
              {metrics.confirmedCount}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0e151b] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Horarios bloqueados</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.blockedCount}
            </p>
          </div>
        </div>

        {/* Pestañas principales mobile-first */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Secciones del panel administrativo"
            className="grid w-full sm:w-auto grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'disponibilidad'}
              onClick={() => setActiveTab('disponibilidad')}
              className={`min-h-[44px] rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'disponibilidad'
                  ? 'bg-cyan-700 text-white dark:bg-teal-500 dark:text-[#061312]'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
              }`}
            >
              Disponibilidad semanal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'citas'}
              onClick={() => setActiveTab('citas')}
              className={`min-h-[44px] rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'citas'
                  ? 'bg-cyan-700 text-white dark:bg-teal-500 dark:text-[#061312]'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
              }`}
            >
              Citas ({metrics.activeCount})
            </button>
          </div>

          <Link
            href="/"
            className="sm:hidden inline-flex min-h-[40px] items-center text-xs font-medium text-slate-600 dark:text-slate-400 underline underline-offset-4 hover:text-slate-950 dark:hover:text-slate-100"
          >
            Ir al cotizador público
          </Link>
        </div>

        {/* SECCIÓN 1: GESTOR SEMANAL DE DISPONIBILIDAD */}
        {activeTab === 'disponibilidad' && (
          <section className="mt-6 space-y-5">
            {/* Navegador de semanas (actual y próximas 4) */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <CalendarDays
                  className="h-5 w-5 text-cyan-700 dark:text-cyan-400 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {weekOffset === 0
                      ? 'Semana actual'
                      : `Semana +${weekOffset}`}
                    {' · '}
                    <span className="font-mono text-cyan-700 dark:text-cyan-300">
                      {weekData.weekRangeLabel}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Lunes a sábado (domingos cerrados por regla operativa)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={weekOffset === 0}
                  onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 disabled:opacity-35 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80"
                  aria-label="Semana anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {[0, 1, 2, 3, 4].map((offset) => (
                    <button
                      key={offset}
                      type="button"
                      onClick={() => setWeekOffset(offset)}
                      className={`min-h-[40px] rounded-lg px-3 font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                        weekOffset === offset
                          ? 'bg-cyan-700 text-white dark:bg-teal-500 dark:text-[#061312]'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-950 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-200 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80'
                      }`}
                    >
                      {offset === 0 ? 'Actual' : `Sem +${offset}`}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={weekOffset === 4}
                  onClick={() => setWeekOffset((w) => Math.min(4, w + 1))}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 disabled:opacity-35 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80"
                  aria-label="Semana siguiente"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Tarjetas por día (Lunes a Sábado) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {weekData.days.map((day) => {
                const slots = generateAdminSlotsForDay(
                  day,
                  combinedBlockedSlots
                );
                const dayAppointments = appointments.filter(
                  (a) => a.dateIso === day.dateIso && a.status !== 'cancelada'
                );

                return (
                  <article
                    key={day.dateIso}
                    className={`rounded-2xl border p-5 ${
                      day.isClosedDay
                        ? 'border-rose-300 bg-rose-50/70 dark:border-rose-500/35 dark:bg-[#171116]'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                      <div>
                        <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                          {day.fullDateLabel}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {day.scheduleWindowLabel}
                          {dayAppointments.length > 0 &&
                            ` · ${dayAppointments.length} cita(s) activa(s)`}
                        </p>
                      </div>

                      {/* Interruptor rápido de Bloquear día completo */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={day.isClosedDay}
                        onClick={() =>
                          void handleToggleDayBlock(
                            day.dateIso,
                            !day.isClosedDay
                          )
                        }
                        className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          day.isClosedDay
                            ? 'border-rose-300 bg-rose-100 text-rose-900 hover:bg-rose-200 dark:border-rose-500/45 dark:bg-rose-950/60 dark:text-rose-200 dark:hover:bg-rose-900/60'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80'
                        }`}
                      >
                        {day.isClosedDay ? (
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {day.isClosedDay
                            ? 'Día bloqueado (Activar)'
                            : 'Bloquear día completo'}
                        </span>
                      </button>
                    </div>

                    {/* Botones individuales por horario */}
                    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {slots.map((slot) => {
                        const slotAppt = dayAppointments.find(
                          (a) => a.timeSlotId === slot.id
                        );
                        const isManualBlocked = manualBlockedSlots.includes(
                          slot.id
                        );
                        const isBlocked =
                          day.isClosedDay || isManualBlocked || Boolean(slotAppt);

                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={day.isClosedDay || Boolean(slotAppt)}
                            onClick={() =>
                              void handleToggleSlotBlock(
                                slot.id,
                                !isManualBlocked
                              )
                            }
                            className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                              day.isClosedDay
                                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-[#080d12] dark:text-slate-600'
                                : slotAppt
                                ? 'cursor-not-allowed border-cyan-300 bg-cyan-50 text-cyan-900 dark:border-cyan-500/40 dark:bg-cyan-950/45 dark:text-cyan-200'
                                : isManualBlocked
                                ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/45 dark:text-rose-200 dark:hover:bg-rose-900/45'
                                : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-cyan-600 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80'
                            }`}
                          >
                            <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums">
                              {slot.timeLabel}
                            </span>
                            <span className="mt-0.5 truncate max-w-full text-[11px] opacity-85">
                              {day.isClosedDay
                                ? 'Día cerrado'
                                : slotAppt
                                ? `Cita: ${slotAppt.clientName}`
                                : isBlocked
                                ? 'Bloqueado'
                                : 'Disponible'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* SECCIÓN 2: GESTIÓN DE CITAS */}
        {activeTab === 'citas' && (
          <section className="mt-6 space-y-5">
            {/* Filtro de citas: Hoy / Próximas / Todas */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filtrar citas"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-1"
              >
                {(
                  [
                    { id: 'hoy', label: 'Hoy' },
                    { id: 'proximas', label: 'Próximas' },
                    { id: 'todas', label: 'Todas' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={appointmentFilter === item.id}
                    onClick={() => setAppointmentFilter(item.id)}
                    className={`min-h-[40px] rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors ${
                      appointmentFilter === item.id
                        ? 'bg-cyan-700 text-white dark:bg-teal-500 dark:text-[#061312]'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mostrando {filteredAppointments.length} registro(s)
              </p>
            </div>

            {filteredAppointments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-[#0e151b] p-8 text-center">
                <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  No hay citas en este filtro
                </p>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Las solicitudes enviadas desde el cotizador web aparecerán aquí, o
                  puedes registrar una cita manual desde WhatsApp/Instagram.
                </p>
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(true)}
                  className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-cyan-800 dark:bg-teal-500 dark:text-[#061312] dark:hover:bg-teal-400"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Registrar cita manual</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredAppointments.map((appt) => {
                  const clientWaUrl = buildClientWhatsAppUrl(
                    appt.clientPhone,
                    `Hola ${appt.clientName}, te escribimos de ${BUSINESS_INFO.brandName} respecto a tu cita de ${appt.serviceName} para el ${formatIsoDateShort(appt.dateIso)}${
                      appt.timeLabel ? ` a las ${appt.timeLabel}` : ''
                    }.`
                  );

                  return (
                    <article
                      key={appt.id}
                      className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-5"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>{SOURCE_LABELS[appt.source]}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                              {formatIsoDateShort(appt.dateIso)}
                              {appt.timeLabel ? ` · ${appt.timeLabel}` : ' · Hora por coordinar'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-semibold ${
                                appt.status === 'confirmada'
                                  ? 'text-cyan-700 dark:text-cyan-300'
                                  : appt.status === 'pendiente'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {STATUS_LABELS[appt.status]}
                            </span>
                          </div>

                          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                            {appt.clientName}{' '}
                            {appt.clientPhone && (
                              <span className="font-mono text-sm font-normal text-slate-500 dark:text-slate-400">
                                ({appt.clientPhone})
                              </span>
                            )}
                          </h3>

                          <p className="text-sm text-slate-700 dark:text-slate-300">
                            {appt.serviceName} · {appt.sizeLabel} · Cant.{' '}
                            {appt.quantity}
                            {appt.hasPetAddon ? ' · Extra mascotas' : ''}
                          </p>

                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            Zona: {appt.zoneName}
                            {appt.sectorOrAddress
                              ? ` (${appt.sectorOrAddress})`
                              : ''}
                            {' · '}
                            Estimado: {appt.estimatedDisplay}
                          </p>

                          {appt.notes && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2">
                              Nota: {appt.notes}
                            </p>
                          )}
                        </div>

                        {/* Acciones: cambio de estado + abrir WhatsApp con cliente */}
                        <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col lg:items-end shrink-0">
                          <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-[#080d12] p-1">
                            {(
                              ['pendiente', 'confirmada', 'cancelada'] as const
                            ).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => void handleUpdateStatus(appt.id, st)}
                                className={`min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                  appt.status === st
                                    ? st === 'confirmada'
                                      ? 'bg-cyan-700 text-white dark:bg-teal-500 dark:text-[#061312]'
                                      : st === 'pendiente'
                                      ? 'bg-amber-400 text-[#1A1204]'
                                      : 'bg-rose-600 text-white dark:bg-rose-500 dark:text-white'
                                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
                                }`}
                              >
                                {STATUS_LABELS[st]}
                              </button>
                            ))}
                          </div>

                          {clientWaUrl ? (
                            <a
                              href={clientWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-cyan-600/40 bg-cyan-50 px-4 py-2 text-xs sm:text-sm font-semibold text-cyan-800 transition-colors hover:bg-cyan-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80 whitespace-nowrap"
                            >
                              <MessageCircle className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                              <span>Abrir WhatsApp con cliente</span>
                            </a>
                          ) : (
                            <span className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 px-3 text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
                              Sin teléfono registrado
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      <ManualAppointmentModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        blockedDays={blockedDays}
        blockedSlots={combinedBlockedSlots}
        onCreate={handleCreateManualAppointment}
      />
    </div>
  );
}
