import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, Link2, LocateFixed, MapPin, Navigation } from 'lucide-react';
import { ARBITER_SHOP_COORDS, formatDistance, haversineDistanceMeters, requestCurrentPosition } from '@/lib/geofence';
import { googleMapsPinUrl, isShortGoogleMapsLink, parseGoogleMapsCoords } from '@/lib/googleMaps';
import { cn } from '@/lib/utils';

export interface AddressPinPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange: (coords: { latitude: number; longitude: number }) => void;
}

const STREET_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const SATELLITE_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

const SHOP_ICON = L.divIcon({
  className: 'arbiter-shop-marker',
  html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#0a3c20;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.3);color:#fff;font-size:12px;font-weight:800;">A</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const DELIVERY_PIN_ICON = L.divIcon({
  className: 'arbiter-delivery-marker',
  html: `<div style="position:relative;width:32px;height:40px;display:flex;align-items:flex-start;justify-content:center;">
    <svg width="32" height="40" viewBox="0 0 32 40" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,.35));">
      <path d="M16 0C7.163 0 0 7.163 0 16c0 11.4 16 24 16 24s16-12.6 16-24C32 7.163 24.837 0 16 0z" fill="#009245"/>
      <path d="M16 1.5C7.992 1.5 1.5 7.992 1.5 16c0 10.1 14.5 21.8 14.5 21.8S30.5 26.1 30.5 16C30.5 7.992 24.008 1.5 16 1.5z" stroke="#ffffff" stroke-width="2"/>
      <circle cx="16" cy="15.5" r="6" fill="#ffffff"/>
    </svg>
  </div>`,
  iconSize: [32, 40],
  iconAnchor: [16, 40],
});

function roundCoord(value: number): number {
  return Number(value.toFixed(7));
}

export default function AddressPinPicker({ latitude, longitude, onChange }: AddressPinPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [layerMode, setLayerMode] = useState<'street' | 'satellite'>('street');
  const [locating, setLocating] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const hasPin = latitude !== null && longitude !== null;
  const distanceMeters = hasPin
    ? Math.round(
        haversineDistanceMeters(
          latitude,
          longitude,
          ARBITER_SHOP_COORDS.latitude,
          ARBITER_SHOP_COORDS.longitude,
        ),
      )
    : null;

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initialCenter: [number, number] =
      latitude !== null && longitude !== null
        ? [latitude, longitude]
        : [ARBITER_SHOP_COORDS.latitude, ARBITER_SHOP_COORDS.longitude];

    const map = L.map(el, {
      center: initialCenter,
      zoom: latitude !== null && longitude !== null ? 17 : 15,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    const tile = L.tileLayer(STREET_TILES, {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    L.marker([ARBITER_SHOP_COORDS.latitude, ARBITER_SHOP_COORDS.longitude], {
      icon: SHOP_ICON,
      interactive: true,
    })
      .bindTooltip('Arbiter Coffee Shop', { direction: 'top', offset: [0, -14] })
      .addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const next = { latitude: roundCoord(e.latlng.lat), longitude: roundCoord(e.latlng.lng) };
      setFeedback(null);
      onChangeRef.current(next);
    });

    mapRef.current = map;
    tileRef.current = tile;

    // Ensure modal animation doesn't leave tiles clipped or offset
    const raf = window.requestAnimationFrame(() => map.invalidateSize());
    const timer = window.setTimeout(() => map.invalidateSize(), 200);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markerRef.current = null;
    };
    // Intentionally initialize map once on mount; external prop updates handled in effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Street / Satellite tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const url = layerMode === 'satellite' ? SATELLITE_TILES : STREET_TILES;
    const attribution =
      layerMode === 'satellite'
        ? 'Imagery &copy; Esri'
        : '&copy; OpenStreetMap';
    tileRef.current = L.tileLayer(url, {
      maxZoom: 19,
      attribution,
    }).addTo(map);
  }, [layerMode]);

  // Sync draggable pin with latitude/longitude props
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (latitude === null || longitude === null) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }

    const latLng: [number, number] = [latitude, longitude];
    if (!markerRef.current) {
      const marker = L.marker(latLng, {
        draggable: true,
        icon: DELIVERY_PIN_ICON,
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setFeedback(null);
        onChangeRef.current({ latitude: roundCoord(pos.lat), longitude: roundCoord(pos.lng) });
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(latLng);
    }
  }, [latitude, longitude]);

  const handleUseGps = async () => {
    setFeedback(null);
    setLocating(true);
    try {
      const coords = await requestCurrentPosition();
      const next = {
        latitude: roundCoord(coords.latitude),
        longitude: roundCoord(coords.longitude),
      };
      onChange(next);
      mapRef.current?.flyTo([next.latitude, next.longitude], 18, { duration: 0.5 });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to get your current GPS location.');
    } finally {
      setLocating(false);
    }
  };

  const handleApplyLink = () => {
    setFeedback(null);
    const trimmed = linkInput.trim();
    if (!trimmed) {
      setFeedback('Paste a Google Maps link or coordinates (e.g. 12.7521, 121.4831).');
      return;
    }
    if (isShortGoogleMapsLink(trimmed)) {
      setFeedback(
        'Short Google Maps links (maps.app.goo.gl) hide coordinates. Open the link in your browser and copy the full URL, or tap the map directly.',
      );
      return;
    }
    const parsed = parseGoogleMapsCoords(trimmed);
    if (!parsed) {
      setFeedback('Could not find coordinates in that link. Try a full Google Maps URL or "lat, lng".');
      return;
    }
    const next = {
      latitude: roundCoord(parsed.latitude),
      longitude: roundCoord(parsed.longitude),
    };
    onChange(next);
    mapRef.current?.flyTo([next.latitude, next.longitude], 18, { duration: 0.5 });
    setLinkInput('');
  };

  return (
    <div className="space-y-2.5">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-[11px] font-semibold">
          {(
            [
              { id: 'street', label: 'Street' },
              { id: 'satellite', label: 'Satellite' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLayerMode(opt.id)}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
                layerMode === opt.id
                  ? 'bg-brand-green-dark text-white shadow-xs'
                  : 'text-ink-600 hover:text-brand-black',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={locating}
          onClick={() => void handleUseGps()}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-brand-green/35 bg-leaf-50 px-3 text-[11px] font-semibold text-brand-green-dark transition-colors hover:bg-brand-green-dark hover:text-white disabled:opacity-50"
        >
          <LocateFixed className={cn('size-3.5', locating && 'animate-pulse')} aria-hidden />
          {locating ? 'Locating...' : 'Use My GPS'}
        </button>
      </div>

      {/* Interactive Leaflet Map */}
      <div
        ref={containerRef}
        className="relative z-0 h-56 w-full overflow-hidden rounded-2xl border border-ink-200 bg-ink-100 sm:h-64"
        aria-label="Delivery location pin map"
      />

      {/* Google Maps Link Paste */}
      <div className="flex gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Link2
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-400"
            aria-hidden
          />
          <input
            type="text"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyLink();
              }
            }}
            placeholder="Paste Google Maps link or lat, lng"
            aria-label="Paste Google Maps link or coordinates"
            className="h-9 w-full rounded-xl border border-ink-200 bg-white pr-3 pl-8 text-xs text-brand-black placeholder:text-ink-400 focus:border-brand-green focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handleApplyLink}
          className="h-9 shrink-0 rounded-xl border border-ink-200 bg-white px-3 text-xs font-semibold text-ink-700 transition-colors hover:border-brand-green-dark hover:bg-leaf-50 hover:text-brand-green-dark"
        >
          Apply
        </button>
      </div>

      {feedback && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-900">
          {feedback}
        </p>
      )}

      {/* Status Footer */}
      {hasPin ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-green/25 bg-leaf-50/70 px-3 py-2 text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5 text-brand-green-dark">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate font-semibold tabular-nums">
              Pinned · {distanceMeters !== null ? `${formatDistance(distanceMeters)} from shop` : ''} ({latitude.toFixed(5)}, {longitude.toFixed(5)})
            </span>
          </div>
          <a
            href={googleMapsPinUrl(latitude, longitude)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand-green-dark hover:underline"
          >
            View in Google Maps <ExternalLink className="size-3" aria-hidden />
          </a>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] font-medium text-amber-900">
          <Navigation className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Required: Tap the map, press <strong>Use My GPS</strong>, or paste a Google Maps link to drop your delivery pin. You can drag the pin to adjust.
          </span>
        </div>
      )}
    </div>
  );
}
