import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  MapPin,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Truck,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { PrivateLocationPicker } from './PrivateLocationPicker';
import { OwnerAvailabilityCalendar } from './OwnerAvailabilityCalendar';
import {
  SupportedLang,
  findCityByNameOrId,
  findNeighborhood,
  getLocalizedCityName,
  getLocalizedNeighborhoodName,
} from '../../data/moroccoLocations';
import {
  PICKUP_NOTE_MAX_LENGTH,
  getPickupNotePlaceholder,
  validatePickupNote,
} from '../../utils/pickupNoteGuard';

export interface Step3ValidationIssue {
  step: 1 | 2 | 3;
  message: string;
}

export interface Step3LocationAvailabilityProps {
  cityId: string;
  neighborhoodId: string;
  exactLat: number;
  exactLng: number;
  onChangeCity: (
    cityId: string,
    cityNameEn: string,
    firstNeighborhoodId: string,
    firstNeighborhoodEn: string,
    lat: number,
    lng: number
  ) => void;
  onChangeNeighborhood: (
    neighborhoodId: string,
    neighborhoodNameEn: string,
    lat: number,
    lng: number
  ) => void;
  onChangePin: (lat: number, lng: number) => void;

  allowsDelivery: boolean;
  onToggleDelivery: (v: boolean) => void;
  allowsPickup: boolean;
  onTogglePickup: (v: boolean) => void;
  privatePickupNotes: string;
  onChangePickupNotes: (v: string) => void;

  instantBooking: boolean;
  onChangeInstantBooking: (v: boolean) => void;
  minNoticeHours: 2 | 24 | 48;
  onChangeMinNoticeHours: (v: 2 | 24 | 48) => void;
  minRentalDays: 1 | 2 | 3;
  onChangeMinRentalDays: (v: 1 | 2 | 3) => void;

  blockedDates: string[];
  onChangeBlockedDates: (dates: string[]) => void;

  depositMad: number;
  dailyPriceMad: number;
  isKycVerified: boolean;
  isEditMode: boolean;
  editRequiresReview: boolean;
  submitting: boolean;
  validationIssue: Step3ValidationIssue | null;
  onJumpToStep: (step: 1 | 2 | 3) => void;
  onBack: () => void;
}

export const Step3LocationAvailability: React.FC<Step3LocationAvailabilityProps> = ({
  cityId,
  neighborhoodId,
  exactLat,
  exactLng,
  onChangeCity,
  onChangeNeighborhood,
  onChangePin,
  allowsDelivery,
  onToggleDelivery,
  allowsPickup,
  onTogglePickup,
  privatePickupNotes,
  onChangePickupNotes,
  instantBooking,
  onChangeInstantBooking,
  minNoticeHours,
  onChangeMinNoticeHours,
  minRentalDays,
  onChangeMinRentalDays,
  blockedDates,
  onChangeBlockedDates,
  depositMad,
  dailyPriceMad,
  isKycVerified,
  isEditMode,
  editRequiresReview,
  submitting,
  validationIssue,
  onJumpToStep,
  onBack,
}) => {
  const { lang, isRtl, t, tr } = useLanguage();
  const safeLang: SupportedLang = lang === 'ar' || lang === 'fr' ? lang : 'en';

  const [rulesOpen, setRulesOpen] = useState(false);

  const selectedCity = useMemo(() => findCityByNameOrId(cityId), [cityId]);
  const selectedNeighborhood = useMemo(
    () => findNeighborhood(selectedCity, neighborhoodId),
    [selectedCity, neighborhoodId]
  );

  const cityLabel = getLocalizedCityName(selectedCity, safeLang);
  const neighborhoodLabel = getLocalizedNeighborhoodName(selectedNeighborhood, safeLang);
  const pickupNoteError = allowsPickup ? validatePickupNote(privatePickupNotes, safeLang) : null;

  const highValueNeedsKyc = !isKycVerified && (Number(depositMad) >= 1500 || Number(dailyPriceMad) >= 500);

  const handleToggleDeliverySafe = (next: boolean) => {
    if (!next && !allowsPickup) return; // At least one handover method must stay active
    onToggleDelivery(next);
  };

  const handleTogglePickupSafe = (next: boolean) => {
    if (!next && !allowsDelivery) return; // At least one handover method must stay active
    onTogglePickup(next);
  };

  const handoverSummary = useMemo(() => {
    if (allowsDelivery && allowsPickup) {
      return tr('Delivery + Pickup', 'Livraison + Retrait', 'توصيل + استلام');
    }
    if (allowsDelivery) {
      return tr('Delivery Only', 'Livraison uniquement', 'التوصيل فقط');
    }
    return tr('Self-Pickup Only', 'Retrait sur place', 'الاستلام المباشر فقط');
  }, [allowsDelivery, allowsPickup, tr]);

  return (
    <div className="space-y-5">
      {/* 1. Localized City/Neighborhood + Private Map Pin Picker */}
      <PrivateLocationPicker
        cityId={cityId}
        neighborhoodId={neighborhoodId}
        exactLat={exactLat}
        exactLng={exactLng}
        onChangeCity={onChangeCity}
        onChangeNeighborhood={onChangeNeighborhood}
        onChangePin={onChangePin}
      />

      {/* 2. Handover & Delivery Preferences */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D1017]/90 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#F97316]" />
            {t('handoverOptionsTitle') !== 'handoverOptionsTitle'
              ? t('handoverOptionsTitle')
              : tr('Handover & Delivery Options', 'Options de Remise & Livraison', 'خيارات التسليم والتوصيل')}
          </span>
          <span className="text-[10px] font-mono text-slate-400">
            {tr('Min. 1 active', 'Min. 1 actif', 'خيار واحد على الأقل')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label
            className={`rounded-2xl border p-3.5 cursor-pointer transition-all flex items-start justify-between gap-3 ${
              allowsDelivery
                ? 'border-[#E84393]/50 bg-[#E84393]/[0.06]'
                : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-white/[0.02]'
            }`}
          >
            <div className="space-y-1 text-xs">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#F97316]" />
                {tr('LOOPA Door-to-Door Delivery', 'Livraison Porte-à-Porte', 'توصيل LOOPA من الباب إلى الباب')}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {tr(
                  'Distance calculated automatically (2 MAD/km ≤ 10 km, 3 MAD/km > 10 km).',
                  'Distance calculée auto (2 MAD/km ≤ 10 km, 3 MAD/km > 10 km).',
                  'حساب المسافة تلقائياً (2 درهم/كم ≤ 10 كم، 3 درهم/كم > 10 كم).'
                )}
              </p>
            </div>
            <input
              type="checkbox"
              checked={allowsDelivery}
              onChange={(e) => handleToggleDeliverySafe(e.target.checked)}
              className="accent-[#E84393] mt-0.5 shrink-0"
            />
          </label>

          <label
            className={`rounded-2xl border p-3.5 cursor-pointer transition-all flex items-start justify-between gap-3 ${
              allowsPickup
                ? 'border-emerald-500/45 bg-emerald-500/[0.06]'
                : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-white/[0.02]'
            }`}
          >
            <div className="space-y-1 text-xs">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                {tr('Self-Pickup in Neighborhood', 'Retrait dans le Quartier', 'الاستلام الشخصي في الحي')}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {tr(
                  'Renter meets you at your neighborhood handoff point (no delivery fee).',
                  'Le locataire vous retrouve au point de remise (sans frais).',
                  'يلتقي بك المكتري في نقطة التسليم بالحي (بدون رسوم توصيل).'
                )}
              </p>
            </div>
            <input
              type="checkbox"
              checked={allowsPickup}
              onChange={(e) => handleTogglePickupSafe(e.target.checked)}
              className="accent-emerald-500 mt-0.5 shrink-0"
            />
          </label>
        </div>

        {allowsPickup && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {tr(
                  'Private Handoff Note (unlocked only after confirmed booking)',
                  'Note privée de remise (débloquée uniquement après confirmation)',
                  'ملاحظة تسليم خاصة (تظهر للمكتري فقط بعد تأكيد الحجز)'
                )}
              </label>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  privatePickupNotes.trim().length > PICKUP_NOTE_MAX_LENGTH ? 'text-rose-400' : 'text-slate-400'
                }`}
              >
                {privatePickupNotes.trim().length} / {PICKUP_NOTE_MAX_LENGTH}
              </span>
            </div>
            <input
              type="text"
              maxLength={PICKUP_NOTE_MAX_LENGTH}
              value={privatePickupNotes}
              onChange={(e) => onChangePickupNotes(e.target.value)}
              placeholder={getPickupNotePlaceholder(safeLang)}
              className={`loopa-input text-xs py-2.5 ${
                pickupNoteError ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/20' : ''
              }`}
            />
            {pickupNoteError && (
              <p role="alert" className="text-[11px] text-rose-400 flex items-center gap-1.5 font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{pickupNoteError}</span>
              </p>
            )}
          </div>
        )}
      </div>

      {/* 3. Interactive Booking Mode Selector + Optional Smart Rules */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D1017]/90 p-4 space-y-3">
        <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Zap className="w-4 h-4 text-emerald-400" />
          {t('bookingModeTitle') !== 'bookingModeTitle'
            ? t('bookingModeTitle')
            : tr('Booking Mode & Preparation Rules', 'Mode de Réservation & Règles', 'وضع الحجز وقواعد التحضير')}
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onChangeInstantBooking(true)}
            className={`text-start rounded-2xl border p-3.5 transition-all space-y-1 ${
              instantBooking
                ? 'border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.14)]'
                : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-white/[0.02] hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <span className="flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                {tr('Instant Booking (Auto-Confirm)', 'Réservation Instantanée', 'حجز فوري (تأكيد تلقائي)')}
              </span>
              {instantBooking && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {tr(
                'Verified renters can lock available dates immediately without waiting.',
                'Les locataires vérifiés réservent vos dates disponibles sans attente.',
                'يمكن للمكترين الموثقين حجز التواريخ المتاحة فوراً دون انتظار.'
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onChangeInstantBooking(false)}
            className={`text-start rounded-2xl border p-3.5 transition-all space-y-1 ${
              !instantBooking
                ? 'border-[#F97316]/60 bg-[#F97316]/10 shadow-[0_0_24px_rgba(249,115,22,0.14)]'
                : 'border-slate-200 dark:border-white/10 bg-white/60 dark:bg-white/[0.02] hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                {tr('Manual Approval (12h)', 'Approbation Manuelle (12h)', 'موافقة يدوية (12 ساعة)')}
              </span>
              {!instantBooking && <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {tr(
                'You receive a notification and have 12 hours to accept or decline each request.',
                'Vous recevez une notification et disposez de 12h pour accepter ou refuser.',
                'تتلقى إشعاراً ولديك 12 ساعة لقبول أو رفض كل طلب حجز.'
              )}
            </p>
          </button>
        </div>

        {/* Collapsible Optional Smart Rules */}
        <div className="pt-1 border-t border-slate-200/70 dark:border-white/10">
          <button
            type="button"
            onClick={() => setRulesOpen((o) => !o)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#E84393] py-1 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#E84393]" />
              {tr('Smart Preparation Rules (Optional)', 'Règles de Préparation (Optionnel)', 'قواعد التحضير الذكية (اختياري)')}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
              <span>
                {minNoticeHours === 2 ? '2h' : `${minNoticeHours}h`} • {minRentalDays}d+
              </span>
              {rulesOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </button>

          {rulesOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  <CalendarClock className="w-3 h-3 inline me-1 text-[#F97316]" />
                  {tr('Minimum Advance Notice', 'Préavis Minimum', 'الحد الأدنى للإشعار المسبق')}
                </label>
                <select
                  value={minNoticeHours}
                  onChange={(e) => onChangeMinNoticeHours(Number(e.target.value) as 2 | 24 | 48)}
                  className="loopa-input text-xs py-2"
                >
                  <option value={2}>{tr('Same day (2h notice)', 'Même jour (2h)', 'نفس اليوم (إشعار ساعتين)')}</option>
                  <option value={24}>{tr('24 hours notice', 'Préavis 24 heures', 'إشعار 24 ساعة')}</option>
                  <option value={48}>{tr('48 hours notice', 'Préavis 48 heures', 'إشعار 48 ساعة')}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  <Clock className="w-3 h-3 inline me-1 text-sky-400" />
                  {tr('Minimum Rental Duration', 'Durée Minimale', 'الحد الأدنى لمدة الكراء')}
                </label>
                <select
                  value={minRentalDays}
                  onChange={(e) => onChangeMinRentalDays(Number(e.target.value) as 1 | 2 | 3)}
                  className="loopa-input text-xs py-2"
                >
                  <option value={1}>{tr('1 day minimum', '1 jour minimum', 'يوم واحد على الأقل')}</option>
                  <option value={2}>{tr('2 days minimum', '2 jours minimum', 'يومان على الأقل')}</option>
                  <option value={3}>{tr('3 days minimum', '3 jours minimum', '3 أيام على الأقل')}</option>
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Custom Owner Availability Calendar */}
      <OwnerAvailabilityCalendar blockedDates={blockedDates} onChangeBlockedDates={onChangeBlockedDates} />

      {/* High-Value CIN Verification Notice */}
      {highValueNeedsKyc && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-300">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              {tr(
                'High-value item (Escrow ≥ 1,500 MAD or Daily ≥ 500 MAD)',
                'Article haute valeur (Caution ≥ 1 500 MAD ou Tarif ≥ 500 MAD)',
                'معدات عالية القيمة (الضمان ≥ 1500 درهم أو السعر ≥ 500 درهم)'
              )}
            </p>
            <p className="text-[11px] opacity-90">
              {tr(
                'Publishing will save your listing as Pending Verification until your Moroccan CIN is verified.',
                'La publication enregistrera l’annonce en attente de vérification CIN.',
                'سيتم حفظ الإعلان قيد التحقق حتى تقوم بتوثيق البطاقة الوطنية.'
              )}{' '}
              <Link to="/verify" className="underline font-bold text-amber-200">
                {tr('Verify CIN →', 'Vérifier CIN →', 'وثّق حسابك ←')}
              </Link>
            </p>
          </div>
        </div>
      )}

      {/* Inline Step Validation Error Banner */}
      {validationIssue && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-400"
        >
          <span className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {validationIssue.message}
          </span>
          {validationIssue.step !== 3 && (
            <button
              type="button"
              onClick={() => onJumpToStep(validationIssue.step)}
              className="rounded-full bg-rose-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-600"
            >
              {tr(`Fix Step ${validationIssue.step}`, `Corriger Étape ${validationIssue.step}`, `إصلاح الخطوة ${validationIssue.step}`)}
            </button>
          )}
        </div>
      )}

      {/* 5. Compact Pre-Publish Summary Strip */}
      <div className="rounded-2xl bg-slate-100/90 dark:bg-[#090B10]/90 border border-slate-200 dark:border-white/10 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
          <Sparkles className="w-3.5 h-3.5 text-[#E84393]" />
          {cityLabel} • {neighborhoodLabel}
        </span>
        <span className="text-slate-400">|</span>
        <span>{handoverSummary}</span>
        <span className="text-slate-400">|</span>
        <span>
          {instantBooking
            ? tr('Instant Booking', 'Réservation Instantanée', 'حجز فوري')
            : tr('Manual Approval', 'Approbation Manuelle', 'موافقة يدوية')}
        </span>
        <span className="text-slate-400">|</span>
        <span>
          {blockedDates.length}{' '}
          {blockedDates.length === 1
            ? tr('Blocked Day', 'Jour Bloqué', 'يوم محجوب')
            : tr('Blocked Days', 'Jours Bloqués', 'أيام محجوبة')}
        </span>
      </div>

      {/* 6. Polished Action Bar (True RTL/LTR Back Arrow + Locked Publish CTA) */}
      <div className="flex gap-3 pt-1">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="rounded-xl glass-pill px-5 py-3 text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#E84393] disabled:opacity-50"
        >
          <span>{isRtl ? '→' : '←'}</span>
          <span>{tr('Back', 'Retour', 'رجوع')}</span>
        </button>

        <button
          type="submit"
          disabled={submitting || Boolean(pickupNoteError)}
          className="flex-1 rounded-xl bg-loop-gradient py-3 text-sm font-bold text-white shadow-glow hover:opacity-95 disabled:opacity-55 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-opacity"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>
            {submitting
              ? tr('Publishing...', 'Publication...', 'جاري النشر...')
              : isEditMode
                ? editRequiresReview
                  ? tr('Save Edits & Resubmit', 'Enregistrer & Soumettre', 'حفظ التعديلات وإعادة الإرسال')
                  : tr('Save Changes Live', 'Enregistrer en Direct', 'حفظ التغييرات فوراً')
                : tr('Publish & Broadcast Live', 'Publier en Direct', 'نشر وبث الإعلان مباشرة')}
          </span>
        </button>
      </div>
    </div>
  );
};
