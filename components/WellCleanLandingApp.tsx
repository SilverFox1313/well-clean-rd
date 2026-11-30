'use client';

import { useState } from 'react';
import { COVERAGE_ZONES, SERVICES_CATALOG } from '@/data/wellclean-config';
import type { QuoteSelection } from '@/types/wellclean';
import Navbar from '@/components/Navbar';
import HeroSection from '@/components/HeroSection';
import ServicesCatalog from '@/components/ServicesCatalog';
import CoverageSection from '@/components/CoverageSection';
import BeforeAfterGallery from '@/components/BeforeAfterGallery';
import QuoteAndBookingSection from '@/components/QuoteAndBookingSection';
import FaqChatbot from '@/components/FaqChatbot';
import Footer from '@/components/Footer';

export default function WellCleanLandingApp() {
  const defaultService = SERVICES_CATALOG[0];
  const defaultZone = COVERAGE_ZONES[0];

  const [quoteSelection, setQuoteSelection] = useState<QuoteSelection>({
    serviceId: defaultService.id,
    sizeOptionId: defaultService.sizeOptions[0].id,
    quantity: 1,
    carpetMode: undefined,
    hasPetStainsOrOdor: false,
    zoneId: defaultZone.id,
    specificSectorOrAddress: '',
    editableCustomRate: null,
    clientNotes: '',
  });

  const handleSelectServiceFromCatalog = (serviceId: string) => {
    const found =
      SERVICES_CATALOG.find((s) => s.id === serviceId) ?? SERVICES_CATALOG[0];
    setQuoteSelection((prev) => ({
      ...prev,
      serviceId: found.id,
      sizeOptionId: found.sizeOptions[0].id,
      carpetMode: found.supportsCarpetMode
        ? prev.carpetMode ?? 'profundo_retiro'
        : undefined,
      hasPetStainsOrOdor: found.supportsPetAddon
        ? prev.hasPetStainsOrOdor
        : false,
      editableCustomRate: null,
    }));
  };

  const handleSelectZoneFromCoverage = (zoneId: string) => {
    setQuoteSelection((prev) => ({
      ...prev,
      zoneId,
    }));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090B0E] dark:text-[#F4F4F6] transition-colors duration-150">
      <Navbar />
      <main>
        <HeroSection />
        <ServicesCatalog
          selectedServiceId={quoteSelection.serviceId}
          onSelectServiceForQuote={handleSelectServiceFromCatalog}
        />
        <CoverageSection
          selectedZoneId={quoteSelection.zoneId}
          onSelectZoneForQuote={handleSelectZoneFromCoverage}
        />
        <BeforeAfterGallery />
        <QuoteAndBookingSection
          selection={quoteSelection}
          onChangeSelection={setQuoteSelection}
        />
        <FaqChatbot />
      </main>
      <Footer />
    </div>
  );
}
