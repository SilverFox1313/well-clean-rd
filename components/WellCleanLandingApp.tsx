'use client';

import { useCallback, useState } from 'react';
import { COVERAGE_ZONES, SERVICES_CATALOG } from '@/data/wellclean-config';
import type { BookingSlotSelection, QuoteSelection } from '@/types/wellclean';
import Navbar from '@/components/Navbar';
import HeroSection from '@/components/HeroSection';
import BeforeAfterSection, {
  type QuickQuotePayload,
} from '@/components/BeforeAfterSection';
import TestimonialsSection from '@/components/TestimonialsSection';
import CoverageSection from '@/components/CoverageSection';
import QuoteAndBookingSection from '@/components/QuoteAndBookingSection';
import FaqChatbot from '@/components/FaqChatbot';
import Footer from '@/components/Footer';
import OnboardingTour from '@/components/OnboardingTour';

export interface UserBookingDraft extends BookingSlotSelection {
  dayLabel?: string;
}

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

  const [userBookingDraft, setUserBookingDraft] = useState<UserBookingDraft>({
    dateIso: '',
    dayLabel: undefined,
    timeSlotId: null,
    timeLabel: null,
  });

  const [tourOpen, setTourOpen] = useState(false);

  const handleOpenTour = useCallback(() => {
    setTourOpen(true);
  }, []);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
  }, []);

  const handleApplyQuickQuote = (payload: QuickQuotePayload) => {
    const found =
      SERVICES_CATALOG.find((s) => s.id === payload.serviceId) ??
      SERVICES_CATALOG[0];
    const validSize =
      found.sizeOptions.find((opt) => opt.id === payload.sizeOptionId) ??
      found.sizeOptions[0];
    const maxQty = validSize.maxQuantity ?? found.maxQuantity ?? 20;
    const safeQuantity = Math.max(
      1,
      Math.min(maxQty, Math.floor(Number(payload.quantity) || 1))
    );

    setQuoteSelection((prev) => ({
      ...prev,
      serviceId: found.id,
      sizeOptionId: validSize.id,
      quantity: safeQuantity,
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
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#06090c] dark:text-slate-100 transition-colors duration-150">
      <Navbar />
      <main>
        <HeroSection />
        <BeforeAfterSection
          selectedZoneId={quoteSelection.zoneId}
          quoteSelection={quoteSelection}
          userBookingDraft={userBookingDraft}
          onApplyQuickQuote={handleApplyQuickQuote}
        />
        <TestimonialsSection />
        <CoverageSection
          selectedZoneId={quoteSelection.zoneId}
          onSelectZoneForQuote={handleSelectZoneFromCoverage}
        />
        <QuoteAndBookingSection
          selection={quoteSelection}
          onChangeSelection={setQuoteSelection}
          onUserBookingChange={setUserBookingDraft}
        />
        <FaqChatbot onOpenTour={handleOpenTour} isTourOpen={tourOpen} />
      </main>
      <Footer />
      <OnboardingTour
        isOpen={tourOpen}
        onRequestAutoOpen={handleOpenTour}
        onClose={handleCloseTour}
      />
    </div>
  );
}
