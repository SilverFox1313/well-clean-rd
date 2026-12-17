export type ServiceCategory = 'Tapicería y Textiles' | 'Espacios y Propiedades';

export type PricingStatus = 'confirmed' | 'pending_confirmation';

export type PricingMode =
  | 'fixed'
  | 'unit_estimate'
  | 'starting_from'
  | 'pending_confirmation';

export interface ServiceSizeOption {
  id: string;
  label: string;
  confirmedPrice: number | null; // null => Cotización por confirmar
  pricingMode?: PricingMode;
  unitName?: string; // ej. 'pie', 'mt²', 'pliego'
  maxQuantity?: number; // defecto 20; hasta 200 para servicios por medida
  requiresQuoteConfirmation?: boolean;
  note?: string;
}

export interface ServiceItem {
  id: string;
  number: string;
  name: string;
  category: ServiceCategory;
  shortDescription: string;
  pricingStatus: PricingStatus;
  confirmedPrice: number | null;
  confirmedLabel?: string;
  unitLabel: string;
  maxQuantity?: number;
  minDurationMinutes: number;
  sizeOptions: ServiceSizeOption[];
  supportsCarpetMode?: boolean;
  supportsPetAddon: boolean;
  operationalNote?: string;
}

export type CoverageTier = 'metropolitana' | 'traslado_adicional';

export interface CoverageZone {
  id: string;
  name: string;
  tier: CoverageTier;
  transferNote: string;
  hasExtraTransferFee: boolean;
}

export interface FaqItem {
  id: string;
  shortButtonLabel: string;
  question: string;
  answer: string;
  keywords: string[];
}

export type CarpetWashMode = 'profundo_retiro' | 'mantenimiento_en_sitio';

export interface QuoteSelection {
  serviceId: string;
  sizeOptionId: string;
  quantity: number;
  carpetMode?: CarpetWashMode;
  hasPetStainsOrOdor: boolean;
  zoneId: string;
  specificSectorOrAddress: string;
  editableCustomRate: number | null;
  clientNotes: string;
  clientName?: string;
  clientPhone?: string;
}

export interface QuoteCalculation {
  service: ServiceItem;
  sizeOption: ServiceSizeOption;
  zone: CoverageZone;
  pricingMode: PricingMode;
  requiresQuoteConfirmation: boolean;
  maxQuantity: number;
  unitLabelForQty: string;
  confirmedBaseTotal: number | null;
  usingEditableDraftRate: boolean;
  hasPendingConfirmationItems: boolean;
  pendingReasons: string[];
  estimatedDisplay: string;
  transferDisplay: string;
  petAddonDisplay: string;
}

export interface TimeSlotOption {
  id: string; // e.g. "2026-12-01_09:00"
  dateIso: string;
  time24: string; // "09:00"
  timeLabel: string; // "9:00 AM"
  isPastMinAdvance: boolean;
  isManuallyBlocked: boolean;
  isAvailable: boolean;
  unavailableReason?: string;
}

export interface DayOption {
  dateIso: string;
  dayNameShort: string;
  dayNumber: string;
  monthShort: string;
  fullDateLabel: string;
  isSunday: boolean;
  isSaturday: boolean;
  isHoliday: boolean;
  scheduleWindowLabel: string;
  isClosedDay: boolean;
  closedReason?: string;
}

export interface BookingSlotSelection {
  dateIso: string;
  timeSlotId: string | null;
  timeLabel: string | null;
}

export type AppointmentStatus = 'pendiente' | 'confirmada' | 'cancelada';

export type AppointmentSource = 'web' | 'whatsapp' | 'instagram' | 'otro';

export interface AppointmentRecord {
  id: string;
  createdAt: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  serviceName: string;
  sizeLabel: string;
  quantity: number;
  zoneId: string;
  zoneName: string;
  sectorOrAddress: string;
  estimatedDisplay: string;
  hasPetAddon: boolean;
  dateIso: string; // YYYY-MM-DD
  timeSlotId: string | null; // e.g. "2026-12-01_09:00"
  timeLabel: string | null; // e.g. "9:00 AM"
  status: AppointmentStatus;
  source: AppointmentSource;
  notes: string;
}

export interface AvailabilitySnapshot {
  blockedSlots: string[];
  manualBlockedSlots?: string[];
  blockedDays: string[];
  appointments: AppointmentRecord[];
  storageMode?: 'supabase' | 'local';
}

export type AdminAppointmentFilter = 'hoy' | 'proximas' | 'todas';

export interface AdminScheduleMetrics {
  activeCount: number;
  todayCount: number;
  pendingCount: number;
  confirmedCount: number;
}

export interface PaginatedAppointmentsPage {
  appointments: AppointmentRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  filter: AdminAppointmentFilter;
  search?: string;
  blockedDays: string[];
  manualBlockedSlots: string[];
  blockedSlots: string[];
  metrics: AdminScheduleMetrics;
  storageMode?: 'supabase' | 'local';
}

export interface CreateAppointmentInput
  extends Omit<AppointmentRecord, 'id' | 'createdAt'> {
  sizeOptionId?: string;
  carpetMode?: CarpetWashMode;
  editableCustomRate?: number | null;
}

/**
 * Contrato unificado para Fase 1/2 (localStorage) y Fase 3 (Supabase).
 * Permite gestionar bloqueos de días/horarios y citas desde `/admin` y la vista pública.
 */
export interface ScheduleAvailabilityProvider {
  getSnapshot(useAdminSession?: boolean): Promise<AvailabilitySnapshot>;
  getBlockedSlots(dateIso: string): Promise<string[]>;
  getBlockedDays(): Promise<string[]>;
  toggleSlotBlock(
    slotId: string,
    blocked: boolean,
    useAdminSession?: boolean
  ): Promise<void>;
  toggleDayBlock(
    dateIso: string,
    blocked: boolean,
    useAdminSession?: boolean
  ): Promise<void>;
  getAppointments(useAdminSession?: boolean): Promise<AppointmentRecord[]>;
  createAppointment(
    input: CreateAppointmentInput,
    useAdminSession?: boolean
  ): Promise<AppointmentRecord>;
  updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
    useAdminSession?: boolean
  ): Promise<void>;
}

export type TestimonialStatus = 'pending' | 'approved' | 'rejected';

export interface TestimonialRecord {
  id: string;
  createdAt: string;
  clientName: string;
  service: string;
  rating: number;
  comment: string;
  status: TestimonialStatus;
}

export interface CreateTestimonialInput {
  clientName: string;
  service: string;
  rating: number;
  comment: string;
}
