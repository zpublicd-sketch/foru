import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, LocateFixed, MapPin, Navigation, Search, Truck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';

export interface DeliveryQuote {
  distance_km: number;
  rate_per_km: number;
  tier_label: string;
  delivery_fee: number;
  approximate_zone: string;
  min_fee_applied: boolean;
  max_exceeded: boolean;
  multiplier: 1 | 2;
  message?: string;
}

export interface RenterCoords {
  lat: number;
  lng: number;
  label: string;
}

export interface DeliveryCalculatorProps {
  itemId: string;
  itemCity?: string;
  deliveryAvailable?: boolean;
  deliveryRequested: boolean;
  onToggleDelivery: (enabled: boolean) => void;
  hasFreeMembership?: boolean;
  multiplier?: 1 | 2;
  onChangeMultiplier?: (m: 1 | 2) => void;
  renterCoords: RenterCoords | null;
  onChangeCoords: (coords: RenterCoords | null) => void;
  quote: DeliveryQuote | null;
  onChangeQuote: (quote: DeliveryQuote | null) => void;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const MOROCCO_PRESET_ZONES: Array<{ label: string; frLabel: string; arLabel: string; lat: number; lng: number }> = [
  { label: 'Maarif, Casablanca', frLabel: 'Maarif, Casablanca', arLabel: 'المعاريف، الدار البيضاء', lat: 33.5865, lng: -7.6322 },
  { label: 'Anfa / Ain Diab, Casablanca', frLabel: 'Anfa / Ain Diab, Casablanca', arLabel: 'أنفا / عين الذئاب، الدار البيضاء', lat: 33.5967, lng: -7.6695 },
  { label: 'Sidi Maarouf, Casablanca', frLabel: 'Sidi Maarouf, Casablanca', arLabel: 'سيدي معروف، الدار البيضاء', lat: 33.5338, lng: -7.6481 },
  { label: 'Agdal, Rabat', frLabel: 'Agdal, Rabat', arLabel: 'أكدال، الرباط', lat: 34.0007, lng: -6.8480 },
  { label: 'Hay Riad, Rabat', frLabel: 'Hay Riad, Rabat', arLabel: 'حي الرياض، الرباط', lat: 33.9625, lng: -6.8685 },
  { label: 'Gueliz, Marrakech', frLabel: 'Guéliz, Marrakech', arLabel: 'جليز، مراكش', lat: 31.6347, lng: -8.0089 },
  { label: 'Malabata, Tangier', frLabel: 'Malabata, Tanger', arLabel: 'ملاباطا، طنجة', lat: 35.7768, lng: -5.7740 },
];

export const DeliveryCalculator: React.FC<DeliveryCalculatorProps> = ({
  itemId,
  itemCity = 'Casablanca',
  deliveryAvailable = true,
  deliveryRequested,
  onToggleDelivery,
  hasFreeMembership = false,
  multiplier = 1,
  onChangeMultiplier,
  renterCoords,
  onChangeCoords,
  quote,
  onChangeQuote,
}) => {
  const { tr } = useLanguage();
  const currencyUnit = tr('MAD', 'MAD', 'درهم');

  const [locating, setLocating] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [locError, setLocError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);

  // Fetch privacy-safe delivery quote from Edge Function (with RPC fallback)
  const fetchQuote = useCallback(
    async (coords: RenterCoords, mult: 1 | 2) => {
      if (!supabase || !itemId || !coords) return;
      setCalculating(true);
      setLocError('');

      try {
        // 1. Primary: Edge Function calling OSRM + Haversine fallback (never exposes seller coords)
        const { data: fnData, error: fnErr } = await supabase.functions.invoke('calculate-delivery-quote', {
          body: {
            item_id: itemId,
            renter_lat: coords.lat,
            renter_lng: coords.lng,
            multiplier: mult,
          },
        });

        if (!fnErr && fnData?.ok) {
          onChangeQuote({
            distance_km: Number(fnData.distance_km),
            rate_per_km: Number(fnData.rate_per_km),
            tier_label: String(fnData.tier_label || ''),
            delivery_fee: Number(fnData.delivery_fee || 0),
            approximate_zone: String(fnData.approximate_zone || itemCity),
            min_fee_applied: Boolean(fnData.min_fee_applied),
            max_exceeded: Boolean(fnData.max_exceeded),
            multiplier: mult,
            message: fnData.message,
          });
          setCalculating(false);
          return;
        }
      } catch {
        // Fall through to PostgreSQL SECURITY DEFINER RPC
      }

      try {
        // 2. Fallback: Server-side PostgreSQL RPC (never exposes seller lat/lng)
        const { data: rpcData, error: rpcErr } = await supabase.rpc('calculate_delivery_quote', {
          p_item_id: itemId,
          p_renter_lat: coords.lat,
          p_renter_lng: coords.lng,
          p_multiplier: mult,
        });

        if (rpcErr || !rpcData?.ok) {
          const rawMsg = rpcErr?.message || rpcData?.error || '';
          const isMissingRpc = rpcErr?.code === 'PGRST202' || rawMsg.includes('schema cache');
          setLocError(
            isMissingRpc
              ? tr(
                  'Delivery quote RPC not deployed yet — run supabase/migrations/010_smart_booking_group_rental.sql in Supabase SQL Editor.',
                  'RPC de livraison non déployé — exécutez 010_smart_booking_group_rental.sql dans Supabase SQL Editor.',
                  'خدمة حساب التوصيل غير مفعلة بعد — نفّذ ملف 010_smart_booking_group_rental.sql في Supabase SQL Editor.'
                )
              : rawMsg || 'Could not calculate delivery distance.'
          );
          onChangeQuote(null);
        } else {
          onChangeQuote({
            distance_km: Number(rpcData.distance_km),
            rate_per_km: Number(rpcData.rate_per_km),
            tier_label: String(rpcData.tier_label || ''),
            delivery_fee: Number(rpcData.delivery_fee || 0),
            approximate_zone: String(rpcData.approximate_zone || itemCity),
            min_fee_applied: Boolean(rpcData.min_fee_applied),
            max_exceeded: Boolean(rpcData.max_exceeded),
            multiplier: mult,
            message: rpcData.message,
          });
        }
      } catch (err) {
        setLocError(err instanceof Error ? err.message : 'Unable to compute delivery quote.');
        onChangeQuote(null);
      } finally {
        setCalculating(false);
      }
    },
    [itemId, itemCity, onChangeQuote]
  );

  useEffect(() => {
    if (deliveryRequested && renterCoords) {
      fetchQuote(renterCoords, multiplier);
    }
  }, [deliveryRequested, renterCoords, multiplier, fetchQuote]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocError(
        tr(
          'Browser geolocation is unsupported. Search your neighborhood below.',
          'Géolocalisation non prise en charge. Recherchez votre quartier ci-dessous.',
          'تحديد الموقع غير مدعوم. ابحث عن حيك أدناه.'
        )
      );
      return;
    }

    setLocating(true);
    setLocError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const coords: RenterCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          label: tr('Current GPS Location', 'Ma position GPS actuelle', 'موقعي الحالي'),
        };
        onChangeCoords(coords);
      },
      (err) => {
        setLocating(false);
        setLocError(
          err.code === 1
            ? tr(
                'Location access denied. Search your neighborhood in Morocco below.',
                'Accès à la position refusé. Recherchez votre quartier ci-dessous.',
                'تم رفض إذن الموقع. ابحث عن حيك في المغرب أدناه.'
              )
            : tr(
                'Could not pinpoint GPS location. Enter your neighborhood below.',
                'Impossible de détecter le GPS. Saisissez votre quartier ci-dessous.',
                'تعذر تحديد الموقع. أدخل اسم الحي أدناه.'
              )
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSearchAddress = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setSearching(true);
    setLocError('');
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=ma&limit=5&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('Search unavailable');
      const rows = (await res.json()) as NominatimResult[];
      setSearchResults(Array.isArray(rows) ? rows : []);
      if (!Array.isArray(rows) || rows.length === 0) {
        setLocError(
          tr(
            'No Moroccan address matched. Try a neighborhood like "Maarif Casablanca".',
            'Aucune adresse trouvée au Maroc. Essayez "Maarif Casablanca".',
            'لم يتم العثور على عنوان. جرب مثلاً "المعاريف الدار البيضاء".'
          )
        );
      }
    } catch {
      setLocError(
        tr(
          'Address lookup offline — select a quick Moroccan neighborhood below.',
          'Recherche hors ligne — choisissez un quartier ci-dessous.',
          'البحث غير متاح — اختر أحد الأحياء السريعة أدناه.'
        )
      );
    } finally {
      setSearching(false);
    }
  };

  if (!deliveryAvailable) {
    return (
      <div className="rounded-2xl p-3 bg-slate-100/70 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 text-xs text-slate-500 flex items-center gap-2">
        <Truck className="w-4 h-4 text-slate-400 shrink-0" />
        <span>
          {tr(
            'Self-pickup only for this listing.',
            'Retrait sur place uniquement pour cet article.',
            'الاستلام المباشر فقط لهذا المنتج.'
          )}
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D1017]/90 p-3.5 space-y-3 transition-all">
      {/* Main Toggle Row */}
      <label className="flex items-center justify-between cursor-pointer text-xs">
        <span className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
          <Truck className="w-4 h-4 text-[#F97316]" />
          {tr('LOOPA Door-to-Door Delivery', 'Livraison Porte-à-Porte LOOPA', 'توصيل LOOPA من الباب إلى الباب')}
        </span>
        <div className="flex items-center gap-2">
          <span
            className={`font-mono text-[11px] ${
              deliveryRequested && quote?.max_exceeded
                ? 'text-rose-500 dark:text-rose-400 font-semibold'
                : 'text-slate-400'
            }`}
          >
            {deliveryRequested && quote?.max_exceeded
              ? tr('Unavailable', 'Indisponible', 'غير متاح')
              : hasFreeMembership
                ? tr('FREE', 'GRATUIT', 'مجاني')
                : deliveryRequested && quote
                  ? `+${quote.delivery_fee} ${currencyUnit}`
                  : tr('2–3 MAD/km', '2–3 MAD/km', '2–3 درهم/كم')}
          </span>
          <input
            type="checkbox"
            checked={deliveryRequested}
            onChange={(e) => onToggleDelivery(e.target.checked)}
            className="accent-[#E84393]"
          />
        </div>
      </label>

      {deliveryRequested && (
        <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-white/10 text-xs">
          {/* Multiplier Selector (One-Way vs Round-Trip) */}
          {onChangeMultiplier && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/70 dark:bg-[#090B10] p-1 border border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => onChangeMultiplier(1)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                  multiplier === 1
                    ? 'bg-loop-gradient text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tr('One-way Delivery (1×)', 'Aller simple (1×)', 'توصيل ذهاب فقط (1×)')}
              </button>
              <button
                type="button"
                onClick={() => onChangeMultiplier(2)}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                  multiplier === 2
                    ? 'bg-loop-gradient text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tr('Round-Trip (2×)', 'Aller-retour (2×)', 'ذهاب وإياب (2×)')}
              </button>
            </div>
          )}

          {/* Location Picker Controls */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={locating}
              onClick={handleUseCurrentLocation}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-[#090B10] border border-slate-200 dark:border-white/15 hover:border-[#E84393] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white transition-colors"
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E84393]" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5 text-[#E84393]" />
              )}
              {locating
                ? tr('Detecting GPS...', 'Détection GPS...', 'جاري تحديد الموقع...')
                : tr('Use My Current Location', 'Utiliser ma position actuelle', 'استخدام موقعي الحالي')}
            </button>

            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearchAddress();
                    }
                  }}
                  placeholder={tr(
                    'Search neighborhood / address in Morocco...',
                    'Chercher un quartier / adresse au Maroc...',
                    'ابحث عن الحي أو العنوان في المغرب...'
                  )}
                  className="loopa-input ps-9 pe-3 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                disabled={searching || !searchQuery.trim()}
                onClick={() => handleSearchAddress()}
                className="rounded-2xl bg-[#171A23] text-white border border-white/15 px-3.5 py-2 text-[11px] font-bold hover:border-[#E84393] disabled:opacity-45 transition-colors"
              >
                {searching ? '...' : tr('Find', 'Chercher', 'بحث')}
              </button>
            </div>

            {/* Nominatim Search Results */}
            {searchResults.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#090B10] divide-y divide-slate-200/70 dark:divide-white/10 max-h-40 overflow-y-auto">
                {searchResults.map((res) => (
                  <button
                    key={res.place_id}
                    type="button"
                    onClick={() => {
                      onChangeCoords({
                        lat: Number(res.lat),
                        lng: Number(res.lon),
                        label: res.display_name.split(',').slice(0, 2).join(',').trim(),
                      });
                      setSearchResults([]);
                    }}
                    className="w-full text-start px-3 py-2 text-[11px] hover:bg-[#E84393]/10 flex items-start gap-2"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#F97316] shrink-0 mt-0.5" />
                    <span className="text-slate-700 dark:text-slate-200 line-clamp-2">{res.display_name}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Quick Neighborhood Chips */}
            <div className="flex flex-wrap gap-1.5">
              {MOROCCO_PRESET_ZONES.map((z) => {
                const zoneLabel = tr(z.label, z.frLabel, z.arLabel);
                const selected = renterCoords?.label === zoneLabel || renterCoords?.label === z.label;
                return (
                  <button
                    key={z.label}
                    type="button"
                    onClick={() => {
                      onChangeCoords({ lat: z.lat, lng: z.lng, label: zoneLabel });
                      setSearchResults([]);
                    }}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-medium border transition-colors ${
                      selected
                        ? 'bg-[#E84393]/15 border-[#E84393]/50 text-[#E84393]'
                        : 'bg-white/60 dark:bg-white/[0.04] border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-[#E84393]/50 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    {zoneLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {locError && (
            <p className="text-[11px] text-amber-400 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{locError}</span>
            </p>
          )}

          {calculating && (
            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F97316]" />
              {tr('Calculating driving distance...', 'Calcul de la distance routière...', 'جاري حساب مسافة التوصيل...')}
            </div>
          )}

          {/* Transparent Calculation Breakdown Box */}
          {!calculating && quote && (
            <div className="rounded-xl bg-white/90 dark:bg-[#090B10]/90 border border-slate-200 dark:border-white/10 p-3 space-y-2">
              {quote.max_exceeded ? (
                <div className="text-rose-400 text-xs space-y-1">
                  <div className="flex items-center justify-between font-mono font-bold">
                    <span className="flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5" /> {quote.distance_km.toFixed(1)} km
                    </span>
                    <span className="rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px]">
                      &gt; 50 km
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {tr(
                      'Outside 50 km local delivery zone — uncheck delivery above for self-pickup or choose a closer location.',
                      'Hors zone locale de 50 km — décochez la livraison ci-dessus pour le retrait sur place ou choisissez un lieu plus proche.',
                      'خارج نطاق التوصيل المحلي (50 كم) — ألغِ تحديد التوصيل أعلاه للاستلام المباشر أو اختر موقعاً أقرب.'
                    )}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-semibold">
                      <Navigation className="w-3.5 h-3.5 text-[#F97316]" />
                      <span className="font-mono font-bold">{quote.distance_km.toFixed(1)} km</span>
                      <span className="text-[11px] font-normal text-slate-400">
                        ({quote.approximate_zone} → {renterCoords?.label || tr('You', 'Vous', 'أنت')})
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold border ${
                        quote.distance_km <= 10
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                          : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                      }`}
                    >
                      {quote.distance_km <= 10
                        ? tr('≤ 10 km Rate: 2 MAD/km', '≤ 10 km : 2 MAD/km', '≤ 10 كم: 2 درهم/كم')
                        : tr('> 10 km Rate: 3 MAD/km', '> 10 km : 3 MAD/km', '> 10 كم: 3 درهم/كم')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-white/10 text-[11px] font-mono">
                    <span className="text-slate-600 dark:text-slate-300" dir="ltr">
                      {quote.distance_km.toFixed(1)} km × {quote.rate_per_km} MAD/km
                      {quote.multiplier > 1 ? ` × ${quote.multiplier}` : ''} ={' '}
                      <strong className="text-slate-900 dark:text-white">
                        {hasFreeMembership ? `0 ${currencyUnit}` : `${quote.delivery_fee} ${currencyUnit}`}
                      </strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {quote.min_fee_applied && !hasFreeMembership && (
                        <span className="rounded-full bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10px] text-sky-400">
                          {tr('Minimum fee applied', 'Tarif minimum appliqué', 'تم تطبيق الحد الأدنى')}
                        </span>
                      )}
                      {hasFreeMembership && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" /> {tr('Membership Free', 'Gratuit Membre', 'مجاني للعضوية')}
                        </span>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
