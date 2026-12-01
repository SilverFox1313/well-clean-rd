import type {
  CoverageZone,
  FaqItem,
  ServiceItem,
} from '@/types/wellclean';

export const BUSINESS_INFO = {
  brandName: 'Well Clean RD',
  city: 'Santo Domingo, República Dominicana',
  whatsappDisplay: '829-433-1111',
  whatsappInternational: '18294331111',
  instagramUrl: 'https://instagram.com/well.cleanrd',
  instagramHandle: '@well.cleanrd',
  currencyCode: 'RD$',
  schedule: {
    weekdaysLabel: 'Lunes a viernes: 9:00 AM – 6:00 PM',
    saturdayLabel: 'Sábados: 9:00 AM – 1:00 PM',
    closedLabel: 'Domingos y días feriados: Cerrado',
    minAdvanceHours: 12,
    minDurationMinutes: 45,
    dryingAverageHours: 5,
    carpetDeepDeliveryDays: 7,
  },
  siteRequirements: [
    'El cliente debe proporcionar acceso a corriente eléctrica y agua en el lugar.',
    'Se recomienda que no haya mascotas, niños ni adultos mayores durante los procesos de lavado y desinfección.',
  ],
  quoteDisclaimer:
    'Este estimado es referencial. El monto final se confirma por WhatsApp según condición, tamaño, tipo de tejido, necesidad de productos especiales o zona de traslado.',
} as const;

export const SERVICES_CATALOG: ServiceItem[] = [
  {
    id: 'muebles',
    number: '01',
    name: 'Lavado de Muebles',
    category: 'Tapicería y Textiles',
    shortDescription:
      'Inyección y extracción profunda sin residuos.',
    pricingStatus: 'confirmed',
    confirmedPrice: 3000,
    confirmedLabel: 'Juego 2+3 confirmado: RD$3,000',
    unitLabel: 'juego / configuración',
    minDurationMinutes: 45,
    supportsPetAddon: true,
    sizeOptions: [
      {
        id: 'muebles-2-3',
        label: 'Juego 2+3 plazas (Tarifa confirmada)',
        confirmedPrice: 3000,
        note: 'Precio confirmado',
      },
      {
        id: 'muebles-1-plaza',
        label: 'Butaca / Sillón individual (1 plaza)',
        confirmedPrice: null,
      },
      {
        id: 'muebles-en-l',
        label: 'Sofá en L / Modular o mayor tamaño',
        confirmedPrice: null,
      },
      {
        id: 'muebles-comedor',
        label: 'Sillas de comedor tapizadas',
        confirmedPrice: null,
      },
    ],
  },
  {
    id: 'colchones',
    number: '02',
    name: 'Higienización de Colchones',
    category: 'Tapicería y Textiles',
    shortDescription:
      'Desinfección y extracción profunda de ácaros y manchas.',
    pricingStatus: 'pending_confirmation',
    confirmedPrice: null,
    unitLabel: 'colchón',
    minDurationMinutes: 45,
    supportsPetAddon: true,
    sizeOptions: [
      { id: 'colchon-twin', label: 'Twin / Individual', confirmedPrice: null },
      { id: 'colchon-full', label: 'Full / Matrimonial', confirmedPrice: null },
      { id: 'colchon-queen', label: 'Queen', confirmedPrice: null },
      { id: 'colchon-king', label: 'King / California King', confirmedPrice: null },
    ],
  },
  {
    id: 'alfombras',
    number: '03',
    name: 'Lavado de Alfombras',
    category: 'Tapicería y Textiles',
    shortDescription:
      'Lavado profundo con retiro o mantenimiento en sitio.',
    pricingStatus: 'pending_confirmation',
    confirmedPrice: null,
    unitLabel: 'alfombra',
    minDurationMinutes: 45,
    supportsCarpetMode: true,
    supportsPetAddon: true,
    operationalNote:
      'Lavado profundo con retiro: compromiso de 7 días sin incluir domingos, feriados ni días de lluvia.',
    sizeOptions: [
      { id: 'alfombra-pequena', label: 'Pequeña / Sala auxiliar', confirmedPrice: null },
      { id: 'alfombra-mediana', label: 'Mediana / Sala principal', confirmedPrice: null },
      { id: 'alfombra-grande', label: 'Grande / Formato especial', confirmedPrice: null },
    ],
  },
  {
    id: 'cortinas',
    number: '04',
    name: 'Limpieza de Cortinas',
    category: 'Tapicería y Textiles',
    shortDescription:
      'Higienización delicada según el tipo de tela e instalación.',
    pricingStatus: 'pending_confirmation',
    confirmedPrice: null,
    unitLabel: 'paño / ventana',
    minDurationMinutes: 45,
    supportsPetAddon: false,
    sizeOptions: [
      { id: 'cortina-estandar', label: 'Cortinas estándar (por paño/ventana)', confirmedPrice: null },
      { id: 'cortina-doble', label: 'Cortinas doble altura / Blackout', confirmedPrice: null },
    ],
  },
  {
    id: 'toldos',
    number: '05',
    name: 'Lavado de Toldos',
    category: 'Tapicería y Textiles',
    shortDescription:
      'Remoción de hollín, polvo y suciedad exterior.',
    pricingStatus: 'pending_confirmation',
    confirmedPrice: null,
    unitLabel: 'toldo / área',
    minDurationMinutes: 45,
    supportsPetAddon: false,
    sizeOptions: [
      { id: 'toldo-residencial', label: 'Toldo residencial', confirmedPrice: null },
      { id: 'toldo-comercial', label: 'Toldo comercial / Gran formato', confirmedPrice: null },
    ],
  },
  {
    id: 'hogares',
    number: '06',
    name: 'Limpieza Profunda de Hogares',
    category: 'Espacios y Propiedades',
    shortDescription:
      'Desinfección integral a fondo para apartamentos y casas.',
    pricingStatus: 'pending_confirmation',
    confirmedPrice: null,
    unitLabel: 'propiedad',
    minDurationMinutes: 45,
    supportsPetAddon: true,
    sizeOptions: [
      { id: 'hogar-1-2', label: 'Apartamento 1–2 habitaciones', confirmedPrice: null },
      { id: 'hogar-3-mas', label: 'Apartamento o casa 3+ habitaciones', confirmedPrice: null },
    ],
  },
  {
    id: 'empresas',
    number: '07',
    name: 'Limpieza para Empresas',
    category: 'Espacios y Propiedades',
    shortDescription:
      'Higienización profunda para oficinas, consultorios y locales.',
    pricingStatus: 'pending_confirmation',
    confirmedPrice: null,
    unitLabel: 'espacio / oficina',
    minDurationMinutes: 45,
    supportsPetAddon: false,
    sizeOptions: [
      { id: 'empresa-pequena', label: 'Oficina o local pequeño', confirmedPrice: null },
      { id: 'empresa-mediana', label: 'Piso corporativo / Múltiples áreas', confirmedPrice: null },
    ],
  },
  {
    id: 'post-remodelacion',
    number: '08',
    name: 'Limpieza Post-Remodelación',
    category: 'Espacios y Propiedades',
    shortDescription:
      'Retiro de polvo fino de obra y puesta a punto.',
    pricingStatus: 'pending_confirmation',
    confirmedPrice: null,
    unitLabel: 'proyecto',
    minDurationMinutes: 45,
    supportsPetAddon: false,
    sizeOptions: [
      { id: 'post-parcial', label: 'Remodelación parcial / Área puntual', confirmedPrice: null },
      { id: 'post-completa', label: 'Propiedad completa post-construcción', confirmedPrice: null },
    ],
  },
  {
    id: 'airbnb',
    number: '09',
    name: 'Limpieza e Higienización Airbnb',
    category: 'Espacios y Propiedades',
    shortDescription:
      'Preparación profunda entre estadías de huéspedes.',
    pricingStatus: 'pending_confirmation',
    confirmedPrice: null,
    unitLabel: 'unidad',
    minDurationMinutes: 45,
    supportsPetAddon: true,
    sizeOptions: [
      { id: 'airbnb-estudio', label: 'Estudio / 1 habitación', confirmedPrice: null },
      { id: 'airbnb-2-3', label: '2–3 habitaciones', confirmedPrice: null },
      { id: 'airbnb-villa', label: 'Villa o propiedad amplia', confirmedPrice: null },
    ],
  },
];

export const COVERAGE_ZONES: CoverageZone[] = [
  {
    id: 'zona-metropolitana',
    name: 'Zona Metropolitana (Sin costo adicional)',
    tier: 'metropolitana',
    transferNote: 'Sin costo adicional por traslado.',
    hasExtraTransferFee: false,
  },
  {
    id: 'distrito-nacional',
    name: 'Distrito Nacional',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'santo-domingo-este',
    name: 'Santo Domingo Este',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'santo-domingo-oeste',
    name: 'Santo Domingo Oeste',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'santo-domingo-norte',
    name: 'Santo Domingo Norte',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'pedro-brand',
    name: 'Pedro Brand',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'haina',
    name: 'Haina',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'san-cristobal',
    name: 'San Cristóbal',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'bani',
    name: 'Baní',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'boca-chica',
    name: 'Boca Chica',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'juan-dolio',
    name: 'Juan Dolio',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
  {
    id: 'bavaro-punta-cana',
    name: 'Bávaro / Punta Cana',
    tier: 'traslado_adicional',
    transferNote: 'Reportado con recargo adicional por traslado (monto por confirmar).',
    hasExtraTransferFee: true,
  },
];

export const CONFIRMED_FAQS: FaqItem[] = [
  {
    id: 'faq-secado',
    shortButtonLabel: 'Tiempo de secado',
    question: '¿Cuál es el tiempo de secado?',
    answer:
      'El tiempo de secado depende del tipo de intervención (a mayor profundidad, más tiempo), con un promedio de 5 horas.',
    keywords: ['secado', 'secar', 'horas', 'tiempo', 'humedo', 'húmedo', '5 horas'],
  },
  {
    id: 'faq-mal-olor',
    shortButtonLabel: '¿Quedan con mal olor?',
    question: '¿Quedan con mal olor después de lavarlos?',
    answer:
      'No. Se trabaja con maquinarias que absorben todo el agua y el polvo para evitar malos olores.',
    keywords: ['olor', 'mal olor', 'humedad', 'maquina', 'máquina', 'absorben'],
  },
  {
    id: 'faq-alfombras-sitio',
    shortButtonLabel: 'Lavado de alfombras',
    question: '¿Las alfombras se lavan en la casa del cliente o se las llevan?',
    answer:
      'Para el lavado profundo se retira la alfombra y se entrega lavada y seca. Si es lavado de mantenimiento, puede hacerse en el lugar y queda húmeda.',
    keywords: ['alfombra', 'alfombras', 'casa', 'retiro', 'retiran', 'llevan', 'mantenimiento'],
  },
  {
    id: 'faq-entrega-alfombras',
    shortButtonLabel: 'Entrega de alfombras',
    question: '¿Cuál es el tiempo promedio de entrega de alfombras?',
    answer:
      'El tiempo de compromiso es de 7 días sin incluir domingos, días feriados ni días de lluvia (ya que requieren exposición al sol para secar).',
    keywords: ['entrega', '7 dias', '7 días', 'lluvia', 'sol', 'feriados', 'alfombra'],
  },
  {
    id: 'faq-requisitos',
    shortButtonLabel: 'Requisitos en el lugar',
    question: '¿Qué requisitos se necesitan en el lugar?',
    answer:
      'El cliente debe proporcionar corriente eléctrica y agua. Además, se recomienda que no haya mascotas, niños ni adultos mayores durante los procesos de lavado y desinfección.',
    keywords: ['requisitos', 'agua', 'luz', 'corriente', 'electrica', 'eléctrica', 'niños', 'adultos'],
  },
  {
    id: 'faq-mascotas',
    shortButtonLabel: 'Orina y pelos de mascotas',
    question: '¿Se limpian muebles, colchones y alfombras con orina y pelos de mascotas?',
    answer:
      'Sí, pero requieren productos especiales y tienen un costo adicional.',
    keywords: ['mascota', 'mascotas', 'perro', 'gato', 'orina', 'pelo', 'pelos', 'manchas'],
  },
];
