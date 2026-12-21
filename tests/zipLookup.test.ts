import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_RADIUS_MILES,
  REMEMBERED_ZIP_STORAGE_KEY,
  buildResourcesCsv,
  filterMapResources,
  getResourceState,
  getStateSelectionTransition,
  isValidZipFormat,
  lookupZipCoords,
  normalizeZipInput,
  parseZctaPayload,
  readRememberedZip,
  removeRememberedZip,
  resetZipLookupCache,
  roundApproxCoords,
  writeRememberedZip,
} from '../services/zipLookup.ts';
import {
  REHAB_CSV_DATA,
  REHAB_LIVE_CSV_URL,
  SPECIALISTS_LIVE_CSV_URL,
  SUPPORT_GROUPS_CSV_DATA,
  SUPPORT_GROUPS_LIVE_CSV_URL,
  TREATMENTS_CSV_DATA,
  TREATMENTS_LIVE_CSV_URL,
  TRIALS_LIVE_CSV_URL,
} from '../constants.ts';
import { ResourceType } from '../types.ts';
import { CSVService } from '../services/csvService.ts';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return store;
}

async function run() {
  const rawDataset = await fs.readFile(path.resolve(process.cwd(), 'public/data/zcta-2025.json'), 'utf8');
  const parsedDatasetJson: unknown = JSON.parse(rawDataset);

  // 1. Real Census dataset validation
  const zctaMap = parseZctaPayload(parsedDatasetJson);
  assert.equal(zctaMap.size, 33791, 'Expected 33,791 validated Census 2025 ZCTA records');
  const leadingZeros = Array.from(zctaMap.keys()).filter((k) => k.startsWith('0'));
  assert.equal(leadingZeros.length, 2583, 'Expected 2,583 leading-zero ZCTA codes');
  assert.deepEqual(zctaMap.get('00601'), { lat: 18.180555, lng: -66.749961 });
  assert.deepEqual(zctaMap.get('02138'), { lat: 42.379637, lng: -71.135152 });
  assert.deepEqual(zctaMap.get('90210'), { lat: 34.100517, lng: -118.41463 });

  // 2. Malformed payload filtering & rejection
  assert.throws(() => parseZctaPayload(null));
  assert.throws(() => parseZctaPayload({}));
  assert.throws(() => parseZctaPayload({ zctas: { bad: [10, 20], '12345': [999, 0] } }));
  const filtered = parseZctaPayload({
    zctas: {
      '01001': [42.062368, -72.625754],
      '1234': [40, -70],
      '99999': [Number.NaN, -70],
      '88888': [40, 200],
    },
  });
  assert.equal(filtered.size, 1);
  assert.ok(filtered.has('01001'));

  // 3. Normalization, validation, and coordinate rounding
  assert.equal(normalizeZipInput('02138-1234'), '02138');
  assert.equal(normalizeZipInput('ab48cd2019'), '48201');
  assert.equal(isValidZipFormat('02138'), true);
  assert.equal(isValidZipFormat('482'), false);
  assert.equal(isValidZipFormat('482011'), false);
  assert.equal(isValidZipFormat('abcde'), false);
  assert.deepEqual(roundApproxCoords(42.347123, -83.064987), { lat: 42.35, lng: -83.06 });
  assert.ok(!Object.is(roundApproxCoords(-0.001, 0.001).lat, -0));

  // 4. Lazy loading, MI_ZIPS fast path, caching, retry after failure, and cancellation
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  try {
    resetZipLookupCache();
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response(rawDataset, { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    // Regional hit never fetches Census asset
    const detroit = await lookupZipCoords('48201');
    assert.equal(detroit.status, 'found');
    assert.equal(detroit.source, 'regional');
    assert.equal(fetchCalls, 0, 'MI_ZIPS lookup must not trigger network fetch');

    // Invalid format never fetches
    const bad = await lookupZipCoords('482');
    assert.equal(bad.status, 'invalid');
    assert.equal(fetchCalls, 0);

    // Leading-zero non-regional ZIP lazily loads and caches Census asset
    const cambridge = await lookupZipCoords('02138');
    assert.equal(cambridge.status, 'found');
    assert.equal(cambridge.source, 'census');
    assert.equal(cambridge.zip, '02138');
    assert.equal(fetchCalls, 1);

    // Subsequent Census lookup uses memory cache
    const beverlyHills = await lookupZipCoords('90210');
    assert.equal(beverlyHills.status, 'found');
    assert.equal(beverlyHills.source, 'census');
    assert.equal(fetchCalls, 1, 'Census dataset must be cached in memory');

    // Unassigned / PO-box-only 5-digit ZIP returns not_found
    const missing = await lookupZipCoords('00000');
    assert.equal(missing.status, 'not_found');
    assert.equal(fetchCalls, 1);

    // Cancellation prevents stale result delivery
    const aborted = await lookupZipCoords('10001', { isCancelled: () => true });
    assert.equal(aborted.status, 'aborted');

    // Unavailable lookup does not break MI_ZIPS and allows retry once recovered
    resetZipLookupCache();
    fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response('server error', { status: 503 });
    }) as typeof fetch;

    const regionalOffline = await lookupZipCoords('48150');
    assert.equal(regionalOffline.status, 'found');
    assert.equal(regionalOffline.source, 'regional');
    assert.equal(fetchCalls, 0);

    const unavailable = await lookupZipCoords('90210');
    assert.equal(unavailable.status, 'unavailable');
    assert.equal(fetchCalls, 1);

    // Recovery succeeds on next attempt
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response(rawDataset, { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;
    const recovered = await lookupZipCoords('90210');
    assert.equal(recovered.status, 'found');
    assert.equal(recovered.source, 'census');
    assert.equal(fetchCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    resetZipLookupCache();
  }

  // 5. Remembered ZIP localStorage behavior
  const store = installMemoryLocalStorage();
  assert.equal(readRememberedZip(), null);
  assert.equal(writeRememberedZip('482'), false);
  assert.equal(store.size, 0);
  assert.equal(writeRememberedZip('02138'), true);
  assert.equal(store.get(REMEMBERED_ZIP_STORAGE_KEY), '02138');
  assert.equal(readRememberedZip(), '02138');
  removeRememberedZip();
  assert.equal(readRememberedZip(), null);
  store.set(REMEMBERED_ZIP_STORAGE_KEY, 'corrupt');
  assert.equal(readRememberedZip(), null);
  assert.equal(store.has(REMEMBERED_ZIP_STORAGE_KEY), false);

  // 6. Safeguards: 19 treatments and all 5 live Google Sheets URLs
  const treatments = CSVService.parseTreatmentsCSV(TREATMENTS_CSV_DATA);
  assert.equal(treatments.length, 19, `Expected 19 treatment records, got ${treatments.length}`);
  const sheetUrls = [
    SPECIALISTS_LIVE_CSV_URL,
    REHAB_LIVE_CSV_URL,
    SUPPORT_GROUPS_LIVE_CSV_URL,
    TREATMENTS_LIVE_CSV_URL,
    TRIALS_LIVE_CSV_URL,
  ];
  for (const url of sheetUrls) {
    assert.ok(url.startsWith('https://docs.google.com/spreadsheets/d/e/'), `Invalid sheet URL: ${url}`);
  }

  // 7. CMS-01B.1: State selection transitions and MI 48178 -> OH statewide -> MI statewide
  const allResources = [
    ...CSVService.parseCSV(REHAB_CSV_DATA, ResourceType.REHAB),
    ...CSVService.parseCSV(SUPPORT_GROUPS_CSV_DATA, ResourceType.SUPPORT),
  ];
  assert.ok(allResources.length > 0, 'Expected bundled resources for filter checks');

  const zip48178 = await lookupZipCoords('48178');
  assert.equal(zip48178.status, 'found');

  // Start with remembered home ZIP 48178 active
  writeRememberedZip('48178');
  const miZipSearch = filterMapResources(allResources, {
    activeTab: 'ALL',
    selectedState: 'ALL',
    activeLocation: { kind: 'zip', zip: '48178', coords: zip48178.coords, source: zip48178.source },
    radius: DEFAULT_RADIUS_MILES,
    directorySearch: '',
  });
  assert.ok(miZipSearch.matching.length > 0, 'Expected MI ZIP 48178 search to match resources');
  assert.ok(
    miZipSearch.matching.every((r) => (r.distanceMiles ?? Infinity) <= DEFAULT_RADIUS_MILES),
    'All matched resources must be within 50 miles',
  );

  // Transition ALL -> OH (statewide): clears active location/ZIP/pin/directory search, resets radius, retains saved ZIP
  const toOh = getStateSelectionTransition('ALL', 'OH');
  assert.equal(toOh.selectedState, 'OH');
  assert.equal(toOh.resetLocation, true);
  assert.equal(toOh.shouldInvalidateRequests, true);
  assert.equal(toOh.nextRadius, DEFAULT_RADIUS_MILES);
  assert.equal(toOh.clearZipInput, true);
  assert.equal(toOh.clearPinnedResource, true);
  assert.equal(toOh.clearDirectorySearch, true);
  assert.equal(readRememberedZip(), '48178', 'Saved home ZIP must be retained while browsing another state');

  const ohStatewide = filterMapResources(allResources, {
    activeTab: 'ALL',
    selectedState: 'OH',
    activeLocation: null,
    radius: DEFAULT_RADIUS_MILES,
    directorySearch: '',
  });
  assert.ok(ohStatewide.matching.length > 0, 'Expected OH statewide results without a ZIP');
  assert.ok(ohStatewide.matching.every((r) => getResourceState(r) === 'OH'), 'OH statewide must contain only OH');

  // Transition OH -> MI (statewide)
  const toMi = getStateSelectionTransition('OH', 'MI');
  assert.equal(toMi.selectedState, 'MI');
  assert.equal(toMi.resetLocation, true);
  assert.equal(toMi.nextRadius, DEFAULT_RADIUS_MILES);
  const miStatewide = filterMapResources(allResources, {
    activeTab: 'ALL',
    selectedState: 'MI',
    activeLocation: null,
    radius: DEFAULT_RADIUS_MILES,
    directorySearch: '',
  });
  assert.ok(miStatewide.matching.length > 0, 'Expected MI statewide results without a ZIP');
  assert.ok(miStatewide.matching.every((r) => getResourceState(r) === 'MI'), 'MI statewide must contain only MI');

  // 8. OH -> new OH border ZIP 43560 (Sylvania OH) vs switching back to All states (preserves ZIP/radius)
  const zip43560 = await lookupZipCoords('43560');
  assert.equal(zip43560.status, 'found');
  const ohWithZip = filterMapResources(allResources, {
    activeTab: 'ALL',
    selectedState: 'OH',
    activeLocation: { kind: 'zip', zip: '43560', coords: zip43560.coords, source: zip43560.source },
    radius: DEFAULT_RADIUS_MILES,
    directorySearch: '',
  });
  assert.ok(ohWithZip.matching.length > 0, 'Expected OH + 43560 results');
  assert.ok(ohWithZip.matching.every((r) => getResourceState(r) === 'OH'), 'OH restriction must exclude MI border listings');

  const backToAll = getStateSelectionTransition('OH', 'ALL');
  assert.equal(backToAll.selectedState, 'ALL');
  assert.equal(backToAll.resetLocation, false, 'Selecting All states must preserve active ZIP/radius search');
  assert.equal(backToAll.clearZipInput, false);
  assert.equal(backToAll.shouldInvalidateRequests, false);

  const crossStateWith43560 = filterMapResources(allResources, {
    activeTab: 'ALL',
    selectedState: 'ALL',
    activeLocation: { kind: 'zip', zip: '43560', coords: zip43560.coords, source: zip43560.source },
    radius: DEFAULT_RADIUS_MILES,
    directorySearch: '',
  });
  assert.ok(
    crossStateWith43560.matching.length > ohWithZip.matching.length,
    'Switching to All states with border ZIP 43560 should include nearby Michigan listings',
  );
  assert.ok(
    crossStateWith43560.matching.some((r) => getResourceState(r) === 'MI'),
    'Expected at least one MI resource within 50 miles of Sylvania OH (43560)',
  );

  // 9. Category changes & directory search / CSV export consistency
  const rehabOnly = filterMapResources(allResources, {
    activeTab: ResourceType.REHAB,
    selectedState: 'OH',
    activeLocation: null,
    radius: DEFAULT_RADIUS_MILES,
    directorySearch: '',
  });
  assert.ok(rehabOnly.matching.length > 0 && rehabOnly.matching.every((r) => r.type === ResourceType.REHAB));
  assert.ok(rehabOnly.matching.length < ohStatewide.matching.length);

  const searched = filterMapResources(allResources, {
    activeTab: 'ALL',
    selectedState: 'OH',
    activeLocation: null,
    radius: DEFAULT_RADIUS_MILES,
    directorySearch: 'Toledo',
  });
  assert.ok(searched.matching.length > 0 && searched.matching.length < searched.categoryAndLocation.length);
  const csv = buildResourcesCsv(searched.matching);
  const parsedCsv = CSVService.tokenizeCSV(csv.replace(/^\uFEFF/, ''));
  assert.equal(parsedCsv.length - 1, searched.matching.length, 'CSV rows must exactly match displayed directory rows');
  for (let i = 0; i < searched.matching.length; i++) {
    assert.equal(parsedCsv[i + 1][0], searched.matching[i].name);
  }

  // 10. Privacy wording regression check on MapBoard.tsx
  const mapBoardSource = await fs.readFile(path.resolve(process.cwd(), 'components/MapBoard.tsx'), 'utf8');
  assert.ok(!mapBoardSource.includes('not sent to any server'), 'Must remove blanket "not sent to any server" claim');
  assert.ok(!mapBoardSource.includes('coords.lat.toFixed(2)'), 'Must not render device latitude numbers');
  assert.ok(!mapBoardSource.includes('coords.lng.toFixed(2)'), 'Must not render device longitude numbers');
  assert.ok(mapBoardSource.includes('OpenStreetMap'), 'Must disclose external OpenStreetMap tile loading');
  assert.ok(mapBoardSource.includes('not saved'), 'Must state approximate device location is not saved');

  removeRememberedZip();

  console.log('ALL CMS-01B / CMS-01B.1 ASSERTIONS PASSED', {
    zctaRecords: zctaMap.size,
    leadingZeroCount: leadingZeros.length,
    treatmentsCount: treatments.length,
    sheetUrlsVerified: sheetUrls.length,
    ohStatewideCount: ohStatewide.matching.length,
    miStatewideCount: miStatewide.matching.length,
    oh43560Count: ohWithZip.matching.length,
    allStates43560Count: crossStateWith43560.matching.length,
    toledoCsvRows: parsedCsv.length - 1,
  });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
