import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Circle, CircleMarker, MapContainer, Marker, Pane, Popup, TileLayer, useMap } from 'react-leaflet';
import { Resource, ResourceFilter, ResourceType } from '../types';
import { COLORS, DEFAULT_ZOOM, MICHIGAN_CENTER } from '../constants';
import {
  CATEGORY_LEGEND_ITEMS,
  CATEGORY_MARKER_SELECTED_SIZE,
  CATEGORY_MARKER_SIZE,
  ResourceCategoryIcon,
  buildCategoryMarkerHtml,
  getCategoryAccentColor,
} from './ResourceCategoryIcon';
import {
  ActiveLocation,
  DEFAULT_RADIUS_MILES,
  MAX_RADIUS_MILES,
  MIN_RADIUS_MILES,
  RADIUS_STEP_MILES,
  ResourceWithDistance,
  STATE_NAMES,
  ZipCoords,
  buildResourcesCsv,
  filterMapResources,
  getResourceState,
  getStateSelectionTransition,
  isValidZipFormat,
  lookupZipCoords,
  normalizeZipInput,
  readRememberedZip,
  removeRememberedZip,
  roundApproxCoords,
  writeRememberedZip,
} from '../services/zipLookup';

interface MapBoardProps {
  resources: Resource[];
  activeTab: ResourceFilter;
  isLoading?: boolean;
}

const METERS_PER_MILE = 1609.344;

const TYPE_LABELS: Record<string, string> = {
  [ResourceType.SPECIALIST]: 'MS Specialists',
  [ResourceType.REHAB]: 'Rehab Centers',
  [ResourceType.SUPPORT]: 'Support Groups',
  [ResourceType.NUTRITION]: 'Nutrition Experts',
  ALL: 'All MS Resources',
};

const formatApproxDistance = (miles: number): string => {
  if (miles < 1) return '< 1 mi';
  return `~${Math.round(miles)} mi`;
};

const getRadiusBounds = (center: ZipCoords, radiusMiles: number): [[number, number], [number, number]] => {
  const latDelta = radiusMiles / 69;
  const cosLat = Math.max(Math.abs(Math.cos((center.lat * Math.PI) / 180)), 0.1);
  const lngDelta = radiusMiles / (69 * cosLat);
  return [
    [center.lat - latDelta, center.lng - lngDelta],
    [center.lat + latDelta, center.lng + lngDelta],
  ];
};

type LocationStatus =
  | { kind: 'idle' }
  | { kind: 'state_selected'; state: string }
  | { kind: 'loading_zip'; zip: string }
  | { kind: 'loading_device' }
  | { kind: 'resolved_zip'; zip: string; source: 'regional' | 'census' }
  | { kind: 'resolved_device' }
  | { kind: 'invalid_zip'; message: string }
  | { kind: 'not_found_zip'; zip: string; message: string }
  | { kind: 'unavailable_lookup'; message: string }
  | { kind: 'geo_error'; message: string };

interface PositionedResource extends ResourceWithDistance {
  displayLat: number;
  displayLng: number;
  /** True when the marker was nudged off its true coordinates to avoid overlap. */
  offset: boolean;
}

/**
 * Fans out markers that share coordinates so each is clickable.
 * Spread is deliberately small (~0.15 mi).
 */
const applyLocationOffset = (data: ResourceWithDistance[]): PositionedResource[] => {
  const groups = new Map<string, ResourceWithDistance[]>();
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
      const dist = baseDistance * Math.sqrt(index);
      const angle = index * goldenAngle;
      const cosLat = Math.cos((r.lat * Math.PI) / 180) || 1;
      result.push({
        ...r,
        displayLat: r.lat + dist * Math.cos(angle),
        displayLng: r.lng + (dist * Math.sin(angle)) / cosLat,
        offset: true,
      });
    });
  });

  return result;
};

const categoryIconCache = new Map<string, L.DivIcon>();

const getCategoryDivIcon = (type: ResourceType, selected: boolean): L.DivIcon => {
  const key = `${type}:${selected ? 'selected' : 'default'}`;
  const existing = categoryIconCache.get(key);
  if (existing) return existing;

  const size = selected ? CATEGORY_MARKER_SELECTED_SIZE : CATEGORY_MARKER_SIZE;
  const icon = L.divIcon({
    className: 'ms-category-marker-wrapper',
    html: buildCategoryMarkerHtml(type, selected),
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 2)],
  });
  categoryIconCache.set(key, icon);
  return icon;
};

const getMarkerAccessibleLabel = (res: PositionedResource, pinned: boolean): string => {
  const categoryLabel = TYPE_LABELS[res.type] ?? res.type;
  return [
    res.name,
    categoryLabel,
    res.distanceMiles !== undefined ? `${formatApproxDistance(res.distanceMiles)} away` : null,
    pinned ? 'Selected' : null,
  ]
    .filter(Boolean)
    .join(' — ');
};

/**
 * React-Leaflet does not update Marker `title`/`alt` after mount, and Leaflet
 * reuses the existing DivIcon <div> across setIcon() calls. Keep DOM
 * accessible name and selected state synchronized on every selection change.
 */
const syncMarkerAccessibility = (marker: L.Marker, label: string, pinned: boolean): void => {
  marker.options.title = label;
  const el = marker.getElement();
  if (!el) return;
  el.setAttribute('title', label);
  el.setAttribute('aria-label', label);
  el.setAttribute('aria-pressed', pinned ? 'true' : 'false');
  if (!el.getAttribute('role')) {
    el.setAttribute('role', 'button');
  }
};

interface MapViewControllerProps {
  center: [number, number];
  zoom: number;
  fitBoundsPoints: Array<[number, number]> | null;
  focusTarget: PositionedResource | null;
  directoryFocusSeq: number;
  viewKey: string;
}

const MapViewController: React.FC<MapViewControllerProps> = ({
  center,
  zoom,
  fitBoundsPoints,
  focusTarget,
  directoryFocusSeq,
  viewKey,
}) => {
  const map = useMap();
  const lastFocusedSeqRef = useRef(0);

  useEffect(() => {
    const container = map.getContainer();
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    map.invalidateSize();

    // Only pan/zoom to a pin when explicitly triggered from the directory.
    // Inline marker clicks and desktop hovers must never jump or recenter the map.
    if (directoryFocusSeq > lastFocusedSeqRef.current && focusTarget) {
      lastFocusedSeqRef.current = directoryFocusSeq;
      map.setView([focusTarget.displayLat, focusTarget.displayLng], Math.max(map.getZoom(), 12), { animate: true });
      return;
    }

    lastFocusedSeqRef.current = directoryFocusSeq;

    if (fitBoundsPoints && fitBoundsPoints.length > 0) {
      map.fitBounds(fitBoundsPoints, { padding: [40, 40], maxZoom: 11, animate: true });
      return;
    }

    map.setView(center, zoom, { animate: true });
    // `viewKey` is the intent signal; the other values are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, viewKey]);

  return null;
};

const getGeolocationErrorMessage = (errorCode?: number): string => {
  if (errorCode === 1) {
    return 'Location permission was denied. Enter a 5-digit ZIP code instead.';
  }
  if (errorCode === 2) {
    return 'Your location is currently unavailable. Try again or enter a 5-digit ZIP code.';
  }
  if (errorCode === 3) {
    return 'Location request timed out. Try again or enter a 5-digit ZIP code.';
  }
  return 'Could not determine your location. Enter a 5-digit ZIP code instead.';
};

const MapBoard: React.FC<MapBoardProps> = ({ resources, activeTab, isLoading = false }) => {
  const [zipInput, setZipInput] = useState('');
  const [radius, setRadius] = useState(DEFAULT_RADIUS_MILES);
  const [selectedState, setSelectedState] = useState<string>('ALL');
  const [activeLocation, setActiveLocation] = useState<ActiveLocation | null>(null);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>({ kind: 'idle' });
  const [rememberZip, setRememberZip] = useState(false);
  const [rememberedZipValue, setRememberedZipValue] = useState<string | null>(null);
  const [pinnedResourceId, setPinnedResourceId] = useState<string | null>(null);
  const [directoryFocusSeq, setDirectoryFocusSeq] = useState(0);
  const [directorySearch, setDirectorySearch] = useState('');

  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const markerRefs = useRef<Map<string, L.Marker>>(new Map());
  const lastOpenedDirectorySeqRef = useRef(0);
  const objectUrlRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const isMountedRef = useRef(true);
  const rememberZipRef = useRef(rememberZip);
  const selectedStateRef = useRef(selectedState);

  useEffect(() => {
    rememberZipRef.current = rememberZip;
  }, [rememberZip]);

  useEffect(() => {
    selectedStateRef.current = selectedState;
  }, [selectedState]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      requestIdRef.current += 1;
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const availableStates = useMemo(() => {
    const set = new Set<string>(['MI', 'OH', 'IN', 'IL', 'WI']);
    resources.forEach((r) => set.add(getResourceState(r)));
    return Array.from(set).sort();
  }, [resources]);

  // ------------------------------------------------------------- ZIP lookup
  const runZipLookup = useCallback(async (rawZip: string, options?: { fromRestore?: boolean }) => {
    const normalized = rawZip.trim();
    const requestId = ++requestIdRef.current;

    // Never leave an outdated geographic filter silently active while or after searching a new ZIP.
    setActiveLocation(null);

    if (!isValidZipFormat(normalized)) {
      setLocationStatus({
        kind: 'invalid_zip',
        message: 'Enter a valid 5-digit U.S. ZIP code (for example, 48201 or 02138).',
      });
      return;
    }

    setLocationStatus({ kind: 'loading_zip', zip: normalized });

    const result = await lookupZipCoords(normalized, {
      isCancelled: () => !isMountedRef.current || requestId !== requestIdRef.current,
    });

    if (!isMountedRef.current || requestId !== requestIdRef.current || result.status === 'aborted') {
      return;
    }

    if (result.status === 'found') {
      setActiveLocation({
        kind: 'zip',
        zip: result.zip,
        coords: result.coords,
        source: result.source,
      });
      setLocationStatus({
        kind: 'resolved_zip',
        zip: result.zip,
        source: result.source,
      });
      if (rememberZipRef.current) {
        if (writeRememberedZip(result.zip)) {
          setRememberedZipValue(result.zip);
        }
      }
      return;
    }

    if (result.status === 'invalid') {
      setLocationStatus({
        kind: 'invalid_zip',
        message: 'Enter a valid 5-digit U.S. ZIP code (for example, 48201 or 02138).',
      });
      return;
    }

    if (result.status === 'not_found') {
      if (options?.fromRestore) {
        removeRememberedZip();
        setRememberZip(false);
        rememberZipRef.current = false;
        setRememberedZipValue(null);
      }
      setLocationStatus({
        kind: 'not_found_zip',
        zip: result.zip,
        message: `ZIP code ${result.zip} was not found in the Census ZCTA dataset. Some PO-box-only or unique ZIP codes are not included.`,
      });
      return;
    }

    setLocationStatus({
      kind: 'unavailable_lookup',
      message:
        'ZIP lookup is temporarily unavailable for codes outside the regional list. Try again shortly or use a regional Michigan, Ohio, Indiana, or Illinois ZIP code.',
    });
  }, []);

  // Restore an explicitly remembered manual ZIP on initial load only.
  useEffect(() => {
    const savedZip = readRememberedZip();
    if (!savedZip) return;
    setRememberZip(true);
    rememberZipRef.current = true;
    setRememberedZipValue(savedZip);
    setZipInput(savedZip);
    void runZipLookup(savedZip, { fromRestore: true });
  }, [runZipLookup]);

  const handleZipSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runZipLookup(zipInput);
  };

  const handleZipInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = normalizeZipInput(e.target.value);
    // Editing or deleting the ZIP immediately invalidates pending lookups/geolocation
    // and clears outdated coordinates/radius indicators.
    requestIdRef.current += 1;
    setZipInput(next);
    setActiveLocation(null);
    if (!next && selectedStateRef.current !== 'ALL') {
      setLocationStatus({ kind: 'state_selected', state: selectedStateRef.current });
    } else {
      setLocationStatus({ kind: 'idle' });
    }
  };

  // --------------------------------------------------------- state selection
  const handleStateChange = useCallback((nextState: string) => {
    const transition = getStateSelectionTransition(selectedStateRef.current, nextState);
    if (transition.shouldInvalidateRequests) {
      requestIdRef.current += 1;
    }

    setSelectedState(transition.selectedState);
    selectedStateRef.current = transition.selectedState;

    if (transition.clearZipInput) setZipInput('');
    if (transition.resetLocation) setActiveLocation(null);
    if (typeof transition.nextRadius === 'number') setRadius(transition.nextRadius);
    if (transition.clearPinnedResource) setPinnedResourceId(null);
    if (transition.clearDirectorySearch) setDirectorySearch('');

    if (transition.selectedState !== 'ALL' && transition.resetLocation) {
      setLocationStatus({ kind: 'state_selected', state: transition.selectedState });
    } else if (transition.selectedState === 'ALL') {
      setLocationStatus((prev) => (prev.kind === 'state_selected' ? { kind: 'idle' } : prev));
    }
  }, []);

  // ------------------------------------------------------------- geolocation
  const handleUseMyLocation = useCallback(() => {
    const requestId = ++requestIdRef.current;

    // Clear previous location and draft ZIP so a failed/denied request never leaves an outdated filter.
    setActiveLocation(null);
    setZipInput('');

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus({
        kind: 'geo_error',
        message: 'Your browser does not support location detection. Enter a 5-digit ZIP code instead.',
      });
      return;
    }

    setLocationStatus({ kind: 'loading_device' });

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!isMountedRef.current || requestId !== requestIdRef.current) return;
        const { latitude, longitude } = position.coords;
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          setLocationStatus({
            kind: 'geo_error',
            message: 'Received invalid location coordinates. Enter a 5-digit ZIP code instead.',
          });
          return;
        }

        const approxCoords = roundApproxCoords(latitude, longitude);
        setActiveLocation({ kind: 'device', coords: approxCoords });
        setLocationStatus({ kind: 'resolved_device' });
      },
      (error) => {
        if (!isMountedRef.current || requestId !== requestIdRef.current) return;
        setLocationStatus({
          kind: 'geo_error',
          message: getGeolocationErrorMessage(error?.code),
        });
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
    );
  }, []);

  const handleClearLocation = useCallback(() => {
    requestIdRef.current += 1;
    setZipInput('');
    setActiveLocation(null);
    setRadius(DEFAULT_RADIUS_MILES);
    setRememberZip(false);
    rememberZipRef.current = false;
    setRememberedZipValue(null);
    removeRememberedZip();
    setLocationStatus(
      selectedStateRef.current !== 'ALL'
        ? { kind: 'state_selected', state: selectedStateRef.current }
        : { kind: 'idle' },
    );
  }, []);

  const handleRememberZipChange = (checked: boolean) => {
    setRememberZip(checked);
    rememberZipRef.current = checked;
    if (!checked) {
      removeRememberedZip();
      setRememberedZipValue(null);
      return;
    }
    if (activeLocation?.kind === 'zip') {
      if (writeRememberedZip(activeLocation.zip)) {
        setRememberedZipValue(activeLocation.zip);
      }
    }
  };

  // ------------------------------------------------------------------ filters
  const isBusy = locationStatus.kind === 'loading_zip' || locationStatus.kind === 'loading_device';
  const isRadiusEnabled = activeLocation !== null;

  const { categoryAndLocation, matching: displayedDirectory } = useMemo(
    () =>
      filterMapResources(resources, {
        activeTab,
        selectedState,
        activeLocation,
        radius,
        directorySearch,
      }),
    [resources, activeTab, selectedState, activeLocation, radius, directorySearch],
  );

  // Map markers, directory cards, result counts, and CSV export all derive from `displayedDirectory`.
  const positionedData = useMemo(() => applyLocationOffset(displayedDirectory), [displayedDirectory]);

  const focusTarget = useMemo(
    () => (pinnedResourceId ? (positionedData.find((r) => r.id === pinnedResourceId) ?? null) : null),
    [pinnedResourceId, positionedData],
  );

  // Drop a pin that is no longer in the visible set.
  useEffect(() => {
    if (pinnedResourceId && !displayedDirectory.some((r) => r.id === pinnedResourceId)) {
      setPinnedResourceId(null);
    }
  }, [displayedDirectory, pinnedResourceId]);

  const { mapCenter, mapZoom, fitBoundsPoints } = useMemo(() => {
    if (activeLocation) {
      return {
        mapCenter: [activeLocation.coords.lat, activeLocation.coords.lng] as [number, number],
        mapZoom: 9,
        fitBoundsPoints: getRadiusBounds(activeLocation.coords, radius) as Array<[number, number]>,
      };
    }

    if (displayedDirectory.length > 0) {
      const avgLat = displayedDirectory.reduce((acc, r) => acc + r.lat, 0) / displayedDirectory.length;
      const avgLng = displayedDirectory.reduce((acc, r) => acc + r.lng, 0) / displayedDirectory.length;
      return {
        mapCenter: [avgLat, avgLng] as [number, number],
        mapZoom: selectedState !== 'ALL' ? 7 : DEFAULT_ZOOM,
        fitBoundsPoints: positionedData.map((r) => [r.displayLat, r.displayLng] as [number, number]),
      };
    }

    return {
      mapCenter: [MICHIGAN_CENTER.lat, MICHIGAN_CENTER.lng] as [number, number],
      mapZoom: DEFAULT_ZOOM,
      fitBoundsPoints: null,
    };
  }, [activeLocation, displayedDirectory, positionedData, radius, selectedState]);

  // Open the selected marker's popup once per explicit directory focus action.
  // Never reopen a popup that the user dismissed.
  useEffect(() => {
    if (directoryFocusSeq <= lastOpenedDirectorySeqRef.current || !pinnedResourceId) return;
    lastOpenedDirectorySeqRef.current = directoryFocusSeq;
    const marker = markerRefs.current.get(pinnedResourceId);
    if (marker) {
      marker.openPopup();
    }
  }, [directoryFocusSeq, pinnedResourceId]);

  // Synchronize accessible name and aria-pressed state on rendered DivIcon markers.
  useEffect(() => {
    positionedData.forEach((res) => {
      const marker = markerRefs.current.get(res.id);
      if (!marker) return;
      const pinned = pinnedResourceId === res.id;
      syncMarkerAccessibility(marker, getMarkerAccessibleLabel(res, pinned), pinned);
    });
  }, [positionedData, pinnedResourceId]);

  const activeLocationKey = activeLocation
    ? activeLocation.kind === 'zip'
      ? `zip:${activeLocation.zip}`
      : `device:${activeLocation.coords.lat},${activeLocation.coords.lng}`
    : 'none';
  const viewKey = `${activeTab}|${selectedState}|${activeLocationKey}|${radius}|${directoryFocusSeq}|${directorySearch.trim().toLowerCase()}|${displayedDirectory.length}`;

  // ------------------------------------------------------------------- export
  const handleExportCSV = () => {
    if (displayedDirectory.length === 0) return;

    const csv = buildResourcesCsv(displayedDirectory);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = url;

    const stateSlug = selectedState !== 'ALL' ? `-${selectedState.toLowerCase()}` : '';
    const locationSlug =
      activeLocation?.kind === 'zip'
        ? `-${activeLocation.zip}`
        : activeLocation?.kind === 'device'
          ? '-near-location'
          : '';
    const link = document.createElement('a');
    link.href = url;
    link.download = `connect-ms-${String(activeTab).toLowerCase()}${stateSlug}${locationSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      if (objectUrlRef.current === url) objectUrlRef.current = null;
    }, 1000);
  };

  const focusOnMap = (id: string) => {
    setPinnedResourceId(id);
    setDirectoryFocusSeq((seq) => seq + 1);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentColor = COLORS[activeTab as ResourceType] ?? COLORS.ALL;
  const resultLabel = displayedDirectory.length === 1 ? 'resource' : 'resources';
  const isDirectoryFiltered = directorySearch.trim().length > 0;
  const hasLocationOrDraft =
    activeLocation !== null ||
    zipInput.length > 0 ||
    isBusy ||
    rememberedZipValue !== null ||
    (locationStatus.kind !== 'idle' && locationStatus.kind !== 'state_selected');

  const selectedStateName = selectedState !== 'ALL' ? (STATE_NAMES[selectedState] ?? selectedState) : null;

  const activeLocationSummary = activeLocation
    ? activeLocation.kind === 'zip'
      ? `within ~${radius} mi of ZIP ${activeLocation.zip}`
      : `within ~${radius} mi of your approximate location`
    : null;

  const isErrorStatus =
    locationStatus.kind === 'invalid_zip' ||
    locationStatus.kind === 'not_found_zip' ||
    locationStatus.kind === 'unavailable_lookup' ||
    locationStatus.kind === 'geo_error';

  const canClearEmpty =
    activeLocation !== null || selectedState !== 'ALL' || isDirectoryFiltered;

  return (
    <div ref={mapSectionRef} className="w-full min-w-0">
      {/* -------------------------------------------------- location controls */}
      <section
        aria-labelledby="location-controls-heading"
        aria-busy={isBusy}
        className="mb-4 rounded-2xl border border-brand-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3
              id="location-controls-heading"
              className="flex items-center gap-2 text-base font-extrabold tracking-tight text-brand-800"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
              Location &amp; filters
            </h3>
            <p className="mt-0.5 text-xs font-medium text-muted">
              Browse by state, or search by 5-digit ZIP code or approximate device location. Choose &ldquo;All
              states&rdquo; to search across state lines.
            </p>
          </div>

          <div
            aria-live="polite"
            role="status"
            className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-brand-200 bg-mist px-3 py-1.5 text-xs font-bold text-brand-800"
          >
            {activeTab === 'ALL' ? (
              <span className="flex items-center -space-x-1" aria-hidden="true">
                {[ResourceType.SPECIALIST, ResourceType.REHAB, ResourceType.SUPPORT].map((t) => (
                  <span
                    key={t}
                    className="h-2.5 w-2.5 rounded-full border border-white"
                    style={{ backgroundColor: COLORS[t] }}
                  />
                ))}
              </span>
            ) : (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: currentColor }}
                aria-hidden="true"
              />
            )}
            <span>
              <strong className="tabular-nums text-accent-600">{displayedDirectory.length}</strong>
              {isDirectoryFiltered && (
                <span className="font-semibold text-muted"> of {categoryAndLocation.length}</span>
              )}{' '}
              {resultLabel}
            </span>
            {activeLocationSummary ? (
              <span className="text-brand-800">{activeLocationSummary}</span>
            ) : null}
            {selectedStateName ? (
              <span className="text-amber-900">in {selectedStateName}</span>
            ) : !activeLocationSummary ? (
              <span className="text-charcoal">shown</span>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          {/* ZIP search form — treated as a geographic filter, not a personal address form */}
          <form onSubmit={handleZipSubmit} noValidate autoComplete="off" className="min-w-0 lg:col-span-5">
            <label
              htmlFor="map-zip"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-charcoal"
            >
              ZIP code
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="map-zip"
                name="resource-zip-filter"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                maxLength={5}
                placeholder="e.g. 48201 or 02138"
                aria-invalid={locationStatus.kind === 'invalid_zip'}
                aria-describedby="map-zip-status"
                className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border-2 border-brand-200 bg-ivory px-3.5 py-2.5 text-sm font-semibold text-charcoal placeholder:text-muted/70 focus:border-brand-600 focus:bg-white focus:outline-none"
                value={zipInput}
                onChange={handleZipInputChange}
              />
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {locationStatus.kind === 'loading_zip' ? (
                  <>
                    <span
                      className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                      aria-hidden="true"
                    />
                    Searching…
                  </>
                ) : (
                  'Search'
                )}
              </button>
            </div>
          </form>

          {/* State filter */}
          <div className="min-w-0 sm:col-span-1 lg:col-span-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="map-state"
                className="block text-xs font-bold uppercase tracking-wider text-charcoal"
              >
                State filter
              </label>
              {selectedState !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => handleStateChange('ALL')}
                  className="text-xs font-bold text-brand-600 underline underline-offset-2 transition hover:text-brand-800"
                >
                  All states
                </button>
              )}
            </div>
            <select
              id="map-state"
              name="resource-state-filter"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              value={selectedState}
              onChange={(e) => handleStateChange(e.target.value)}
              className="min-h-[44px] w-full cursor-pointer rounded-xl border-2 border-brand-200 bg-ivory px-3 py-2.5 text-sm font-semibold text-charcoal focus:border-brand-600 focus:bg-white focus:outline-none"
            >
              <option value="ALL">All states</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st} &ndash; {STATE_NAMES[st] ?? st}
                </option>
              ))}
            </select>
          </div>

          {/* Radius slider */}
          <div className="min-w-0 lg:col-span-4">
            <label
              htmlFor="map-radius"
              className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-charcoal"
            >
              <span>Search radius</span>
              <span className={`tabular-nums ${isRadiusEnabled ? 'text-accent-600' : 'text-muted'}`}>
                {radius} miles
              </span>
            </label>
            <div className="flex min-h-[44px] flex-col justify-center rounded-xl border-2 border-brand-200/80 bg-ivory px-3.5 py-2">
              <input
                id="map-radius"
                type="range"
                min={MIN_RADIUS_MILES}
                max={MAX_RADIUS_MILES}
                step={RADIUS_STEP_MILES}
                disabled={!isRadiusEnabled}
                aria-describedby="map-radius-hint"
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-brand-200 accent-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
              />
              <div className="mt-1 flex justify-between text-[11px] font-semibold text-muted tabular-nums">
                <span>{MIN_RADIUS_MILES} mi</span>
                <span>{MAX_RADIUS_MILES} mi</span>
              </div>
            </div>
            <p id="map-radius-hint" className="mt-1 text-xs font-medium text-muted">
              {isRadiusEnabled
                ? 'Distances are approximate straight-line miles.'
                : 'Search a valid ZIP or use your location to enable radius filtering.'}
            </p>
          </div>
        </div>

        {/* Action row: Use my location, Clear location, Remember ZIP */}
        <div className="mt-4 flex flex-col gap-3 border-t border-brand-200/70 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={isBusy}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-brand-300 bg-mist px-4 py-2 text-sm font-bold text-brand-800 transition hover:border-brand-600 hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {locationStatus.kind === 'loading_device' ? (
                <>
                  <span
                    className="h-4 w-4 animate-spin rounded-full border-2 border-brand-300 border-t-brand-700"
                    aria-hidden="true"
                  />
                  Requesting location…
                </>
              ) : (
                <>
                  <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M12 2v3m0 14v3m10-10h-3M5 12H2" />
                    <circle cx="12" cy="12" r="4" strokeWidth="2.2" />
                  </svg>
                  Use my location
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClearLocation}
              disabled={!hasLocationOrDraft}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-bold text-charcoal transition hover:border-brand-300 hover:bg-mist disabled:cursor-not-allowed disabled:opacity-45"
            >
              Clear location
            </button>
          </div>

          <label
            htmlFor="remember-zip"
            className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl px-1 py-1.5 text-xs font-semibold leading-snug text-charcoal sm:max-w-sm sm:items-center"
          >
            <input
              id="remember-zip"
              type="checkbox"
              checked={rememberZip}
              onChange={(e) => handleRememberZipChange(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-brand-300 accent-brand-600 sm:mt-0"
            />
            <span>
              Remember my ZIP on this device
              <span className="block font-medium text-muted">
                {rememberedZipValue
                  ? `Saved home ZIP: ${rememberedZipValue}. Retained while browsing other states; uncheck or click Clear location to remove.`
                  : 'Saves only a manually searched ZIP. Device location is not saved.'}
              </span>
            </span>
          </label>
        </div>

        {/* Status / error feedback */}
        <div
          id="map-zip-status"
          role={isErrorStatus ? 'alert' : 'status'}
          aria-live={isErrorStatus ? 'assertive' : 'polite'}
          className="mt-3 min-h-[1.25rem]"
        >
          {locationStatus.kind === 'state_selected' && (
            <p className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
              <span>
                Showing resources in <strong>{STATE_NAMES[locationStatus.state] ?? locationStatus.state}</strong>. Enter a
                ZIP code to narrow results inside this state.
              </span>
              <button
                type="button"
                onClick={() => handleStateChange('ALL')}
                className="font-bold text-brand-800 underline underline-offset-2 hover:text-brand-950"
              >
                All states
              </button>
            </p>
          )}

          {locationStatus.kind === 'loading_zip' && (
            <p className="rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs font-semibold text-brand-900">
              Looking up ZIP code {locationStatus.zip} using the local lookup dataset…
            </p>
          )}

          {locationStatus.kind === 'loading_device' && (
            <p className="rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs font-semibold text-brand-900">
              Waiting for browser location permission… Approximate device location is used for searching and is not
              saved.
            </p>
          )}

          {locationStatus.kind === 'resolved_zip' && (
            <p className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              <span>
                Showing approximate matches within <strong>{radius} miles</strong> of ZIP{' '}
                <strong className="tabular-nums">{locationStatus.zip}</strong> (
                {locationStatus.source === 'regional' ? 'regional lookup' : 'U.S. Census 2025 ZCTA center point'})
                {selectedStateName ? (
                  <>
                    {' '}
                    restricted to <strong>{selectedStateName}</strong>
                  </>
                ) : null}
                .
                {categoryAndLocation.length === 0 ? (
                  <span className="ml-1 font-bold text-amber-900">
                    {selectedStateName
                      ? `No listed resources in ${selectedStateName} match the selected ZIP code and search radius. Try selecting All states, increasing the radius, or entering another ZIP code.`
                      : 'No listed resources match this search.'}
                  </span>
                ) : displayedDirectory.length === 0 ? (
                  <span className="ml-1 font-bold text-amber-900">
                    No listed resources match the current directory search.
                  </span>
                ) : null}
              </span>
              {selectedState !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => handleStateChange('ALL')}
                  className="font-bold text-brand-800 underline underline-offset-2 hover:text-brand-950"
                >
                  Search all states
                </button>
              )}
            </p>
          )}

          {locationStatus.kind === 'resolved_device' && (
            <p className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              <span>
                Using your approximate device location within <strong>{radius} miles</strong>
                {selectedStateName ? ` restricted to ${selectedStateName}` : ''}. Approximate device location is used
                for searching and is not saved; map tiles load from OpenStreetMap.
                {displayedDirectory.length === 0 && (
                  <span className="ml-1 font-bold text-amber-900">
                    No listed resources match this search.
                  </span>
                )}
              </span>
              {selectedState !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => handleStateChange('ALL')}
                  className="font-bold text-brand-800 underline underline-offset-2 hover:text-brand-950"
                >
                  Search all states
                </button>
              )}
            </p>
          )}

          {locationStatus.kind === 'invalid_zip' && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900">
              {locationStatus.message} No ZIP radius filter is applied.
            </p>
          )}

          {locationStatus.kind === 'not_found_zip' && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
              {locationStatus.message}{' '}
              {selectedStateName
                ? `Showing ${selectedStateName} results without a ZIP radius filter.`
                : 'No ZIP radius filter is applied.'}
            </p>
          )}

          {locationStatus.kind === 'unavailable_lookup' && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
              {locationStatus.message}{' '}
              {selectedStateName
                ? `Showing ${selectedStateName} results without a ZIP radius filter.`
                : 'No ZIP radius filter is applied.'}
            </p>
          )}

          {locationStatus.kind === 'geo_error' && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900">
              {locationStatus.message}
            </p>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------ the map */}
      <div className="relative w-full overflow-hidden rounded-2xl border border-brand-200/80 bg-white shadow-lg">
        <div className="relative h-[440px] w-full overflow-hidden sm:h-[460px] md:h-[540px]">
          {isLoading && (
            <div className="absolute inset-0 z-[500] flex flex-col items-center justify-center bg-stone-900/30 p-6 backdrop-blur-sm">
              <div className="animate-scale-in flex max-w-sm flex-col items-center rounded-2xl border border-stone-200 bg-white/95 p-6 text-center shadow-2xl">
                <div className="relative mb-4 h-12 w-12">
                  <div className="absolute inset-0 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
                </div>
                <h3 className="mb-1 text-base font-extrabold text-stone-900">Loading map resources</h3>
                <p className="text-xs font-medium leading-relaxed text-stone-600">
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
              fitBoundsPoints={fitBoundsPoints}
              focusTarget={focusTarget}
              directoryFocusSeq={directoryFocusSeq}
              viewKey={viewKey}
            />

            {activeLocation && (
              <>
                <Pane name="search-radius" style={{ zIndex: 350, pointerEvents: 'none' }}>
                  <Circle
                    center={[activeLocation.coords.lat, activeLocation.coords.lng]}
                    radius={radius * METERS_PER_MILE}
                    interactive={false}
                    pathOptions={{
                      color: '#ea580c',
                      weight: 1.5,
                      dashArray: '6 6',
                      fillColor: '#fb923c',
                      fillOpacity: 0.08,
                    }}
                  />
                </Pane>
                <Pane name="search-center" style={{ zIndex: 450 }}>
                  <CircleMarker
                    center={[activeLocation.coords.lat, activeLocation.coords.lng]}
                    radius={5}
                    pathOptions={{
                      color: '#ffffff',
                      weight: 2,
                      fillColor: '#134e4a',
                      fillOpacity: 0.95,
                    }}
                  >
                    <Popup>
                      <p className="max-w-[210px] text-xs font-semibold leading-snug text-charcoal">
                        {activeLocation.kind === 'zip'
                          ? `Approximate center for ZIP ${activeLocation.zip} (${radius} mi radius).`
                          : `Approximate device location (${radius} mi radius). Not saved.`}
                      </p>
                    </Popup>
                  </CircleMarker>
                </Pane>
              </>
            )}

            {positionedData.map((res) => {
              const pinned = pinnedResourceId === res.id;
              const categoryAccent = getCategoryAccentColor(res.type);
              const markerTitle = getMarkerAccessibleLabel(res, pinned);

              return (
                <Marker
                  key={res.id}
                  position={[res.displayLat, res.displayLng]}
                  icon={getCategoryDivIcon(res.type, pinned)}
                  keyboard={true}
                  title={markerTitle}
                  alt={markerTitle}
                  zIndexOffset={pinned ? 1000 : 0}
                  ref={(instance) => {
                    if (instance) {
                      markerRefs.current.set(res.id, instance);
                      syncMarkerAccessibility(instance, markerTitle, pinned);
                    } else {
                      markerRefs.current.delete(res.id);
                    }
                  }}
                  eventHandlers={{
                    mouseover: (e) => {
                      e.target.openPopup();
                    },
                    click: (e) => {
                      setPinnedResourceId(res.id);
                      e.target.openPopup();
                    },
                  }}
                >
                  <Popup
                    closeButton={true}
                    autoPan={true}
                    autoPanPaddingTopLeft={[12, 92]}
                    autoPanPaddingBottomRight={[12, 56]}
                    maxWidth={260}
                    minWidth={200}
                    className="custom-ms-popup"
                  >
                    <div className="w-[224px] max-w-[calc(100vw-88px)] sm:w-56">
                      <h3 className="mb-1 break-words pr-9 text-sm font-extrabold leading-tight text-brand-800">
                        {res.name}
                      </h3>
                      <p className="mb-2 break-words pr-7 text-xs font-medium leading-snug text-muted">
                        {[res.address, res.city, getResourceState(res), res.zip].filter(Boolean).join(', ')}
                      </p>

                      <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1 rounded-md border-[1.5px] bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-charcoal"
                          style={{ borderColor: categoryAccent }}
                        >
                          <ResourceCategoryIcon
                            type={res.type}
                            className="h-3 w-3 shrink-0 text-brand-800"
                            strokeWidth={2.3}
                          />
                          {res.type}
                        </span>
                        {res.distanceMiles !== undefined && (
                          <span className="rounded bg-ivory px-2 py-0.5 text-[11px] font-bold text-charcoal ring-1 ring-brand-200 tabular-nums">
                            {formatApproxDistance(res.distanceMiles)}
                          </span>
                        )}
                        {pinned && (
                          <span className="text-[10px] font-black uppercase tracking-wider text-brand-600">
                            Pinned
                          </span>
                        )}
                      </div>

                      <p className="mb-3 border-l-2 border-brand-200 pl-2 text-xs italic leading-relaxed text-charcoal line-clamp-3">
                        {res.description}
                      </p>

                      {res.phone && (
                        <a
                          href={`tel:${res.phone.replace(/[^\d+]/g, '')}`}
                          className="mb-2 inline-flex min-h-[36px] items-center text-xs font-bold text-brand-600 underline underline-offset-2 hover:text-brand-800"
                        >
                          {res.phone}
                        </a>
                      )}

                      {res.url && (
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ms-popup-cta flex min-h-[44px] w-full items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-brand-700"
                        >
                          View details
                        </a>
                      )}

                      {res.offset && (
                        <p className="mt-2 text-[11px] leading-tight text-muted">
                          Marker nudged slightly to separate it from others at the same address.
                        </p>
                      )}
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

        {/* Compact category legend shown when All Resources is active (kept outside the map canvas) */}
        {activeTab === 'ALL' && (
          <div
            aria-label="Map marker legend"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-brand-200/80 bg-white px-4 py-2 text-xs font-semibold text-charcoal"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Markers:</span>
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {CATEGORY_LEGEND_ITEMS.map((item) => (
                <li key={item.type} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 bg-white shadow-xs"
                    style={{ borderColor: item.color }}
                    aria-hidden="true"
                  >
                    <ResourceCategoryIcon type={item.type} className="h-3.5 w-3.5 text-brand-800" strokeWidth={2.2} />
                  </span>
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Map footer bar with approximate-location disclosure and external map tile attribution */}
        <div className="flex flex-col gap-2 border-t border-brand-200/80 bg-mist/70 px-4 py-2.5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p className="leading-snug">
            Distances and locations are approximate straight-line estimates. Approximate device location is used for
            searching and is not saved. Map tiles are loaded externally from{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-800 underline underline-offset-2 hover:text-brand-600"
            >
              OpenStreetMap
            </a>{' '}
            contributors.
          </p>
          {pinnedResourceId && (
            <button
              type="button"
              onClick={() => setPinnedResourceId(null)}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg border border-brand-200 bg-white px-3 py-1.5 text-xs font-bold text-charcoal transition hover:border-brand-400 hover:text-brand-800"
            >
              Clear pinned view
            </button>
          )}
        </div>
      </div>

      {/* ---------------------------------------------------------- directory */}
      <section
        aria-labelledby="directory-heading"
        className="mt-8 rounded-2xl border border-brand-200 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div className="min-w-0">
            <h3
              id="directory-heading"
              className="flex flex-wrap items-center gap-2 text-lg font-extrabold tracking-tight text-brand-800 sm:text-xl"
            >
              {TYPE_LABELS[activeTab] ?? 'Resources'} directory
              <span className="rounded-full border border-brand-200 bg-mist px-2.5 py-0.5 text-xs font-bold tabular-nums text-accent-600">
                {displayedDirectory.length}
                {isDirectoryFiltered ? (
                  <span className="font-semibold text-muted"> of {categoryAndLocation.length}</span>
                ) : null}
              </span>
            </h3>
            <p className="mt-1 text-xs font-medium text-muted">
              {activeLocation
                ? 'Sorted by approximate distance. Directory search filters only the text of these current results without changing ZIP, radius, or state.'
                : 'Directory search filters only the text of these current results without changing ZIP, radius, or state.'}
            </p>
          </div>

          <div className="flex w-full flex-col items-stretch gap-2.5 sm:flex-row sm:items-center md:w-auto">
            <label htmlFor="directory-search" className="sr-only">
              Filter the directory by name, clinic, city, state or ZIP code
            </label>
            <input
              id="directory-search"
              name="resource-directory-filter"
              type="search"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              placeholder="Filter current results…"
              aria-describedby={isDirectoryFiltered ? 'directory-filter-status' : undefined}
              value={directorySearch}
              onChange={(e) => setDirectorySearch(e.target.value)}
              className="min-h-[44px] w-full min-w-0 rounded-xl border-2 border-brand-200 bg-ivory px-3.5 py-2.5 text-sm font-medium text-charcoal outline-none transition placeholder:text-muted/70 focus:border-brand-600 focus:bg-white sm:w-64"
            />
            {isDirectoryFiltered && (
              <button
                type="button"
                onClick={() => setDirectorySearch('')}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-xl border-2 border-brand-300 bg-mist px-3.5 py-2 text-xs font-bold text-brand-800 transition hover:border-brand-600 hover:bg-brand-100"
              >
                Clear directory search
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={displayedDirectory.length === 0}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-brand-600"
            >
              <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                />
              </svg>
              Export CSV
            </button>
          </div>
        </div>

        {isDirectoryFiltered && (
          <div
            id="directory-filter-status"
            role="status"
            aria-live="polite"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950"
          >
            <span>
              Directory keyword filter active: showing{' '}
              <strong className="tabular-nums">{displayedDirectory.length}</strong> of{' '}
              <strong className="tabular-nums">{categoryAndLocation.length}</strong> results matching{' '}
              <span className="font-bold">&ldquo;{directorySearch.trim()}&rdquo;</span>.
              {activeLocationSummary ? ` ${activeLocationSummary}.` : ''}
            </span>
            <button
              type="button"
              onClick={() => setDirectorySearch('')}
              className="font-bold text-brand-800 underline underline-offset-2 hover:text-brand-950"
            >
              Clear directory search
            </button>
          </div>
        )}

        {isLoading ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-10 text-center sm:px-6"
          >
            <p className="text-base font-bold text-stone-900">No matching resources found</p>
            <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-stone-600">
              {isDirectoryFiltered
                ? `No entries match “${directorySearch.trim()}” under the current filters.`
                : activeLocation?.kind === 'zip' && selectedStateName
                  ? `No listed resources in ${selectedStateName} match the selected ZIP code and search radius. Try selecting All states, increasing the radius, or entering another ZIP code.`
                  : activeLocation?.kind === 'zip'
                    ? `There are no listed ${TYPE_LABELS[activeTab]?.toLowerCase() ?? 'resources'} within ~${radius} miles of ZIP ${activeLocation.zip}.`
                    : activeLocation?.kind === 'device'
                      ? `There are no listed ${TYPE_LABELS[activeTab]?.toLowerCase() ?? 'resources'} within ~${radius} miles of your approximate location${selectedStateName ? ` in ${selectedStateName}` : ''}.`
                      : selectedStateName
                        ? `There are no listed ${TYPE_LABELS[activeTab]?.toLowerCase() ?? 'resources'} in ${selectedStateName}.`
                        : 'Try adjusting your category or filters to see available listings.'}
            </p>
            {canClearEmpty && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {activeLocation && radius < MAX_RADIUS_MILES && (
                  <button
                    type="button"
                    onClick={() => setRadius(MAX_RADIUS_MILES)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-700"
                  >
                    Widen radius to {MAX_RADIUS_MILES} mi
                  </button>
                )}
                {selectedState !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => handleStateChange('ALL')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-800 transition hover:border-brand-400"
                  >
                    Search all states
                  </button>
                )}
                {activeLocation && (
                  <button
                    type="button"
                    onClick={handleClearLocation}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-800 transition hover:border-brand-400"
                  >
                    Clear location
                  </button>
                )}
                {isDirectoryFiltered && (
                  <button
                    type="button"
                    onClick={() => setDirectorySearch('')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-800 transition hover:border-brand-400"
                  >
                    Clear directory search
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <ul className="grid max-h-[600px] grid-cols-1 gap-4 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {displayedDirectory.map((item) => {
              const pinned = pinnedResourceId === item.id;
              return (
                <li key={item.id} className="min-w-0">
                  <article
                    className={`flex h-full flex-col justify-between rounded-xl border p-4 transition-all duration-200 ${
                      pinned
                        ? 'border-brand-600 bg-mist shadow-sm ring-2 ring-brand-600/20'
                        : 'border-brand-200/90 bg-white hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="mb-1.5 flex items-start justify-between gap-2">
                        <h4 className="break-words text-sm font-extrabold leading-snug text-brand-800">
                          {item.name}
                        </h4>
                        {pinned && (
                          <span className="shrink-0 rounded bg-brand-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            Pinned
                          </span>
                        )}
                      </div>

                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1 rounded-md border-[1.5px] bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-charcoal"
                          style={{ borderColor: getCategoryAccentColor(item.type) }}
                        >
                          <ResourceCategoryIcon
                            type={item.type}
                            className="h-3 w-3 shrink-0 text-brand-800"
                            strokeWidth={2.3}
                          />
                          {item.type}
                        </span>
                        {item.distanceMiles !== undefined && (
                          <span className="rounded bg-ivory px-2 py-0.5 text-xs font-bold text-charcoal ring-1 ring-brand-200 tabular-nums">
                            {formatApproxDistance(item.distanceMiles)} away
                          </span>
                        )}
                      </div>

                      {item.address && (
                        <p className="mb-1 break-words text-xs font-medium text-charcoal">{item.address}</p>
                      )}
                      <p className="mb-2 break-words text-xs font-semibold text-muted">
                        {[item.city, getResourceState(item), item.zip].filter(Boolean).join(', ')}
                      </p>
                      <p className="mb-3 break-words border-l-2 border-brand-200 pl-2 text-xs italic leading-relaxed text-muted line-clamp-2">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-brand-200/70 pt-2.5">
                      <button
                        type="button"
                        onClick={() => focusOnMap(item.id)}
                        aria-pressed={pinned}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-brand-600 transition hover:bg-mist hover:text-brand-800"
                      >
                        <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2.2"
                            d="M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                          />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        {pinned ? 'Pinned on map' : 'Show on map'}
                      </button>

                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center rounded-lg px-2 text-xs font-bold text-charcoal underline underline-offset-2 transition hover:bg-mist hover:text-brand-600"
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
