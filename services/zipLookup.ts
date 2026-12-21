import { MI_ZIPS } from '../constants';
import { Resource, ResourceFilter, SubmissionStatus } from '../types';

export interface ZipCoords {
  lat: number;
  lng: number;
}

export type ZipLookupResult =
  | { status: 'found'; zip: string; coords: ZipCoords; source: 'regional' | 'census' }
  | { status: 'invalid'; zip: string }
  | { status: 'not_found'; zip: string }
  | { status: 'unavailable'; zip: string }
  | { status: 'aborted'; zip: string };

const ZCTA_ASSET_URL = '/data/zcta-2025.json';
const FIVE_DIGIT_ZIP_RE = /^\d{5}$/;
export const REMEMBERED_ZIP_STORAGE_KEY = 'connect_ms_remembered_zip';

type ZctaMap = Map<string, ZipCoords>;

let cachedZctaMap: ZctaMap | null = null;
let inFlightZctaLoad: Promise<ZctaMap> | null = null;

export const normalizeZipInput = (raw: string): string => raw.replace(/\D/g, '').slice(0, 5);

export const isValidZipFormat = (zip: string): boolean => FIVE_DIGIT_ZIP_RE.test(zip);

export const isValidCoords = (lat: unknown, lng: unknown): boolean =>
  typeof lat === 'number' &&
  typeof lng === 'number' &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -90 &&
  lat <= 90 &&
  lng >= -180 &&
  lng <= 180;

/**
 * Rounds coordinates to two decimal places (~0.7 mile precision at mid-latitudes)
 * so approximate device location is never held at street-level precision.
 */
export const roundApproxCoords = (lat: number, lng: number): ZipCoords => {
  const clean = (value: number) => {
    const rounded = Math.round(value * 100) / 100;
    return Object.is(rounded, -0) ? 0 : rounded;
  };
  return { lat: clean(lat), lng: clean(lng) };
};

export const getRegionalZipCoords = (zip: string): ZipCoords | null => {
  if (!isValidZipFormat(zip)) return null;
  const entry = MI_ZIPS[zip];
  if (!entry || !isValidCoords(entry.lat, entry.lng)) return null;
  return { lat: entry.lat, lng: entry.lng };
};

/**
 * Parses and validates the same-origin Census ZCTA lookup payload.
 * Preserves leading zeros on 5-digit string keys and drops any malformed entries.
 */
export const parseZctaPayload = (payload: unknown): ZctaMap => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid ZCTA lookup payload.');
  }
  const container = (payload as { zctas?: unknown }).zctas;
  if (!container || typeof container !== 'object' || Array.isArray(container)) {
    throw new Error('Missing ZCTA coordinate table.');
  }

  const map: ZctaMap = new Map();
  for (const [key, value] of Object.entries(container as Record<string, unknown>)) {
    if (!FIVE_DIGIT_ZIP_RE.test(key) || !Array.isArray(value) || value.length !== 2) continue;
    const [lat, lng] = value;
    if (!isValidCoords(lat, lng)) continue;
    map.set(key, { lat, lng });
  }

  if (map.size === 0) {
    throw new Error('ZCTA lookup table contained no valid records.');
  }
  return map;
};

const loadCensusZctaMap = async (): Promise<ZctaMap> => {
  if (cachedZctaMap) return cachedZctaMap;
  if (inFlightZctaLoad) return inFlightZctaLoad;

  inFlightZctaLoad = (async () => {
    try {
      const response = await fetch(ZCTA_ASSET_URL, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`ZCTA lookup asset returned HTTP ${response.status}.`);
      }
      const raw: unknown = await response.json();
      const parsed = parseZctaPayload(raw);
      cachedZctaMap = parsed;
      return parsed;
    } finally {
      // Allow a retry if loading failed; cachedZctaMap preserves successes.
      inFlightZctaLoad = null;
    }
  })();

  return inFlightZctaLoad;
};

/**
 * Deterministic, offline-capable same-origin ZIP lookup:
 * 1. Validates strict 5-digit format (preserving leading zeros).
 * 2. Checks bundled MI_ZIPS immediately with no network request.
 * 3. Lazily fetches and caches /data/zcta-2025.json for all other U.S. ZCTAs.
 */
export const lookupZipCoords = async (
  rawZip: string,
  options?: { isCancelled?: () => boolean },
): Promise<ZipLookupResult> => {
  const zip = rawZip.trim();
  if (!isValidZipFormat(zip)) {
    return { status: 'invalid', zip };
  }

  const regional = getRegionalZipCoords(zip);
  if (regional) {
    return { status: 'found', zip, coords: regional, source: 'regional' };
  }

  let zctaMap: ZctaMap;
  try {
    zctaMap = await loadCensusZctaMap();
  } catch {
    if (options?.isCancelled?.()) return { status: 'aborted', zip };
    return { status: 'unavailable', zip };
  }

  if (options?.isCancelled?.()) {
    return { status: 'aborted', zip };
  }

  const match = zctaMap.get(zip);
  if (!match) {
    return { status: 'not_found', zip };
  }

  return { status: 'found', zip, coords: match, source: 'census' };
};

/** Reads the user's optionally remembered manual ZIP code from localStorage. */
export const readRememberedZip = (): string | null => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(REMEMBERED_ZIP_STORAGE_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!isValidZipFormat(trimmed)) {
      localStorage.removeItem(REMEMBERED_ZIP_STORAGE_KEY);
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
};

/** Persists a manually selected, resolved 5-digit ZIP code only. */
export const writeRememberedZip = (zip: string): boolean => {
  if (!isValidZipFormat(zip)) return false;
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(REMEMBERED_ZIP_STORAGE_KEY, zip);
    return true;
  } catch {
    return false;
  }
};

export const removeRememberedZip = (): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(REMEMBERED_ZIP_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors (e.g., restricted browsing modes).
  }
};

export const DEFAULT_RADIUS_MILES = 50;
export const MIN_RADIUS_MILES = 5;
export const MAX_RADIUS_MILES = 150;
export const RADIUS_STEP_MILES = 5;

export const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  DC: 'District of Columbia',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
};

export const stateFromZip = (zip: string): string => {
  const z = (zip || '').trim();
  if (z.startsWith('48') || z.startsWith('49')) return 'MI';
  if (z.startsWith('43') || z.startsWith('44') || z.startsWith('45')) return 'OH';
  if (z.startsWith('46') || z.startsWith('47')) return 'IN';
  if (z.startsWith('60') || z.startsWith('61') || z.startsWith('62')) return 'IL';
  if (z.startsWith('53') || z.startsWith('54')) return 'WI';
  return 'MI';
};

/** Normalises "MI", "mi", "MI - Michigan" or "Michigan" to a two-letter code. */
export const normalizeState = (raw?: string): string | null => {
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
 * Prefers the sheet's State column, then a strict "…, XX 48150" match, and only then the zip prefix.
 */
export const getResourceState = (r: Resource): string => {
  if (!r) return 'MI';

  const explicit = normalizeState(r.state);
  if (explicit) return explicit;

  const postal = (r.address || '').match(/,\s*([A-Z]{2})\s+\d{5}/);
  if (postal) return postal[1];

  const trailing = (r.address || '').match(/,\s*([A-Z]{2})\s*$/);
  if (trailing) return trailing[1];

  return stateFromZip(r.zip);
};

export const getDistanceInMiles = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export type ActiveLocation =
  | {
      kind: 'zip';
      zip: string;
      coords: ZipCoords;
      source: 'regional' | 'census';
    }
  | {
      kind: 'device';
      coords: ZipCoords;
    };

export type ResourceWithDistance = Resource & { distanceMiles?: number };

export interface MapFilterParams {
  activeTab: ResourceFilter;
  selectedState: string;
  activeLocation: ActiveLocation | null;
  radius: number;
  directorySearch: string;
}

/** Filters approved resources consistently for the map, directory, result count, and CSV export. */
export const filterMapResources = (
  resources: Resource[],
  params: MapFilterParams,
): {
  categoryAndLocation: ResourceWithDistance[];
  matching: ResourceWithDistance[];
} => {
  let base: ResourceWithDistance[] = resources.filter(
    (r) => (params.activeTab === 'ALL' || r.type === params.activeTab) && r.status === SubmissionStatus.APPROVED,
  );

  if (params.selectedState !== 'ALL') {
    base = base.filter((r) => getResourceState(r) === params.selectedState);
  }

  if (params.activeLocation) {
    base = base
      .map((r) => ({
        ...r,
        distanceMiles: getDistanceInMiles(
          params.activeLocation!.coords.lat,
          params.activeLocation!.coords.lng,
          r.lat,
          r.lng,
        ),
      }))
      .filter((r) => r.distanceMiles <= params.radius)
      .sort((a, b) => a.distanceMiles - b.distanceMiles);
  }

  const q = params.directorySearch.trim().toLowerCase();
  if (!q) {
    return { categoryAndLocation: base, matching: base };
  }

  const matching = base.filter((r) =>
    [r.name, r.address, r.city, getResourceState(r), r.description, r.zip].some((field) =>
      (field || '').toLowerCase().includes(q),
    ),
  );
  return { categoryAndLocation: base, matching };
};

export interface StateSelectionTransition {
  selectedState: string;
  resetLocation: boolean;
  shouldInvalidateRequests: boolean;
  nextRadius?: number;
  clearZipInput: boolean;
  clearPinnedResource: boolean;
  clearDirectorySearch: boolean;
}

/** Computes filter side-effects when changing the state dropdown. */
export const getStateSelectionTransition = (
  currentState: string,
  nextState: string,
): StateSelectionTransition => {
  if (nextState === currentState) {
    return {
      selectedState: nextState,
      resetLocation: false,
      shouldInvalidateRequests: false,
      clearZipInput: false,
      clearPinnedResource: false,
      clearDirectorySearch: false,
    };
  }

  if (nextState === 'ALL') {
    // Switching back to All states removes only the state restriction and preserves any active ZIP/radius search.
    return {
      selectedState: 'ALL',
      resetLocation: false,
      shouldInvalidateRequests: false,
      clearZipInput: false,
      clearPinnedResource: false,
      clearDirectorySearch: false,
    };
  }

  // Switching to a different named state starts a clean statewide browse.
  return {
    selectedState: nextState,
    resetLocation: true,
    shouldInvalidateRequests: true,
    nextRadius: DEFAULT_RADIUS_MILES,
    clearZipInput: true,
    clearPinnedResource: true,
    clearDirectorySearch: true,
  };
};

/** Builds RFC 4180 CSV content matching the exact displayed directory rows. */
export const buildResourcesCsv = (rowsData: ResourceWithDistance[]): string => {
  const escape = (val: string | number | undefined) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Name',
    'Type',
    'Address',
    'City',
    'State',
    'Zip Code',
    'Phone',
    'Latitude',
    'Longitude',
    'URL',
    'Description',
  ];
  const rows = rowsData.map((r) =>
    [r.name, r.type, r.address, r.city, getResourceState(r), r.zip, r.phone, r.lat, r.lng, r.url, r.description]
      .map(escape)
      .join(','),
  );
  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
};

/** Test-only helper to clear the in-memory ZCTA cache. */
export const resetZipLookupCache = (): void => {
  cachedZctaMap = null;
  inFlightZctaLoad = null;
};
