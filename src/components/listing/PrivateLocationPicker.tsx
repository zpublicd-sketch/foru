import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Compass, Loader2, LocateFixed, Lock, MapPin, ShieldCheck } from 'lucide-react';
import { ModernSelect } from '../ui/ModernSelect';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  MOROCCO_LOCATIONS,
  SupportedLang,
  findCityByNameOrId,
  findNeighborhood,
  getLocalizedCityName,
  getLocalizedNeighborhoodName,
} from '../../data/moroccoLocations';

export interface PrivateLocationPickerProps {
  cityId: string;
  neighborhoodId: string;
  exactLat: number;
  exactLng: number;
  onChangeCity: (cityId: string, cityNameEn: string, firstNeighborhoodId: string, firstNeighborhoodEn: string, lat: number, lng: number) => void;
  onChangeNeighborhood: (neighborhoodId: string, neighborhoodNameEn: string, lat: number, lng: number) => void;
  onChangePin: (lat: number, lng: number) => void;
}

const MOROCCO_BOUNDS = {
  minLat: 21.0,
  maxLat: 36.0,
  minLng: -17.1,
  maxLng: -0.9,
};

function isInsideMorocco(lat: number, lng: number): boolean {
  return (
    lat >= MOROCCO_BOUNDS.minLat &&
    lat <= MOROCCO_BOUNDS.maxLat &&
    lng >= MOROCCO_BOUNDS.minLng &&
    lng <= MOROCCO_BOUNDS.maxLng
  );
}

export const PrivateLocationPicker: React.FC<PrivateLocationPickerProps> = ({
  cityId,
  neighborhoodId,
  exactLat,
  exactLng,
  onChangeCity,
  onChangeNeighborhood,
  onChangePin,
}) => {
  const { lang, tr } = useLanguage();
  const { isDark } = useTheme();
  const safeLang: SupportedLang = lang === 'ar' || lang === 'fr' ? lang : 'en';

  const selectedCity = useMemo(() => findCityByNameOrId(cityId), [cityId]);
  const selectedNeighborhood = useMemo(
    () => findNeighborhood(selectedCity, neighborhoodId),
    [selectedCity, neighborhoodId]
  );

  const [mapExpanded, setMapExpanded] = useState(true);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangePinRef = useRef(onChangePin);
  onChangePinRef.current = onChangePin;

  const cityOptions = useMemo(
    () =>
      MOROCCO_LOCATIONS.map((c) => ({
        value: c.id,
        label: getLocalizedCityName(c, safeLang),
      })),
    [safeLang]
  );

  const neighborhoodOptions = useMemo(
    () =>
      selectedCity.neighborhoods.map((n) => ({
        value: n.id,
        label: getLocalizedNeighborhoodName(n, safeLang),
      })),
    [selectedCity, safeLang]
  );

  // Initialize Leaflet interactive pin picker
  useEffect(() => {
    if (!mapExpanded || !mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [exactLat, exactLng],
      zoom: 14,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: 'loopa-owner-pin-wrapper',
      html: `<div style="width:28px;height:28px;border-radius:9999px;background:linear-gradient(135deg,#E84393 0%,#F97316 100%);border:3px solid #ffffff;box-shadow:0 6px 20px rgba(232,67,147,0.65);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#fff;"></div></div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const marker = L.marker([exactLat, exactLng], {
      icon: pinIcon,
      draggable: true,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      if (isInsideMorocco(pos.lat, pos.lng)) {
        setGpsError('');
        onChangePinRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      } else {
        setGpsError(
          tr(
            'Pin must stay within Morocco.',
            'Le marqueur doit rester au Maroc.',
            'يجب أن يبقى الموقع داخل حدود المغرب.'
          )
        );
        marker.setLatLng([exactLat, exactLng]);
      }
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      if (isInsideMorocco(lat, lng)) {
        setGpsError('');
        marker.setLatLng([lat, lng]);
        onChangePinRef.current(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      }
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [mapExpanded]);

  // Sync map & marker when neighborhood/GPS updates exactLat/exactLng
  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.setLatLng([exactLat, exactLng]);
    }
    if (mapRef.current) {
      mapRef.current.panTo([exactLat, exactLng], { animate: true, duration: 0.4 });
    }
  }, [exactLat, exactLng]);

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setGpsError(
        tr(
          'Browser GPS unavailable — drag the pin directly on the map.',
          'GPS indisponible — déplacez le marqueur sur la carte.',
          'نظام GPS غير متاح — اسحب المؤشر مباشرة على الخريطة.'
        )
      );
      return;
    }
    setLocating(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        if (!isInsideMorocco(lat, lng)) {
          setGpsError(
            tr(
              'Detected GPS is outside Morocco. Drag the pin to your Moroccan pickup spot.',
              'Position hors du Maroc. Placez le marqueur manuellement au Maroc.',
              'الموقع المكتشف خارج المغرب. حرّك المؤشر يدوياً إلى مكان التسليم.'
            )
          );
          return;
        }
        onChangePin(lat, lng);
      },
      () => {
        setLocating(false);
        setGpsError(
          tr(
            'GPS permission denied — tap or drag the pin on the map.',
            'Accès GPS refusé — touchez ou déplacez le marqueur.',
            'تم رفض إذن الموقع — اضغط أو اسحب المؤشر على الخريطة.'
          )
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-4">
      {/* Localized City & Neighborhood Selects */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1.5 text-slate-800 dark:text-slate-200">
            {tr('City', 'Ville', 'المدينة')}
          </label>
          <ModernSelect
            value={selectedCity.id}
            onChange={(e: any) => {
              const nextCity = findCityByNameOrId(e.target.value);
              const firstN = nextCity.neighborhoods[0];
              onChangeCity(
                nextCity.id,
                nextCity.name_en,
                firstN.id,
                firstN.name_en,
                firstN.center_lat,
                firstN.center_lng
              );
            }}
            icon={MapPin}
            ariaLabel={tr('City', 'Ville', 'المدينة')}
            searchPlaceholder={tr('Search city...', 'Chercher une ville...', 'ابحث عن مدينة...')}
            options={cityOptions}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5 text-slate-800 dark:text-slate-200">
            {tr('Neighborhood', 'Quartier', 'الحي')}
          </label>
          <ModernSelect
            value={selectedNeighborhood.id}
            onChange={(e: any) => {
              const nextN = findNeighborhood(selectedCity, e.target.value);
              onChangeNeighborhood(nextN.id, nextN.name_en, nextN.center_lat, nextN.center_lng);
            }}
            icon={Compass}
            ariaLabel={tr('Neighborhood', 'Quartier', 'الحي')}
            searchPlaceholder={tr('Search neighborhood...', 'Chercher un quartier...', 'ابحث عن حي...')}
            options={neighborhoodOptions}
          />
        </div>
      </div>

      {/* Private Map Pin Picker + GPS Capture */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/90 dark:bg-[#0D1017]/90 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold flex items-center gap-1.5 text-slate-900 dark:text-white">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              {tr('Private Pickup Pin (For Delivery Calculation)', 'Point de Remise Privé (Calcul Livraison)', 'موقع التسليم الخاص (لحساب مسافة التوصيل)')}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {tr(
                'Drag the pin or tap on the map to set your exact pickup spot.',
                'Déplacez le marqueur ou touchez la carte pour définir votre point exact.',
                'اسحب المؤشر أو اضغط على الخريطة لتحديد نقطة التسليم بدقة.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={locating}
              onClick={handleUseCurrentGps}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-[#131722] border border-slate-200 dark:border-white/15 hover:border-[#E84393] px-3 py-1.5 text-[11px] font-bold text-slate-800 dark:text-white transition-colors"
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E84393]" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5 text-[#E84393]" />
              )}
              {locating
                ? tr('Locating...', 'Détection...', 'جاري التحديد...')
                : tr('Use My Current Location', 'Ma Position GPS', 'استخدام موقعي الحالي')}
            </button>

            <button
              type="button"
              onClick={() => setMapExpanded((v) => !v)}
              className="rounded-xl glass-pill px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300"
            >
              {mapExpanded ? tr('Hide Map', 'Masquer', 'إخفاء الخريطة') : tr('Show Map', 'Afficher', 'إظهار الخريطة')}
            </button>
          </div>
        </div>

        {mapExpanded && (
          <div
            className={`loopa-leaflet-shell relative h-52 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 ${
              isDark ? 'loopa-map-dark' : 'loopa-map-light'
            }`}
          >
            <div ref={mapContainerRef} className="w-full h-full" />
            <div
              dir="ltr"
              className="absolute bottom-2 start-2 z-[400] rounded-full bg-[#090B10]/85 backdrop-blur-md border border-white/15 px-2.5 py-0.5 text-[10px] font-mono text-slate-200 pointer-events-none"
            >
              {exactLat.toFixed(4)}, {exactLng.toFixed(4)}
            </div>
          </div>
        )}

        {gpsError && <p className="text-[11px] text-amber-400 font-medium">{gpsError}</p>}

        {/* Mandatory Privacy Shield Banner */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-start gap-2.5 text-[11px] text-emerald-700 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {tr(
              'Your exact pin stays strictly private. Renters only see your neighborhood (~500m approximate zone) and the calculated delivery cost until a booking is confirmed.',
              'Votre point exact reste strictement privé. Les locataires voient uniquement votre quartier (~500m) et les frais de livraison jusqu’à la confirmation.',
              'يبقى موقعك الدقيق سرياً تماماً. يرى المكترون الحي فقط (نطاق تقريبي ~500 متر) وتكلفة التوصيل المحسوبة حتى يتم تأكيد الحجز.'
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
