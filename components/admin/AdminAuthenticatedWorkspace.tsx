'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  Search,
  Star,
  Trash2,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import { BUSINESS_INFO } from '@/data/wellclean-config';
import {
  AVAILABILITY_UPDATED_EVENT,
  AvailabilityConflictError,
  localAvailabilityService,
} from '@/lib/availability-service';
import {
  TESTIMONIALS_UPDATED_EVENT,
  TestimonialServiceError,
  deleteAdminTestimonial,
  getAdminTestimonials,
  updateAdminTestimonialStatus,
} from '@/lib/testimonials-service';
import {
  buildClientWhatsAppUrl,
  formatIsoDateShort,
  generateAdminSlotsForDay,
  generateWeekDays,
  getSantoDomingoNowParts,
} from '@/lib/quote-logic';
import type {
  AdminScheduleMetrics,
  AppointmentRecord,
  AppointmentStatus,
  CreateAppointmentInput,
  TestimonialRecord,
  TestimonialStatus,
} from '@/types/wellclean';
import ManualAppointmentModal from '@/components/admin/ManualAppointmentModal';
import ThemeToggle from '@/components/ThemeToggle';

type AdminTab = 'disponibilidad' | 'citas' | 'testimonios';
type AppointmentFilter = 'hoy' | 'proximas' | 'todas';
type TestimonialFilter = 'pending' | 'approved' | 'rejected' | 'all';

const APPOINTMENTS_PAGE_SIZE = 10;

type PaginationItem = number | 'ellipsis-start' | 'ellipsis-end';

function buildPaginationItems(
  currentPage: number,
  totalPages: number
): PaginationItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const items: PaginationItem[] = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) {
    items.push('ellipsis-start');
  }

  for (let p = windowStart; p <= windowEnd; p += 1) {
    items.push(p);
  }

  if (windowEnd < totalPages - 1) {
    items.push('ellipsis-end');
  }

  items.push(totalPages);
  return items;
}

const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
};

const TESTIMONIAL_STATUS_LABELS: Record<TestimonialStatus, string> = {
  pending: 'Pendiente de revisión',
  approved: 'Aprobado',
  rejected: 'Rechazado',
};

const SOURCE_LABELS: Record<AppointmentRecord['source'], string> = {
  web: 'Cotizador Web',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  otro: 'Otro canal',
};

interface AdminAuthenticatedWorkspaceProps {
  onSessionExpired: (message: string) => void;
  onLogout: () => Promise<void>;
}

export default function AdminAuthenticatedWorkspace({
  onSessionExpired,
  onLogout,
}: AdminAuthenticatedWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('disponibilidad');
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [appointmentFilter, setAppointmentFilter] =
    useState<AppointmentFilter>('proximas');
  const [testimonialFilter, setTestimonialFilter] =
    useState<TestimonialFilter>('pending');
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  const [manualBlockedSlots, setManualBlockedSlots] = useState<string[]>([]);
  const [combinedBlockedSlots, setCombinedBlockedSlots] = useState<string[]>(
    []
  );
  const [blockedDays, setBlockedDays] = useState<string[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [paginatedAppointments, setPaginatedAppointments] = useState<
    AppointmentRecord[]
  >([]);
  const [paginatedTotalCount, setPaginatedTotalCount] = useState<number>(0);
  const [paginatedTotalPages, setPaginatedTotalPages] = useState<number>(1);
  const [isLoadingAppointmentsPage, setIsLoadingAppointmentsPage] =
    useState<boolean>(false);
  const [serverMetrics, setServerMetrics] =
    useState<AdminScheduleMetrics | null>(null);

  const [testimonials, setTestimonials] = useState<TestimonialRecord[]>([]);
  const [testimonialsTableUninitialized, setTestimonialsTableUninitialized] =
    useState(false);
  const [busyTestimonialId, setBusyTestimonialId] = useState<string | null>(
    null
  );
  const [storageMode, setStorageMode] = useState<'supabase' | 'local'>('local');
  const [adminActionError, setAdminActionError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const lastFocusSyncRef = useRef<number>(0);
  const appointmentsSectionRef = useRef<HTMLElement | null>(null);
  const pageRequestIdRef = useRef<number>(0);
  const activeTabRef = useRef<AdminTab>(activeTab);
  const appointmentFilterRef = useRef<AppointmentFilter>(appointmentFilter);
  const currentPageRef = useRef<number>(currentPage);
  const debouncedSearchRef = useRef<string>(debouncedSearch);

  useEffect(() => {
    activeTabRef.current = activeTab;
    appointmentFilterRef.current = appointmentFilter;
    currentPageRef.current = currentPage;
    debouncedSearchRef.current = debouncedSearch;
  }, [activeTab, appointmentFilter, currentPage, debouncedSearch]);

  const loadTestimonialsData = useCallback(async () => {
    try {
      const res = await getAdminTestimonials();
      setTestimonials(res.testimonials);
      setTestimonialsTableUninitialized(Boolean(res.tableUninitialized));
    } catch (err) {
      if (err instanceof TestimonialServiceError && err.statusCode === 401) {
        onSessionExpired('Tu sesión expiró. Ingresa nuevamente.');
        return;
      }
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los testimonios.'
      );
    }
  }, [onSessionExpired]);

  const loadAvailabilityData = useCallback(async () => {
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
        onSessionExpired('Tu sesión expiró. Ingresa nuevamente.');
        return;
      }
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo sincronizar la agenda.'
      );
    }
  }, [onSessionExpired]);

  const loadAppointmentsPage = useCallback(
    async (
      filterToLoad: AppointmentFilter,
      pageToLoad: number,
      searchToLoad: string
    ) => {
      const requestId = ++pageRequestIdRef.current;
      setIsLoadingAppointmentsPage(true);
      try {
        const pageResult =
          await localAvailabilityService.getAdminAppointmentsPage({
            filter: filterToLoad,
            page: pageToLoad,
            pageSize: APPOINTMENTS_PAGE_SIZE,
            search: searchToLoad,
          });

        if (requestId !== pageRequestIdRef.current) return;

        setPaginatedAppointments(pageResult.appointments);
        setPaginatedTotalCount(pageResult.totalCount);
        setPaginatedTotalPages(pageResult.totalPages);
        setBlockedDays(pageResult.blockedDays);
        setManualBlockedSlots(pageResult.manualBlockedSlots);
        setCombinedBlockedSlots(pageResult.blockedSlots);
        setServerMetrics(pageResult.metrics);
        setStorageMode(pageResult.storageMode ?? 'local');
        setAdminActionError(null);

        if (pageResult.page !== pageToLoad) {
          setCurrentPage(pageResult.page);
        }
      } catch (err) {
        if (requestId !== pageRequestIdRef.current) return;
        if (err instanceof AvailabilityConflictError && err.statusCode === 401) {
          onSessionExpired('Tu sesión expiró. Ingresa nuevamente.');
          return;
        }
        setAdminActionError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las citas.'
        );
      } finally {
        if (requestId === pageRequestIdRef.current) {
          setIsLoadingAppointmentsPage(false);
        }
      }
    },
    [onSessionExpired]
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadAvailabilityData();
        void loadTestimonialsData();
      }
    });

    const handleSync = () => {
      void loadAvailabilityData();
      if (activeTabRef.current === 'citas') {
        void loadAppointmentsPage(
          appointmentFilterRef.current,
          currentPageRef.current,
          debouncedSearchRef.current
        );
      }
    };

    const handleTestimonialsSync = () => {
      void loadTestimonialsData();
    };

    const handleFocusSync = () => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 4000) return;
      lastFocusSyncRef.current = now;
      setNowMs(now);
      void loadAvailabilityData();
      void loadTestimonialsData();
      if (activeTabRef.current === 'citas') {
        void loadAppointmentsPage(
          appointmentFilterRef.current,
          currentPageRef.current,
          debouncedSearchRef.current
        );
      }
    };

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);

    window.addEventListener(AVAILABILITY_UPDATED_EVENT, handleSync);
    window.addEventListener(
      TESTIMONIALS_UPDATED_EVENT,
      handleTestimonialsSync
    );
    window.addEventListener('storage', handleSync);
    window.addEventListener('focus', handleFocusSync);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener(AVAILABILITY_UPDATED_EVENT, handleSync);
      window.removeEventListener(
        TESTIMONIALS_UPDATED_EVENT,
        handleTestimonialsSync
      );
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('focus', handleFocusSync);
    };
  }, [loadAvailabilityData, loadTestimonialsData, loadAppointmentsPage]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 300);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [searchInput, debouncedSearch]);

  useEffect(() => {
    if (activeTab !== 'citas') return;
    if (searchInput.trim() !== debouncedSearch) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadAppointmentsPage(
          appointmentFilter,
          currentPage,
          debouncedSearch
        );
      }
    });
    return () => {
      active = false;
    };
  }, [
    activeTab,
    appointmentFilter,
    currentPage,
    debouncedSearch,
    searchInput,
    loadAppointmentsPage,
  ]);

  const weekData = useMemo(
    () => generateWeekDays(new Date(nowMs), weekOffset, blockedDays),
    [nowMs, weekOffset, blockedDays]
  );

  const todayIso = useMemo(
    () => getSantoDomingoNowParts(new Date(nowMs)).dateIso,
    [nowMs]
  );

  const testimonialCounts = useMemo(() => {
    const pending = testimonials.filter((t) => t.status === 'pending').length;
    const approved = testimonials.filter((t) => t.status === 'approved').length;
    const rejected = testimonials.filter((t) => t.status === 'rejected').length;
    return {
      pending,
      approved,
      rejected,
      all: testimonials.length,
    };
  }, [testimonials]);

  const filteredTestimonials = useMemo(() => {
    if (testimonialFilter === 'all') return testimonials;
    return testimonials.filter((t) => t.status === testimonialFilter);
  }, [testimonials, testimonialFilter]);

  const metrics = useMemo(() => {
    if (serverMetrics && activeTab === 'citas') {
      return {
        ...serverMetrics,
        blockedCount: combinedBlockedSlots.length,
      };
    }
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
  }, [
    activeTab,
    appointments,
    combinedBlockedSlots.length,
    serverMetrics,
    todayIso,
  ]);

  const handleSelectTab = (nextTab: AdminTab) => {
    setActiveTab(nextTab);
    setCurrentPage(1);
  };

  const handleSelectAppointmentFilter = (nextFilter: AppointmentFilter) => {
    setAppointmentFilter(nextFilter);
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    setCurrentPage(1);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setCurrentPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    const clampedPage = Math.max(1, Math.min(nextPage, paginatedTotalPages));
    if (clampedPage === currentPage) return;
    setCurrentPage(clampedPage);
    if (typeof window !== 'undefined' && appointmentsSectionRef.current) {
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
      appointmentsSectionRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const safeCurrentPage = Math.max(
    1,
    Math.min(currentPage, paginatedTotalPages)
  );
  const paginationItems = useMemo(
    () => buildPaginationItems(safeCurrentPage, paginatedTotalPages),
    [safeCurrentPage, paginatedTotalPages]
  );
  const rangeStart =
    paginatedTotalCount === 0
      ? 0
      : (safeCurrentPage - 1) * APPOINTMENTS_PAGE_SIZE + 1;
  const rangeEnd =
    paginatedTotalCount === 0
      ? 0
      : Math.min(
          rangeStart + Math.max(0, paginatedAppointments.length - 1),
          paginatedTotalCount
        );

  const handleToggleDayBlock = async (dateIso: string, nextBlocked: boolean) => {
    setAdminActionError(null);
    try {
      await localAvailabilityService.toggleDayBlock(
        dateIso,
        nextBlocked,
        true
      );
      await loadAvailabilityData();
    } catch (err) {
      if (err instanceof AvailabilityConflictError && err.statusCode === 401) {
        onSessionExpired('Tu sesión expiró. Ingresa nuevamente.');
        return;
      }
      setAdminActionError(
        err instanceof Error ? err.message : 'No se pudo actualizar el día.'
      );
    }
  };

  const handleToggleSlotBlock = async (slotId: string, nextBlocked: boolean) => {
    setAdminActionError(null);
    try {
      await localAvailabilityService.toggleSlotBlock(
        slotId,
        nextBlocked,
        true
      );
      await loadAvailabilityData();
    } catch (err) {
      if (err instanceof AvailabilityConflictError && err.statusCode === 401) {
        onSessionExpired('Tu sesión expiró. Ingresa nuevamente.');
        return;
      }
      setAdminActionError(
        err instanceof Error ? err.message : 'No se pudo actualizar el horario.'
      );
    }
  };

  const handleUpdateStatus = async (
    appointmentId: string,
    status: AppointmentStatus
  ) => {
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
      setPaginatedAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? { ...a, status } : a))
      );
      await Promise.all([
        loadAvailabilityData(),
        loadAppointmentsPage(
          appointmentFilter,
          currentPage,
          debouncedSearch
        ),
      ]);
    } catch (err) {
      if (err instanceof AvailabilityConflictError && err.statusCode === 401) {
        onSessionExpired('Tu sesión expiró. Ingresa nuevamente.');
        return;
      }
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el estado de la cita.'
      );
    }
  };

  const handleCreateManualAppointment = async (
    input: CreateAppointmentInput
  ) => {
    setAdminActionError(null);
    await localAvailabilityService.createAppointment(input, true);
    setCurrentPage(1);
    setActiveTab('citas');
    await Promise.all([
      loadAvailabilityData(),
      loadAppointmentsPage(appointmentFilter, 1, debouncedSearch),
    ]);
  };

  const handleModerateTestimonial = async (
    testimonialId: string,
    status: TestimonialStatus
  ) => {
    setAdminActionError(null);
    setBusyTestimonialId(testimonialId);
    try {
      const updated = await updateAdminTestimonialStatus(testimonialId, status);
      setTestimonials((prev) =>
        prev.map((item) => (item.id === testimonialId ? updated : item))
      );
    } catch (err) {
      if (err instanceof TestimonialServiceError && err.statusCode === 401) {
        onSessionExpired('Tu sesión expiró. Ingresa nuevamente.');
        return;
      }
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el testimonio.'
      );
    } finally {
      setBusyTestimonialId(null);
    }
  };

  const handleDeleteTestimonial = async (testimonialId: string) => {
    setAdminActionError(null);
    setBusyTestimonialId(testimonialId);
    try {
      await deleteAdminTestimonial(testimonialId);
      setTestimonials((prev) => prev.filter((item) => item.id !== testimonialId));
    } catch (err) {
      if (err instanceof TestimonialServiceError && err.statusCode === 401) {
        onSessionExpired('Tu sesión expiró. Ingresa nuevamente.');
        return;
      }
      setAdminActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar el testimonio.'
      );
    } finally {
      setBusyTestimonialId(null);
    }
  };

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
              onClick={() => handleSelectTab('disponibilidad')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'disponibilidad'
                  ? 'text-[#0D77A8] font-semibold dark:text-[#08AFEB]'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              Disponibilidad
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('citas')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'citas'
                  ? 'text-[#0D77A8] font-semibold dark:text-[#08AFEB]'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              Citas ({metrics.activeCount})
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('testimonios')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeTab === 'testimonios'
                  ? 'text-[#0D77A8] font-semibold dark:text-[#08AFEB]'
                  : 'hover:text-slate-950 dark:hover:text-slate-100'
              }`}
            >
              Testimonios ({testimonialCounts.pending} pend.)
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
              onClick={() => void onLogout()}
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
            <p className="text-xs font-medium text-[#0D77A8] dark:text-[#08AFEB]">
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
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#159DD7] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] whitespace-nowrap shrink-0"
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
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0D77A8] dark:text-[#08AFEB]">
              {metrics.confirmedCount}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0e151b] p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Testimonios pendientes</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {testimonialCounts.pending}
            </p>
          </div>
        </div>

        {/* Pestañas principales mobile-first */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Secciones del panel administrativo"
            className="grid w-full sm:w-auto grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'disponibilidad'}
              onClick={() => handleSelectTab('disponibilidad')}
              className={`min-h-[44px] rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'disponibilidad'
                  ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
              }`}
            >
              Disponibilidad
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'citas'}
              onClick={() => handleSelectTab('citas')}
              className={`min-h-[44px] rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'citas'
                  ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
              }`}
            >
              Citas ({metrics.activeCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'testimonios'}
              onClick={() => handleSelectTab('testimonios')}
              className={`min-h-[44px] rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'testimonios'
                  ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
              }`}
            >
              Testimonios ({testimonialCounts.pending})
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
                          ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-950 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-200 dark:hover:border-[#08AFEB]/55 dark:hover:bg-slate-700/80'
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
          <section ref={appointmentsSectionRef} className="mt-6 space-y-5 scroll-mt-20">
            {/* Filtro de citas: Hoy / Próximas / Todas + Barra de búsqueda */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div
                  role="tablist"
                  aria-label="Filtrar citas"
                  className="inline-flex w-fit items-center gap-1 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-1"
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
                      onClick={() => handleSelectAppointmentFilter(item.id)}
                      className={`min-h-[40px] rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors ${
                        appointmentFilter === item.id
                          ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                          : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-80">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    aria-label="Buscar citas"
                    placeholder="Buscar por cliente, teléfono, servicio o zona..."
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#159DD7] focus:outline-none focus:ring-2 focus:ring-[#159DD7]/20 dark:border-slate-800 dark:bg-[#0e151b] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#08AFEB] dark:focus:ring-[#08AFEB]/20 [&::-webkit-search-cancel-button]:hidden"
                  />
                  {searchInput.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-[#131d26] dark:hover:text-slate-200"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {isLoadingAppointmentsPage
                  ? 'Cargando citas...'
                  : paginatedTotalCount > APPOINTMENTS_PAGE_SIZE
                  ? `Mostrando ${rangeStart}–${rangeEnd} de ${paginatedTotalCount} registros`
                  : `Mostrando ${paginatedTotalCount} registro(s)`}
              </p>
            </div>

            {isLoadingAppointmentsPage && paginatedAppointments.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-8 text-center">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Cargando citas...
                </p>
              </div>
            ) : paginatedTotalCount === 0 ? (
              debouncedSearch.length > 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-[#0e151b] p-8 text-center">
                  <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    No se encontraron citas para tu búsqueda
                  </p>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Prueba con otro nombre, teléfono, servicio, zona o limpia el
                    filtro de búsqueda.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB]/55 dark:hover:bg-slate-700/80"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>Limpiar filtro de búsqueda</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-[#0e151b] p-8 text-center">
                  <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    No hay citas en este filtro
                  </p>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Las solicitudes enviadas desde el cotizador web aparecerán
                    aquí, o puedes registrar una cita manual desde
                    WhatsApp/Instagram.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsManualModalOpen(true)}
                    className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#159DD7] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Registrar cita manual</span>
                  </button>
                </div>
              )
            ) : (
              <>
                <div
                  className={`space-y-4 transition-opacity ${
                    isLoadingAppointmentsPage ? 'opacity-65' : 'opacity-100'
                  }`}
                >
                  {paginatedAppointments.map((appt) => {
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
                                      ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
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
                              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#159DD7]/40 bg-sky-50 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0D77A8] transition-colors hover:bg-sky-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB]/55 dark:hover:bg-slate-700/80 whitespace-nowrap"
                            >
                              <MessageCircle className="h-4 w-4 shrink-0 text-[#159DD7] dark:text-[#08AFEB]" aria-hidden="true" />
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

                {paginatedTotalCount > APPOINTMENTS_PAGE_SIZE && (
                  <nav
                    aria-label="Paginación de citas"
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-[#0e151b] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-center font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 sm:text-left">
                      Mostrando {rangeStart}–{rangeEnd} de {paginatedTotalCount}{' '}
                      registros · Página {safeCurrentPage} de{' '}
                      {paginatedTotalPages}
                    </p>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <button
                        type="button"
                        disabled={
                          safeCurrentPage <= 1 || isLoadingAppointmentsPage
                        }
                        onClick={() => handlePageChange(safeCurrentPage - 1)}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80"
                        aria-label="Página anterior"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Anterior</span>
                      </button>

                      <div className="flex items-center gap-1">
                        {paginationItems.map((item) =>
                          typeof item === 'number' ? (
                            <button
                              key={item}
                              type="button"
                              disabled={isLoadingAppointmentsPage}
                              aria-label={`Página ${item}`}
                              aria-current={
                                item === safeCurrentPage ? 'page' : undefined
                              }
                              onClick={() => handlePageChange(item)}
                              className={`min-h-[40px] min-w-[40px] rounded-xl px-2.5 py-2 font-mono text-xs font-medium tabular-nums transition-colors ${
                                item === safeCurrentPage
                                  ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-200 dark:hover:border-[#08AFEB]/55 dark:hover:bg-slate-700/80'
                              }`}
                            >
                              {item}
                            </button>
                          ) : (
                            <span
                              key={item}
                              aria-hidden="true"
                              className="px-1.5 font-mono text-xs text-slate-400 dark:text-slate-500"
                            >
                              …
                            </span>
                          )
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={
                          safeCurrentPage >= paginatedTotalPages ||
                          isLoadingAppointmentsPage
                        }
                        onClick={() => handlePageChange(safeCurrentPage + 1)}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80"
                        aria-label="Página siguiente"
                      >
                        <span>Siguiente</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </nav>
                )}
              </>
            )}
          </section>
        )}

        {/* SECCIÓN 3: MODERACIÓN DE TESTIMONIOS */}
        {activeTab === 'testimonios' && (
          <section className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filtrar testimonios"
                className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-1"
              >
                {(
                  [
                    {
                      id: 'pending',
                      label: `Pendientes (${testimonialCounts.pending})`,
                    },
                    {
                      id: 'approved',
                      label: `Aprobados (${testimonialCounts.approved})`,
                    },
                    {
                      id: 'rejected',
                      label: `Rechazados (${testimonialCounts.rejected})`,
                    },
                    { id: 'all', label: `Todos (${testimonialCounts.all})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={testimonialFilter === item.id}
                    onClick={() => setTestimonialFilter(item.id)}
                    className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                      testimonialFilter === item.id
                        ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                        : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mostrando {filteredTestimonials.length} testimonio(s)
              </p>
            </div>

            {testimonialsTableUninitialized ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-center dark:border-amber-500/35 dark:bg-amber-950/30">
                <p className="font-display text-base font-semibold text-amber-950 dark:text-amber-100">
                  Almacenamiento de testimonios pendiente de inicialización
                </p>
                <p className="mt-1.5 text-sm text-amber-900/90 dark:text-amber-200/90">
                  La tabla de testimonios aún no ha sido creada en el backend.
                  Ejecuta la migración correspondiente para habilitar reseñas y moderación.
                </p>
              </div>
            ) : filteredTestimonials.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white dark:border-slate-700 dark:bg-[#0e151b] p-8 text-center">
                <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  No hay testimonios en este estado
                </p>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Los testimonios que envíen los clientes desde el sitio público
                  aparecerán aquí como pendientes para su revisión.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredTestimonials.map((item) => {
                  const isBusy = busyTestimonialId === item.id;
                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0e151b]"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span
                              className={`font-semibold ${
                                item.status === 'approved'
                                  ? 'text-[#0D77A8] dark:text-[#08AFEB]'
                                  : item.status === 'pending'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {TESTIMONIAL_STATUS_LABELS[item.status]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              <Star
                                className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                                aria-hidden="true"
                              />
                              <span>{item.rating}/5</span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{item.service}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {new Date(item.createdAt).toLocaleDateString(
                                'es-DO',
                                {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                }
                              )}
                            </span>
                          </div>

                          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                            {item.clientName}
                          </h3>

                          <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                            &ldquo;{item.comment}&rdquo;
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy || item.status === 'approved'}
                            onClick={() =>
                              void handleModerateTestimonial(
                                item.id,
                                'approved'
                              )
                            }
                            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#159DD7] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {item.status === 'approved'
                                ? 'Aprobado'
                                : 'Aprobar'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy || item.status === 'rejected'}
                            onClick={() =>
                              void handleModerateTestimonial(
                                item.id,
                                'rejected'
                              )
                            }
                            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200 dark:hover:bg-amber-900/40 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {item.status === 'rejected'
                                ? 'Rechazado'
                                : 'Rechazar'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleDeleteTestimonial(item.id)
                            }
                            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/35 dark:text-rose-200 dark:hover:bg-rose-900/40 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Eliminar</span>
                          </button>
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
