import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import { Resource, ResourceFilter, ResourceType, SubmissionStatus } from '../types';
import { COLORS, DEFAULT_ZOOM, MICHIGAN_CENTER, MI_ZIPS } from '../constants';
import { GeminiService } from '../services/geminiService';

interface MapBoardProps {
  resources: Resource[];
  activeTab: ResourceFilter;
  isLoading?: boolean;
}

const STATE_NAMES: Record<string, string> = {
  MI: 'Michigan',
  OH: 'Ohio',
  IN: 'Indiana',
  IL: 'Illinois',
  WI: 'Wisconsin',
  KY: 'Kentucky',
  PA: 'Pennsylvania',
  NY: 'New York',
  FL: 'Florida',
  CA: 'California',
  MN: 'Minnesota',
  MO: 'Missouri',
  IA: 'Iowa',
};

const TYPE_LABELS: Record<string, string> = {
  [ResourceType.SPECIALIST]: 'MS Specialists',
  [ResourceType.REHAB]: 'Rehab Centers',
  [ResourceType.SUPPORT]: 'Support Groups',
  [ResourceType.NUTRITION]: 'Nutrition Experts',
  ALL: 'All MS Resources',
};

const stateFromZip = (zip: string): string => {
  const z = (zip || '').trim();
  if (z.startsWith('48') || z.startsWith('49')) return 'MI';
  if (z.startsWith('43') || z.startsWith('44') || z.startsWith('45')) return 'OH';
  if (z.startsWith('46') || z.startsWith('47')) return 'IN';
  if (z.startsWith('60') || z.startsWith('61') || z.startsWith('62')) return 'IL';
  if (z.startsWith('53') || z.startsWith('54')) return 'WI';
  return 'MI';
};

/** Normalises "MI", "mi", "MI - Michigan" or "Michigan" to a two-letter code. */
const normalizeState = (raw?: string): string | null => {
  if (!raw) return null;
  const value = raw.trim().toUpperCase();
  if (!value) return null;
  const leading = value.match(/^([A-Z]{2})\b/);
  if (leading && (STATE_NAMES[leading[1]] || value.length === 2)) return leading[1];
  const byName = Object.entries(STATE_NAMES).find(([, name]) => value.includes(name.toUpperCase()));
  return byName ? byName[0] : null;
};

/**
 * Resolves the state a resource belongs to.
 *
 * The previous version ran /\b(MI|OH|IN|IL|...)\b/i over the whole address, so any
 * address containing the ordinary English word "in" (or "oh") was classified into
 * Indiana or Ohio and vanished from the Michigan filter. We now prefer the sheet's
 * State column, then a strict "…, XX 48150" match, and only then the zip prefix.
 */
const getResourceState = (r: Resource): string => {
  if (!r) return 'MI';

  const explicit = normalizeState(r.state);
  if (explicit) return explicit;

  // Case-sensitive: only a real postal abbreviation before a zip counts.
  const postal = (r.address || '').match(/,\s*([A-Z]{2})\s+\d{5}/);
  if (postal) return postal[1];

  const trailing = (r.address || '').match(/,\s*([A-Z]{2})\s*$/);
  if (trailing) return trailing[1];

  return stateFromZip(r.zip);
};

const getDistanceInMiles = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

interface PositionedResource extends Resource {
  displayLat: number;
  displayLng: number;
  /** True when the marker was nudged off its true coordinates to avoid overlap. */
  offset: boolean;
}

/**
 * Fans out markers that share coordinates so each is clickable.
 *
 * The spread is deliberately small (~0.15 mi). It used to be ~1 mile, which put
 * markers in visibly wrong places on a map people use to find real clinics.
 */
const applyLocationOffset = (data: Resource[]): PositionedResource[] => {
  const groups = new Map<string, Resource[]>();
  data.forEach((r) => {
    const key = `${r.lat.toFixed(3)},${r.lng.toFixed(3)}`;
    const group = groups.get(key);
    if (group) group.push(r);
    else groups.set(key, [r]);
  });

  const goldenAngle = 2.3999632297286533;
  const baseDistance = 0.0022;
  const result: PositionedResource[] = [];

  groups.forEach((group) => {
    group.forEach((r, index) => {
      if (index === 0) {
        result.push({ ...r, displayLat: r.lat, displayLng: r.lng, offset: false });
        return;
      }
      const radius = baseDistance * Math.sqrt(index);
      const angle = index * goldenAngle;
      const cosLat = Math.cos((r.lat * Math.PI) / 180) || 1;
      result.push({
        ...r,
        displayLat: r.lat + radius * Math.cos(angle),
        displayLng: r.lng + (radius * Math.sin(angle)) / cosLat,
        offset: true,
      });
    });
  });

  return result;
};

interface MapViewControllerProps {
  center: [number, number];
  zoom: number;
  fitBoundsData: PositionedResource[] | null;
  focusTarget: PositionedResource | null;
  /** Changes only when something should actually move the map. */
  viewKey: string;
}

/**
 * Drives the Leaflet view.
 *
 * The old controller re-ran its effects on every parent render, because its
 * `fitData` prop was a freshly built array each time. Panning away from the
 * default view was impossible — a background sync or any state change snapped it
 * straight back. Everything here now keys off `viewKey`, which only changes when
 * a filter, a pin or the result set genuinely changes.
 */
const MapViewController: React.FC<MapViewControllerProps> = ({ center, zoom, fitBoundsData, focusTarget, viewKey }) => {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    map.invalidateSize();

    if (focusTarget) {
      map.setView([focusTarget.displayLat, focusTarget.displayLng], Math.max(map.getZoom(), 12), { animate: true });
      return;
    }

    if (fitBoundsData && fitBoundsData.length > 0) {
      map.fitBounds(
        fitBoundsData.map((r) => [r.displayLat, r.displayLng] as [number, number]),
        { padding: [48, 48], maxZoom: 11, animate: true },
      );
      return;
    }

    map.setView(center, zoom, { animate: true });
    // `viewKey` is the intent signal; the other values are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, viewKey]);

  return null;
};

const findClosestZip = (lat: number, lng: number): string => {
  let minDistance = Infinity;
  let closestZip = '48150';
  for (const [zip, coords] of Object.entries(MI_ZIPS)) {
    const dist = getDistanceInMiles(lat, lng, coords.lat, coords.lng);
    if (dist < minDistance) {
      minDistance = dist;
      closestZip = zip;
    }
  }
  return closestZip;
};

const MapBoard: React.FC<MapBoardProps> = ({ resources, activeTab, isLoading = false }) => {
  const [zipSearch, setZipSearch] = useState('');
  const [radius, setRadius] = useState(50);
  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [userLocationZip, setUserLocationZip] = useState<string | null>(null);
  const [isLocatingUser, setIsLocatingUser] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [resolvedZips, setResolvedZips] = useState<Record<string, { lat: number; lng: number }>>({});
  const [pinnedResourceId, setPinnedResourceId] = useState<string | null>(null);
  const [directorySearch, setDirectorySearch] = useState('');

  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const availableStates = useMemo(() => {
    const set = new Set<string>(['MI', 'OH', 'IN', 'IL', 'WI']);
    resources.forEach((r) => set.add(getResourceState(r)));
    return Array.from(set).sort();
  }, [resources]);

  // ------------------------------------------------------------- geolocation
  const detectUserLocation = useCallback(() => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError('Your browser does not support location detection. Enter a zip code instead.');
      return;
    }
    setIsLocatingUser(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude: lat, longitude: lng } = position.coords;
        let detectedZip = '';
        let rawState = '';
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
          if (res.ok) {
            const data = await res.json();
            const match = String(data?.address?.postcode ?? '').match(/\d{5}/);
            if (match) detectedZip = match[0];
            rawState = data?.address?.['ISO3166-2-lvl4']?.split('-')[1] || data?.address?.state || '';
          }
        } catch (err) {
          console.warn('[MapBoard] Reverse geocoding failed:', err);
        }

        if (!detectedZip) detectedZip = findClosestZip(lat, lng);
        const detectedState = normalizeState(rawState) || stateFromZip(detectedZip);

        setResolvedZips((prev) => ({ ...prev, [detectedZip]: { lat, lng } }));
        setUserLocationZip(detectedZip);
        setZipSearch(detectedZip);
        setSelectedState(detectedState);
        setIsLocatingUser(false);
      },
      (error) => {
        console.warn('[MapBoard] Geolocation unavailable:', error.message);
        setLocationError('We could not detect your location. Enter a zip code to search a specific area.');
        setIsLocatingUser(false);
      },
      { timeout: 8000, maximumAge: 5 * 60 * 1000 },
    );
  }, []);

  // ------------------------------------------------- resolve unknown zip codes
  useEffect(() => {
    if (zipSearch.length !== 5 || MI_ZIPS[zipSearch] || resolvedZips[zipSearch]) return;

    let cancelled = false;
    const timeout = setTimeout(async () => {
      setIsGeocoding(true);
      const coords = await GeminiService.getZipCoordinates(zipSearch);
      if (cancelled) return;
      if (coords) setResolvedZips((prev) => ({ ...prev, [zipSearch]: coords }));
      setIsGeocoding(false);
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
    // resolvedZips is intentionally excluded: adding a resolution would restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zipSearch]);

  // ------------------------------------------------------------------ filters
  const activeCoords = useMemo(() => {
    if (zipSearch.length !== 5) return null;
    return MI_ZIPS[zipSearch] ?? resolvedZips[zipSearch] ?? null;
  }, [zipSearch, resolvedZips]);

  // Derived from props/state rather than mirrored into state, which used to cause
  // an extra render pass (and a map re-fit) for every keystroke.
  const filteredData = useMemo(() => {
    let data = resources.filter(
      (r) => (activeTab === 'ALL' || r.type === activeTab) && r.status === SubmissionStatus.APPROVED,
    );
    if (selectedState !== 'ALL') {
      data = data.filter((r) => getResourceState(r) === selectedState);
    }
    if (activeCoords) {
      data = data.filter((r) => getDistanceInMiles(activeCoords.lat, activeCoords.lng, r.lat, r.lng) <= radius);
    }
    return data;
  }, [resources, activeTab, selectedState, activeCoords, radius]);

  const displayedDirectory = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    if (!q) return filteredData;
    return filteredData.filter((r) =>
      [r.name, r.address, r.city, r.description, r.zip].some((field) => (field || '').toLowerCase().includes(q)),
    );
  }, [filteredData, directorySearch]);

  const positionedData = useMemo(() => applyLocationOffset(filteredData), [filteredData]);

  const focusTarget = useMemo(
    () => (pinnedResourceId ? (positionedData.find((r) => r.id === pinnedResourceId) ?? null) : null),
    [pinnedResourceId, positionedData],
  );

  // Drop a pin that is no longer in the visible set.
  useEffect(() => {
    if (pinnedResourceId && !filteredData.some((r) => r.id === pinnedResourceId)) {
      setPinnedResourceId(null);
    }
  }, [filteredData, pinnedResourceId]);

  const { mapCenter, mapZoom } = useMemo(() => {
    if (activeCoords) return { mapCenter: [activeCoords.lat, activeCoords.lng] as [number, number], mapZoom: 10 };
    if (filteredData.length > 0) {
      const avgLat = filteredData.reduce((acc, r) => acc + r.lat, 0) / filteredData.length;
      const avgLng = filteredData.reduce((acc, r) => acc + r.lng, 0) / filteredData.length;
      return { mapCenter: [avgLat, avgLng] as [number, number], mapZoom: selectedState !== 'ALL' ? 7 : DEFAULT_ZOOM };
    }
    return { mapCenter: [MICHIGAN_CENTER.lat, MICHIGAN_CENTER.lng] as [number, number], mapZoom: DEFAULT_ZOOM };
  }, [activeCoords, filteredData, selectedState]);

  // Only these inputs should ever move the map.
  const viewKey = `${activeTab}|${selectedState}|${zipSearch}|${radius}|${pinnedResourceId ?? ''}|${filteredData.length}`;

  // ------------------------------------------------------------------- export
  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  const handleExportCSV = () => {
    if (displayedDirectory.length === 0) return;

    const escape = (val: string | number | undefined) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['Name', 'Type', 'Address', 'City', 'State', 'Zip Code', 'Phone', 'Latitude', 'Longitude', 'URL', 'Description'];
    const rows = displayedDirectory.map((r) =>
      [r.name, r.type, r.address, r.city, getResourceState(r), r.zip, r.phone, r.lat, r.lng, r.url, r.description]
        .map(escape)
        .join(','),
    );

    // The BOM keeps Excel from mangling accented characters.
    const blob = new Blob(['﻿' + [headers.join(','), ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = url;

    const link = document.createElement('a');
    link.href = url;
    link.download = `connect-ms-${String(activeTab).toLowerCase()}${zipSearch ? `-${zipSearch}` : ''}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Revoking immediately can cancel the download in some browsers; do it next tick.
    setTimeout(() => {
      URL.revokeObjectURL(url);
      if (objectUrlRef.current === url) objectUrlRef.current = null;
    }, 1000);
  };

  const focusOnMap = (id: string) => {
    setPinnedResourceId(id);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentColor = COLORS[activeTab as ResourceType] ?? COLORS.ALL;
  const resultLabel = filteredData.length === 1 ? 'resource' : 'resources';

  const controlLabelClass = 'block text-[10px] font-black uppercase tracking-widest text-stone-400';
  const controlFieldClass =
    'w-full rounded-lg border-2 border-stone-100 bg-stone-50 px-3 py-2.5 text-sm font-bold text-stone-800 outline-none transition focus:border-brand-500 focus:bg-white';

  return (
    <div ref={mapSectionRef}>
      {/* ------------------------------------------------------- summary bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200/70 bg-white px-4 py-3 shadow-sm sm:px-5">
        <div className="flex items-center gap-3">
          {activeTab === 'ALL' ? (
            <span className="flex items-center -space-x-1" aria-hidden="true">
              {[ResourceType.SPECIALIST, ResourceType.REHAB, ResourceType.SUPPORT].map((t) => (
                <span
                  key={t}
                  className="h-3.5 w-3.5 rounded-full border-2 border-white"
                  style={{ backgroundColor: COLORS[t] }}
                />
              ))}
            </span>
          ) : (
            <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: currentColor }} aria-hidden="true" />
          )}
          <span className="text-sm font-extrabold text-stone-900 sm:text-base">
            {TYPE_LABELS[activeTab] ?? 'MS Resources'}
          </span>
        </div>

        <p
          aria-live="polite"
          className="inline-flex flex-wrap items-center gap-2 rounded-full border border-brand-200/80 bg-brand-50 px-3.5 py-1.5 text-xs font-extrabold text-brand-950"
        >
          <svg className="h-4 w-4 shrink-0 text-brand-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <span>
            <strong className="mr-1 text-sm text-brand-700">{filteredData.length}</strong>
            {resultLabel} found
          </span>
          {zipSearch.length === 5 ? (
            <span className="rounded-md bg-brand-100/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-900">
              {radius} mi of {zipSearch}
            </span>
          ) : selectedState !== 'ALL' ? (
            <span className="rounded-md border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900">
              {selectedState} statewide
            </span>
          ) : null}
        </p>
      </div>

      {/* ------------------------------------------------------------ the map */}
      <div className="relative flex w-full flex-col overflow-hidden rounded-2xl border border-brand-200/70 bg-white shadow-lg md:block">
        <div className="relative h-[340px] w-full overflow-hidden sm:h-[460px] md:h-[600px]">
          {isLoading && (
            <div className="absolute inset-0 z-[500] flex flex-col items-center justify-center bg-stone-900/30 p-6 backdrop-blur-sm">
              <div className="animate-scale-in flex max-w-sm flex-col items-center rounded-2xl border border-stone-200 bg-white/95 p-6 text-center shadow-2xl">
                <div className="relative mb-4 h-12 w-12">
                  <div className="absolute inset-0 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
                </div>
                <h3 className="mb-1 text-base font-extrabold text-stone-900">Loading map resources</h3>
                <p className="text-xs font-medium leading-relaxed text-stone-500">
                  Fetching the latest listings&hellip;
                </p>
              </div>
            </div>
          )}

          <MapContainer
            center={[MICHIGAN_CENTER.lat, MICHIGAN_CENTER.lng]}
            zoom={DEFAULT_ZOOM}
            scrollWheelZoom={false}
            className="h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={19}
            />
            <MapViewController
              center={mapCenter}
              zoom={mapZoom}
              fitBoundsData={zipSearch.length === 5 ? null : positionedData}
              focusTarget={focusTarget}
              viewKey={viewKey}
            />

            {positionedData.map((res) => {
              const pinned = pinnedResourceId === res.id;
              return (
                <CircleMarker
                  key={res.id}
                  center={[res.displayLat, res.displayLng]}
                  pathOptions={{
                    color: 'white',
                    weight: 2,
                    fillColor: pinned ? COLORS.HOVER : (COLORS[res.type] ?? currentColor),
                    fillOpacity: 0.9,
                  }}
                  radius={pinned ? 14 : 9}
                  eventHandlers={{
                    mouseover: (e) => e.target.openPopup(),
                    click: (e) => {
                      setPinnedResourceId(res.id);
                      e.target.openPopup();
                    },
                  }}
                >
                  <Popup closeButton={false} className="custom-ms-popup">
                    <div className="w-56">
                      <h3 className="mb-1 text-sm font-extrabold leading-tight text-stone-900">{res.name}</h3>
                      <p className="mb-2 text-[11px] font-medium leading-tight text-stone-500">
                        {[res.address, res.city, getResourceState(res), res.zip].filter(Boolean).join(', ')}
                      </p>

                      <div className="mb-3 flex flex-wrap items-center gap-1.5">
                        <span
                          className="rounded px-2 py-0.5 text-[8px] font-black uppercase tracking-tight text-white"
                          style={{ backgroundColor: COLORS[res.type] ?? currentColor }}
                        >
                          {res.type}
                        </span>
                        {pinned && (
                          <span className="text-[8px] font-black uppercase tracking-widest text-brand-600">Pinned</span>
                        )}
                      </div>

                      <p className="mb-3 border-l-2 border-stone-100 pl-2 text-[10px] italic leading-relaxed text-stone-600 line-clamp-3">
                        {res.description}
                      </p>

                      {res.phone && (
                        <a
                          href={`tel:${res.phone.replace(/[^\d+]/g, '')}`}
                          className="mb-2 block text-[11px] font-bold text-brand-700 underline"
                        >
                          {res.phone}
                        </a>
                      )}

                      {res.url && (
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex w-full items-center justify-center rounded-lg bg-stone-900 py-2.5 text-[10px] font-black uppercase tracking-widest text-white transition hover:bg-brand-600"
                        >
                          View details
                        </a>
                      )}

                      {res.offset && (
                        <p className="mt-2 text-[8px] leading-tight text-stone-400">
                          Marker nudged slightly to separate it from others at the same address.
                        </p>
                      )}
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>
        </div>

        {/* --------------------------------------------- filters / discovery */}
        <div className="w-full border-t border-stone-200 bg-white p-4 sm:p-5 md:absolute md:bottom-6 md:left-6 md:z-[400] md:w-80 md:rounded-xl md:border md:bg-white/95 md:shadow-2xl md:backdrop-blur-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-tight text-stone-900">
              <span className="h-2 w-2 rounded-full bg-brand-600" aria-hidden="true" />
              Location discovery
            </h3>
            <span className="rounded-md border border-brand-200 bg-brand-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-brand-900">
              {filteredData.length}
            </span>
          </div>

          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="map-state" className={controlLabelClass}>
                Filter by state
              </label>
              {selectedState !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedState('ALL')}
                  className="text-[9px] font-bold uppercase tracking-wider text-brand-600 transition hover:text-brand-800"
                >
                  Reset
                </button>
              )}
            </div>
            <select
              id="map-state"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className={`${controlFieldClass} cursor-pointer text-xs`}
            >
              <option value="ALL">All states</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st} &ndash; {STATE_NAMES[st] ?? st}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-4">
            <div className="mb-1.5 flex items-end justify-between gap-2">
              <label htmlFor="map-zip" className={controlLabelClass}>
                Zip code
              </label>
              <button
                type="button"
                onClick={detectUserLocation}
                disabled={isLocatingUser}
                className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-brand-600 transition hover:text-brand-800 disabled:opacity-50"
              >
                <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                {isLocatingUser ? 'Locating…' : 'My location'}
              </button>
            </div>
            <input
              id="map-zip"
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={5}
              placeholder="e.g. 48201"
              className={controlFieldClass}
              value={zipSearch}
              onChange={(e) => setZipSearch(e.target.value.replace(/\D/g, ''))}
            />
            <p aria-live="polite" className="mt-1.5 min-h-[1rem] text-[9px] font-bold uppercase tracking-wider">
              {isGeocoding && <span className="animate-pulse text-brand-600">Looking up that zip…</span>}
              {!isGeocoding && zipSearch.length === 5 && activeCoords && (
                <span className="text-emerald-600">Area locked</span>
              )}
              {!isGeocoding && zipSearch.length === 5 && !activeCoords && (
                <span className="text-amber-600">Zip not recognised &mdash; showing all matches</span>
              )}
              {userLocationZip && !zipSearch && <span className="text-stone-400">Detected {userLocationZip}</span>}
            </p>
            {locationError && (
              <p role="status" className="mt-1 text-[10px] font-semibold leading-snug text-stone-500">
                {locationError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="map-radius" className={`${controlLabelClass} mb-2 flex items-center justify-between`}>
              Search radius
              <span className="text-xs text-brand-600">{radius} miles</span>
            </label>
            <input
              id="map-radius"
              type="range"
              min={5}
              max={150}
              step={5}
              disabled={zipSearch.length !== 5}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-stone-100 accent-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
            {zipSearch.length !== 5 && (
              <p className="mt-1.5 text-[9px] font-semibold text-stone-400">Enter a zip code to search by radius.</p>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-2 border-t border-stone-100 pt-4">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={displayedDirectory.length === 0}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-600 py-2.5 text-[10px] font-black uppercase tracking-widest text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-40"
            >
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Export list (CSV)
            </button>
            {pinnedResourceId && (
              <button
                type="button"
                onClick={() => setPinnedResourceId(null)}
                className="w-full rounded-lg bg-stone-100 py-2.5 text-[10px] font-black uppercase tracking-widest text-stone-500 transition hover:bg-stone-200"
              >
                Clear pinned view
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- directory */}
      <section aria-labelledby="directory-heading" className="mt-8 rounded-2xl border border-brand-200/70 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h3 id="directory-heading" className="flex flex-wrap items-center gap-2 text-lg font-extrabold tracking-tight text-stone-900 sm:text-xl">
              {TYPE_LABELS[activeTab] ?? 'Resources'} directory
              <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-bold text-brand-800">
                {displayedDirectory.length}
              </span>
            </h3>
            <p className="mt-1 text-xs font-medium text-stone-500">
              Select any entry to pin it on the map above.
            </p>
          </div>

          <div className="flex w-full flex-col items-stretch gap-2.5 sm:flex-row sm:items-center md:w-auto">
            <label htmlFor="directory-search" className="sr-only">
              Filter the directory by name, clinic or city
            </label>
            <input
              id="directory-search"
              type="search"
              placeholder="Filter by name, clinic or city…"
              value={directorySearch}
              onChange={(e) => setDirectorySearch(e.target.value)}
              className="w-full rounded-xl border-2 border-stone-200 px-3.5 py-2.5 text-xs font-bold text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-brand-500 sm:w-64"
            />
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={displayedDirectory.length === 0}
              className="flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-40 disabled:hover:bg-stone-900"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Export CSV
            </button>
          </div>
        </div>

        {isLoading ? (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <li key={n} className="h-44 animate-pulse rounded-xl border border-stone-200/80 bg-white p-4 shadow-sm">
                <div className="mb-3 h-4 w-3/4 rounded-md bg-stone-200" />
                <div className="mb-2 h-3 w-1/2 rounded bg-stone-100" />
                <div className="mb-3 h-3 w-1/3 rounded bg-stone-100" />
                <div className="mb-1 h-3 w-full rounded bg-stone-100" />
                <div className="h-3 w-4/5 rounded bg-stone-100" />
              </li>
            ))}
          </ul>
        ) : displayedDirectory.length === 0 ? (
          <p className="py-12 text-center text-sm font-medium text-stone-400">
            No matching entries. Try widening the radius, clearing the zip code, or switching to “All states”.
          </p>
        ) : (
          <ul className="grid max-h-[560px] grid-cols-1 gap-4 overflow-y-auto pr-1 md:grid-cols-2 lg:grid-cols-3">
            {displayedDirectory.map((item) => {
              const pinned = pinnedResourceId === item.id;
              return (
                <li key={item.id}>
                  <article
                    className={`flex h-full flex-col justify-between rounded-xl border p-4 transition-all duration-200 ${
                      pinned
                        ? 'border-brand-500 bg-brand-50/60 shadow-md ring-2 ring-brand-500/20'
                        : 'border-stone-200 bg-stone-50/50 hover:-translate-y-0.5 hover:border-brand-300 hover:bg-white hover:shadow-md'
                    }`}
                  >
                    <div>
                      <div className="mb-1.5 flex items-start justify-between gap-2">
                        <h4 className="text-sm font-extrabold leading-snug text-stone-900">{item.name}</h4>
                        {pinned && (
                          <span className="shrink-0 rounded bg-brand-600 px-2 py-0.5 text-[9px] font-black uppercase text-white">
                            Pinned
                          </span>
                        )}
                      </div>
                      {item.address && <p className="mb-1 text-xs font-medium text-stone-600">{item.address}</p>}
                      <p className="mb-2 text-xs font-semibold text-stone-500">
                        {[item.city, getResourceState(item), item.zip].filter(Boolean).join(', ')}
                      </p>
                      <p className="mb-3 border-l-2 border-brand-200 pl-2 text-[11px] italic leading-relaxed text-stone-600 line-clamp-2">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-stone-200/60 pt-3">
                      <button
                        type="button"
                        onClick={() => focusOnMap(item.id)}
                        aria-pressed={pinned}
                        className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-brand-600 transition hover:text-brand-800"
                      >
                        <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        {pinned ? 'Pinned on map' : 'Show on map'}
                      </button>

                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-bold text-stone-700 underline transition hover:text-brand-600"
                        >
                          View profile &rarr;
                        </a>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default MapBoard;
