import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Loader2 } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { CATEGORIES, MOROCCAN_CITIES, getCityCoordinates, getCityDisplayName } from '../../utils/loopaLogic';

const CASABLANCA_CENTER = [33.5731, -7.5898];
const DEFAULT_ZOOM = 12;

const NEIGHBORHOOD_COORDS = {
  // Casablanca
  maarif: [33.5844, -7.6327],
  anfa: [33.5919, -7.6615],
  gauthier: [33.5897, -7.6248],
  'ain diab': [33.5965, -7.6745],
  bourgogne: [33.5989, -7.6382],
  'twin center': [33.5867, -7.6321],
  'sidi maarouf': [33.5326, -7.6416],
  racine: [33.5891, -7.6382],
  'sidi othmane': [33.5539, -7.5622],
  'hay hassani': [33.5558, -7.6656],
  habous: [33.5784, -7.6054],
  oasis: [33.5625, -7.6311],
  california: [33.5482, -7.6258],
  '2 mars': [33.5745, -7.6132],
  'derb sultan': [33.5758, -7.6031],
  belvedere: [33.5914, -7.5947],
  sbata: [33.5453, -7.5529],
  bernoussi: [33.6114, -7.5082],
  'ain sebaa': [33.6122, -7.5356],
  'sidi moumen': [33.5886, -7.5236],
  oulfa: [33.5535, -7.6742],
  bouskoura: [33.4489, -7.6486],
  'dar bouazza': [33.5249, -7.8226],
  'mers sultan': [33.5818, -7.6097],
  'c.i.l': [33.5681, -7.6494],
  palmier: [33.5809, -7.6248],
  // Rabat / Sale / Temara
  agdal: [34.0007, -6.848],
  hassan: [34.0229, -6.8266],
  'hay riad': [33.9625, -6.8685],
  souissi: [33.9781, -6.8292],
  ocean: [34.0226, -6.8492],
  'hay nahda': [33.9806, -6.8228],
  harhoura: [33.9372, -6.9422],
  'sala al jadida': [33.9985, -6.7376],
  // Marrakech
  gueliz: [31.6347, -8.0089],
  hivernage: [31.6225, -8.0061],
  medina: [31.6295, -7.9811],
  palmeraie: [31.6708, -7.9589],
  targa: [31.6461, -8.0462],
  'sidi ghanem': [31.6756, -8.0274],
  // Tangier / North
  malabata: [35.7768, -5.774],
  'centre ville': [35.7806, -5.8136],
  iberia: [35.7834, -5.8211],
  marshan: [35.7903, -5.8224],
  boukhalef: [35.7364, -5.8938],
  'val fleuri': [35.7685, -5.8068],
  martil: [35.6166, -5.2752],
  mdiq: [35.6858, -5.3253],
  'ras el ma': [35.1699, -5.2572],
  // Fes
  'ville nouvelle': [34.0331, -5.0003],
  narjiss: [34.0082, -4.9835],
  'route immouzer': [33.9978, -5.0056],
  'fes el bali': [34.0617, -4.9778],
  // Agadir & Coast
  talborjt: [30.4222, -9.5936],
  founty: [30.4024, -9.5964],
  sonaba: [30.4046, -9.5912],
  marina: [30.4296, -9.6122],
  taghazout: [30.5426, -9.7112],
  'sidi bouzid': [33.2292, -8.5453],
  mazagan: [33.2446, -8.4426],
  // Meknes
  hamria: [33.8967, -5.5446],
  marjane: [33.8732, -5.5349],
  zitoune: [33.8686, -5.5582],
  // Kenitra
  mehdia: [34.2535, -6.6634],
  'ouled oujih': [34.2543, -6.6004],
};

function hashSeed(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return h;
}

function resolveItemCoordinates(item, seenCoords) {
  const rawLat = Number(item?.latitude);
  const rawLng = Number(item?.longitude);
  const isUntouchedDefault =
    Math.abs(rawLat - 33.5883) < 0.0002 && Math.abs(rawLng - -7.6324) < 0.0002;
  const hasExplicitCoords =
    Number.isFinite(rawLat) &&
    Number.isFinite(rawLng) &&
    (rawLat !== 0 || rawLng !== 0) &&
    !isUntouchedDefault;

  let base = null;
  if (hasExplicitCoords) {
    base = [rawLat, rawLng];
  } else {
    const nKey = String(item?.neighborhood || '').trim().toLowerCase();
    if (nKey && NEIGHBORHOOD_COORDS[nKey]) {
      base = [...NEIGHBORHOOD_COORDS[nKey]];
    } else if (item?.city) {
      const cityCoords = getCityCoordinates(item.city, item.neighborhood);
      base = [cityCoords.lat, cityCoords.lng];
    } else {
      base = [...CASABLANCA_CENTER];
    }
  }

  // Deterministic tiny offset so pins in the same neighborhood never overlap completely
  const coordKey = `${base[0].toFixed(4)},${base[1].toFixed(4)}`;
  const count = seenCoords.get(coordKey) || 0;
  seenCoords.set(coordKey, count + 1);

  if (count > 0) {
    const h = Math.abs(hashSeed(String(item?.id || count)));
    const angle = ((count * 137.5 + (h % 60)) * Math.PI) / 180;
    const dist = 0.0022 + count * 0.0012;
    base = [base[0] + Math.sin(angle) * dist, base[1] + Math.cos(angle) * dist];
  }

  return base;
}

export function LoopaLeafletMap({
  items = [],
  selectedPinId = null,
  onSelectPin,
  activeCity = 'All',
}) {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const { lang, isRtl, tr } = useLanguage();
  const { addToast } = useToast();

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const userLayerRef = useRef(null);
  const markerByIdRef = useRef(new Map());
  const onSelectPinRef = useRef(onSelectPin);
  onSelectPinRef.current = onSelectPin;

  const [locating, setLocating] = useState(false);

  const itemsWithCoords = useMemo(() => {
    const seen = new Map();
    return (items || []).map((item) => ({
      item,
      coords: resolveItemCoordinates(item, seen),
    }));
  }, [items]);

  // Initialize Leaflet Map once cleanly
  useEffect(() => {
    if (!mapContainerRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      center: CASABLANCA_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
      attributionControl: true,
    });

    const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    let switchedFallback = false;
    osmLayer.on('tileerror', () => {
      if (switchedFallback) return;
      switchedFallback = true;
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        maxZoom: 19,
      }).addTo(map);
    });

    const markersLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    markersLayerRef.current = markersLayer;
    userLayerRef.current = userLayer;

    const refreshTimers = [
      window.setTimeout(() => map.invalidateSize({ animate: false }), 60),
      window.setTimeout(() => map.invalidateSize({ animate: false }), 220),
      window.setTimeout(() => map.invalidateSize({ animate: false }), 500),
    ];

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      ro.observe(mapContainerRef.current);
    }

    return () => {
      refreshTimers.forEach((id) => window.clearTimeout(id));
      ro?.disconnect();
      markerByIdRef.current.clear();
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  // Re-sync Leaflet viewport dimensions cleanly when toggling Dark / Light theme
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return undefined;
    const id = window.requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    return () => window.cancelAnimationFrame(id);
  }, [isDark]);

  // Fly to selected city filter when user changes city dropdown
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (activeCity && activeCity !== 'All') {
      const cityObj = MOROCCAN_CITIES.find((c) => c.name === activeCity);
      if (cityObj) {
        map.flyTo([cityObj.lat, cityObj.lng], 12, { duration: 0.75 });
      }
    } else {
      map.flyTo(CASABLANCA_CENTER, DEFAULT_ZOOM, { duration: 0.75 });
    }
  }, [activeCity]);

  // Render & sync MAD price pins and popups
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerByIdRef.current.clear();

    const currencyUnit = tr('MAD', 'MAD', 'درهم');

    itemsWithCoords.forEach(({ item, coords }) => {
      const isSelected = selectedPinId === item.id;
      const pinHtml = `
        <div class="loopa-price-pin ${isSelected ? 'is-selected' : ''}" dir="ltr">
          <span>${Number(item.daily_price_mad || 0)}</span>
          <span class="loopa-pin-cur">${currencyUnit}</span>
        </div>
      `;

      const icon = L.divIcon({
        className: 'loopa-price-marker-wrapper',
        html: pinHtml,
        iconSize: [84, 30],
        iconAnchor: [42, 15],
        popupAnchor: [0, -14],
      });

      const marker = L.marker(coords, {
        icon,
        zIndexOffset: isSelected ? 600 : 100,
      });

      const catObj = CATEGORIES.find((c) => c.id === item.category);
      const categoryLabel = catObj
        ? lang === 'fr'
          ? catObj.frLabel
          : lang === 'ar'
            ? catObj.arLabel
            : catObj.label
        : item.category;

      const photoSrc =
        (Array.isArray(item.photos) && item.photos[0]) ||
        'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=400&q=70';

      // Build popup DOM safely (XSS-safe textContent + React Router navigation)
      const popupEl = document.createElement('div');
      popupEl.className = 'loopa-popup-card';
      popupEl.dir = isRtl ? 'rtl' : 'ltr';

      const topRow = document.createElement('div');
      topRow.className = 'loopa-popup-top';

      const thumb = document.createElement('img');
      thumb.src = photoSrc;
      thumb.alt = item.title || 'LOOPA item';
      thumb.className = 'loopa-popup-img';
      topRow.appendChild(thumb);

      const meta = document.createElement('div');
      meta.className = 'loopa-popup-meta';

      const catBadge = document.createElement('div');
      catBadge.className = 'loopa-popup-cat';
      catBadge.textContent = categoryLabel || '';
      meta.appendChild(catBadge);

      const titleEl = document.createElement('div');
      titleEl.className = 'loopa-popup-title';
      titleEl.textContent = item.title || '';
      meta.appendChild(titleEl);

      const locEl = document.createElement('div');
      locEl.className = 'loopa-popup-loc';
      locEl.textContent = [getCityDisplayName(item.city, lang), item.neighborhood].filter(Boolean).join(' • ');
      meta.appendChild(locEl);

      topRow.appendChild(meta);
      popupEl.appendChild(topRow);

      const footer = document.createElement('div');
      footer.className = 'loopa-popup-footer';

      const priceWrap = document.createElement('div');
      priceWrap.className = 'loopa-popup-price-wrap';

      const priceEl = document.createElement('span');
      priceEl.className = 'loopa-popup-price';
      priceEl.textContent = `${item.daily_price_mad} ${currencyUnit}${tr('/d', '/j', '/يوم')}`;
      priceWrap.appendChild(priceEl);

      const availEl = document.createElement('span');
      availEl.className = 'loopa-popup-avail';
      availEl.textContent = tr('Available', 'Disponible', 'متاح');
      priceWrap.appendChild(availEl);

      footer.appendChild(priceWrap);

      const ctaBtn = document.createElement('button');
      ctaBtn.type = 'button';
      ctaBtn.className = 'loopa-popup-btn';
      ctaBtn.textContent = tr('Inspect & Book', 'Voir & Réserver', 'معاينة وحجز');
      ctaBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        navigate(`/items/${item.id}`);
      });
      footer.appendChild(ctaBtn);

      popupEl.appendChild(footer);

      marker.bindPopup(popupEl, {
        className: 'loopa-leaflet-popup',
        maxWidth: 270,
        minWidth: 235,
        closeButton: true,
      });

      marker.on('click', () => {
        onSelectPinRef.current?.(item.id);
      });

      marker.addTo(layer);
      markerByIdRef.current.set(item.id, marker);
    });
  }, [itemsWithCoords, selectedPinId, lang, isRtl, tr, navigate]);

  const handleLocateMe = () => {
    const map = mapInstanceRef.current;
    const userLayer = userLayerRef.current;
    if (!map) return;

    if (!navigator.geolocation) {
      map.flyTo(CASABLANCA_CENTER, DEFAULT_ZOOM, { duration: 0.8 });
      addToast({
        title: tr(
          'Geolocation unsupported — centered on Casablanca',
          'Géolocalisation indisponible — centré sur Casablanca',
          'الموقع غير مدعوم — التمركز على الدار البيضاء'
        ),
        type: 'info',
      });
      return;
    }

    const onGeoSuccess = (pos) => {
      setLocating(false);
      const coords = [pos.coords.latitude, pos.coords.longitude];
      map.flyTo(coords, 13, { duration: 0.9 });
      if (userLayer) {
        userLayer.clearLayers();
        L.marker(coords, {
          icon: L.divIcon({
            className: 'loopa-user-marker-wrapper',
            html: '<div class="loopa-user-pulse"></div>',
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
          interactive: true,
        })
          .bindTooltip(tr('You are here', 'Votre position', 'موقعك الحالي'))
          .addTo(userLayer);
      }
    };

    const onGeoFallback = (err) => {
      setLocating(false);
      const fallbackCityObj =
        activeCity && activeCity !== 'All'
          ? MOROCCAN_CITIES.find((c) => c.name === activeCity)
          : null;
      const targetCoords = fallbackCityObj
        ? [fallbackCityObj.lat, fallbackCityObj.lng]
        : CASABLANCA_CENTER;
      const targetName = fallbackCityObj
        ? getCityDisplayName(fallbackCityObj, lang)
        : tr('Casablanca', 'Casablanca', 'الدار البيضاء');

      map.flyTo(targetCoords, DEFAULT_ZOOM, { duration: 0.8 });

      const isDenied = err?.code === 1;
      addToast({
        title: isDenied
          ? tr(
              `Location permission denied — centered on ${targetName}`,
              `Autorisation refusée — centré sur ${targetName}`,
              `تم رفض إذن الموقع — التمركز على ${targetName}`
            )
          : tr(
              `Device location unavailable — centered on ${targetName}`,
              `Position appareil indisponible — centré sur ${targetName}`,
              `تعذر تحديد موقع الجهاز — التمركز على ${targetName}`
            ),
        description: tr(
          'Enable Location Services in your browser/OS or pick a Moroccan city from the filter.',
          'Activez la localisation dans votre navigateur ou choisissez une ville dans le filtre.',
          'فعّل خدمة الموقع في المتصفح أو اختر المدينة مباشرة من القائمة.'
        ),
        type: 'info',
      });
    };

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      onGeoSuccess,
      (err) => {
        // Retry once with cached/network location before falling back if OS GPS timed out
        if (err?.code === 2 || err?.code === 3) {
          navigator.geolocation.getCurrentPosition(onGeoSuccess, onGeoFallback, {
            enableHighAccuracy: false,
            maximumAge: Infinity,
            timeout: 5000,
          });
        } else {
          onGeoFallback(err);
        }
      },
      { enableHighAccuracy: false, maximumAge: 60000, timeout: 8000 }
    );
  };

  return (
    <div
      className={`relative flex-1 min-h-[260px] sm:min-h-[300px] lg:min-h-[340px] my-3 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 loopa-leaflet-shell ${
        isDark ? 'loopa-map-dark' : 'loopa-map-light'
      }`}
    >
      {/* Keep map container className static so React theme switches never strip Leaflet's .leaflet-container classes */}
      <div
        ref={mapContainerRef}
        dir="ltr"
        className="absolute inset-0 w-full h-full"
      />

      {/* Subtle Floating Locate Me Button (always right-3 so it never collides with top-left zoom controls in RTL) */}
      <button
        type="button"
        onClick={handleLocateMe}
        disabled={locating}
        title={tr('Locate Me', 'Me localiser', 'تحديد موقعي')}
        aria-label={tr('Locate Me', 'Me localiser', 'تحديد موقعي')}
        className="absolute top-3 right-3 z-[25] inline-flex items-center gap-1.5 rounded-full bg-white/95 dark:bg-[#11141D]/90 backdrop-blur-md border border-slate-200 dark:border-white/15 px-3 py-1.5 text-[11px] font-bold text-slate-800 dark:text-white shadow-md hover:border-[#E84393] transition-colors disabled:opacity-60"
      >
        {locating ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E84393]" />
        ) : (
          <LocateFixed className="w-3.5 h-3.5 text-[#E84393]" />
        )}
        <span>{tr('Locate Me', 'Me localiser', 'تحديد موقعي')}</span>
      </button>
    </div>
  );
}
