import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  filterMapResources,
  lookupZipCoords,
  resetZipLookupCache,
} from '../services/zipLookup.ts';
import {
  COLORS,
  REHAB_CSV_DATA,
  SUPPORT_GROUPS_CSV_DATA,
} from '../constants.ts';
import { CSVService } from '../services/csvService.ts';
import { ResourceType } from '../types.ts';
import {
  CATEGORY_ICON_PATHS,
  CATEGORY_LEGEND_ITEMS,
  CATEGORY_MARKER_SELECTED_SIZE,
  CATEGORY_MARKER_SIZE,
  CATEGORY_SELECTED_RING_COLOR,
  buildCategoryMarkerHtml,
  getCategoryAccentColor,
} from '../components/ResourceCategoryIcon.tsx';

async function run() {
  const rawDataset = await fs.readFile(path.resolve(process.cwd(), 'public/data/zcta-2025.json'), 'utf8');
  const originalFetch = globalThis.fetch;

  // 1. ZIP 48178 & ZIP 43015 geographic search consistency + directory filter clearing
  try {
    resetZipLookupCache();
    globalThis.fetch = (async () =>
      new Response(rawDataset, { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

    const allResources = [
      ...CSVService.parseCSV(REHAB_CSV_DATA, ResourceType.REHAB),
      ...CSVService.parseCSV(SUPPORT_GROUPS_CSV_DATA, ResourceType.SUPPORT),
    ];

    for (const zip of ['48178', '43015']) {
      const lookup = await lookupZipCoords(zip);
      assert.equal(lookup.status, 'found', `Expected ZIP ${zip} to resolve`);

      const baseline = filterMapResources(allResources, {
        activeTab: 'ALL',
        selectedState: 'ALL',
        activeLocation: { kind: 'zip', zip, coords: lookup.coords, source: lookup.source },
        radius: 60,
        directorySearch: '',
      });
      assert.ok(baseline.matching.length > 0, `Expected resources within 60 miles of ${zip}`);
      assert.equal(baseline.matching.length, baseline.categoryAndLocation.length);
      assert.ok(
        baseline.matching.every((r) => (r.distanceMiles ?? Infinity) <= 60),
        `All matches for ${zip} must be within 60 miles`,
      );

      // Narrow with an intentional directory keyword matching the first resource's name or city
      const keyword = baseline.matching[0].city || baseline.matching[0].name.split(/\s+/)[0];
      const narrowed = filterMapResources(allResources, {
        activeTab: 'ALL',
        selectedState: 'ALL',
        activeLocation: { kind: 'zip', zip, coords: lookup.coords, source: lookup.source },
        radius: 60,
        directorySearch: keyword,
      });
      assert.ok(narrowed.matching.length > 0, `Expected keyword "${keyword}" to match at least one item for ${zip}`);
      assert.equal(
        narrowed.categoryAndLocation.length,
        baseline.categoryAndLocation.length,
        'Directory keyword filter must not alter geographic candidate count',
      );
      assert.ok(
        narrowed.matching.length <= narrowed.categoryAndLocation.length,
        'Narrowed count must be <= geographic count',
      );

      // Clearing directorySearch restores the exact original geographic set
      const cleared = filterMapResources(allResources, {
        activeTab: 'ALL',
        selectedState: 'ALL',
        activeLocation: { kind: 'zip', zip, coords: lookup.coords, source: lookup.source },
        radius: 60,
        directorySearch: '',
      });
      assert.deepEqual(
        cleared.matching.map((r) => r.id),
        baseline.matching.map((r) => r.id),
        `Clearing directory search must restore exact baseline results for ${zip}`,
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
    resetZipLookupCache();
  }

  // 2. Category icon & marker SVG definitions (colors, sizes, selection ring, reuse)
  assert.equal(COLORS[ResourceType.SPECIALIST].toLowerCase(), '#ea580c');
  assert.equal(COLORS[ResourceType.REHAB].toLowerCase(), '#f97316');
  assert.equal(COLORS[ResourceType.SUPPORT].toLowerCase(), '#c2410c');
  assert.equal(CATEGORY_MARKER_SIZE, 30);
  assert.equal(CATEGORY_MARKER_SELECTED_SIZE, 38);
  assert.equal(CATEGORY_SELECTED_RING_COLOR.toLowerCase(), '#115e59');
  assert.deepEqual(
    CATEGORY_LEGEND_ITEMS.map((item) => item.type),
    [ResourceType.SPECIALIST, ResourceType.REHAB, ResourceType.SUPPORT],
  );

  for (const type of [ResourceType.SPECIALIST, ResourceType.REHAB, ResourceType.SUPPORT]) {
    const accent = getCategoryAccentColor(type);
    const defaultHtml = buildCategoryMarkerHtml(type, false);
    const selectedHtml = buildCategoryMarkerHtml(type, true);

    assert.ok(defaultHtml.includes(`width:30px;height:30px`), `${type} default marker must be 30px`);
    assert.ok(defaultHtml.includes(`border-color:${accent}`), `${type} default marker must use category accent`);
    assert.ok(defaultHtml.includes(CATEGORY_ICON_PATHS[type]), `${type} default marker must embed shared SVG path`);
    assert.ok(defaultHtml.includes('stroke="#134e4a"'), `${type} marker icon must use dark teal stroke`);
    assert.ok(defaultHtml.includes('data-selected="false"'));
    assert.ok(!defaultHtml.includes('ms-category-marker--selected'));
    assert.ok(!defaultHtml.includes(CATEGORY_SELECTED_RING_COLOR), 'Default marker must not render teal selection ring');

    assert.ok(selectedHtml.includes(`width:38px;height:38px`), `${type} selected marker must be 38px`);
    assert.ok(selectedHtml.includes(`border-color:${accent}`), `${type} selected marker must retain category accent`);
    assert.ok(selectedHtml.includes(CATEGORY_ICON_PATHS[type]), `${type} selected marker must retain shared SVG path`);
    assert.ok(selectedHtml.includes('data-selected="true"'));
    assert.ok(selectedHtml.includes('ms-category-marker--selected'));
    assert.ok(selectedHtml.includes(CATEGORY_SELECTED_RING_COLOR), 'Selected marker must include deep-teal outer ring');
  }

  // 3. Static component & CSS contract checks
  const homeSource = await fs.readFile(path.resolve(process.cwd(), 'components/HomePage.tsx'), 'utf8');
  assert.ok(homeSource.includes('ResourceCategoryIcon'), 'HomePage must reuse ResourceCategoryIcon');
  assert.ok(!homeSource.includes(CATEGORY_ICON_PATHS[ResourceType.SPECIALIST]), 'HomePage should not duplicate specialist SVG path');
  assert.ok(!homeSource.includes(CATEGORY_ICON_PATHS[ResourceType.REHAB]), 'HomePage should not duplicate rehab SVG path');

  const mapSource = await fs.readFile(path.resolve(process.cwd(), 'components/MapBoard.tsx'), 'utf8');
  // Autofill prevention
  assert.ok(!mapSource.includes('autoComplete="postal-code"'), 'Must remove postal-code autocomplete semantics');
  assert.ok(mapSource.includes('<form onSubmit={handleZipSubmit} noValidate autoComplete="off"'));
  assert.ok(mapSource.includes('name="resource-zip-filter"'));
  assert.ok(mapSource.includes('name="resource-state-filter"'));
  assert.ok(mapSource.includes('name="resource-directory-filter"'));
  assert.ok(mapSource.includes('inputMode="numeric"'));
  assert.ok(mapSource.includes('id="map-zip"'));
  assert.ok(mapSource.includes('id="map-state"'));
  assert.ok(mapSource.includes('id="directory-search"'));

  // Directory filter visibility (must appear at least twice: persistent active bar + empty state)
  const clearBtnMatches = mapSource.match(/Clear directory search/g) ?? [];
  assert.ok(
    clearBtnMatches.length >= 3,
    `Expected Clear directory search in input row, active banner, and empty state (found ${clearBtnMatches.length})`,
  );
  assert.ok(mapSource.includes('id="directory-filter-status"'));

  // Non-interactive radius pane + layering + accessible markers
  assert.ok(mapSource.includes('<Pane name="search-radius" style={{ zIndex: 350, pointerEvents: \'none\' }}>'));
  assert.ok(mapSource.includes('interactive={false}'));
  assert.ok(mapSource.includes('<Pane name="search-center" style={{ zIndex: 450 }}>'));
  assert.ok(mapSource.includes('<Marker'));
  assert.ok(mapSource.includes('keyboard={true}'));
  assert.ok(mapSource.includes('aria-label="Map marker legend"'));
  assert.ok(
    !mapSource.includes('pinnedResourceId ?? \'\''),
    'viewKey must not depend on raw pinnedResourceId (inline clicks should not recenter map)',
  );

  // Confirm mouseover handler does not trigger selection
  const mouseoverBlock = mapSource.match(/mouseover:\s*\(e\)\s*=>\s*\{[^}]*\}/);
  assert.ok(mouseoverBlock, 'Expected mouseover handler on resource Marker');
  assert.ok(mouseoverBlock[0].includes('openPopup()'));
  assert.ok(!mouseoverBlock[0].includes('setPinnedResourceId'), 'Hover must not select/pin the resource');

  // CSS stacking context check
  const cssSource = await fs.readFile(path.resolve(process.cwd(), 'index.css'), 'utf8');
  assert.ok(!cssSource.includes('.leaflet-pane,'), 'Must not flatten all .leaflet-pane elements to z-index 400');
  assert.ok(cssSource.includes('isolation: isolate;'), 'Leaflet container must isolate its stacking context');
  assert.ok(cssSource.includes('.leaflet-search-radius-pane'), 'Must enforce pointer-events: none on radius pane');

  // 4. UX-05.2 & UX-05.3: Popup close button, View details CTA contrast, DivIcon accessibility sync, and mobile clearance
  assert.ok(!mapSource.includes('closeButton={false}'), 'Must enable native Leaflet popup close button');
  assert.ok(mapSource.includes('closeButton={true}'), 'Popup must explicitly enable closeButton');
  assert.ok(mapSource.includes('autoPan={true}'), 'Popup must keep autoPan enabled');
  assert.ok(mapSource.includes('autoPanPaddingTopLeft={[12, 92]}'), 'Popup must clear mobile zoom controls');
  assert.ok(mapSource.includes('autoPanPaddingBottomRight={[12, 56]}'), 'Popup must clear OpenStreetMap attribution');
  assert.ok(mapSource.includes('maxWidth={260}'), 'Popup maxWidth must fit comfortably on 320px viewports');
  assert.ok(mapSource.includes('h-[440px] w-full overflow-hidden sm:h-[460px] md:h-[540px]'), 'Mobile map height must accommodate unobstructed popup');
  assert.ok(mapSource.includes('pr-9 text-sm font-extrabold'), 'Must reserve space so close button never overlaps title');
  assert.ok(mapSource.includes('ms-popup-cta'), 'View details link must use scoped ms-popup-cta class');
  assert.ok(mapSource.includes('syncMarkerAccessibility'), 'Must sync marker accessible name and selected state on DivIcon reuse');
  assert.ok(mapSource.includes("el.setAttribute('aria-label', label)"), 'Must update DOM aria-label');
  assert.ok(mapSource.includes("el.setAttribute('aria-pressed', pinned ? 'true' : 'false')"), 'Must update DOM aria-pressed');
  assert.ok(mapSource.includes('lastOpenedDirectorySeqRef'), 'Must guard directory popup open effect against unintended reopening');

  assert.ok(cssSource.includes('.leaflet-container .custom-ms-popup a.leaflet-popup-close-button'));
  assert.ok(cssSource.includes('width: 44px;') && cssSource.includes('height: 44px;'), 'Close button must be 44px touch target');
  assert.ok(cssSource.includes('@media (max-width: 639px)'), 'Must bound mobile popup height');
  assert.ok(cssSource.includes('max-height: 252px;'), 'Mobile popup content must stay bounded between controls');
  assert.ok(cssSource.includes('overflow-y: auto;'), 'Long mobile popup content must scroll cleanly');
  assert.ok(cssSource.includes('overscroll-behavior: contain;'), 'Popup scroll must not leak to map or page');
  assert.ok(cssSource.includes('.leaflet-container .custom-ms-popup a.ms-popup-cta,'));
  assert.ok(cssSource.includes('.leaflet-container .custom-ms-popup a.ms-popup-cta:visited'));
  assert.ok(cssSource.includes('.leaflet-container .custom-ms-popup a.ms-popup-cta:hover'));
  assert.ok(cssSource.includes('.leaflet-container .custom-ms-popup a.ms-popup-cta:focus-visible'));
  assert.ok(cssSource.includes('background-color: #115e59;'));
  assert.ok(cssSource.includes('color: #ffffff;'));
  assert.ok(!/^\s*\.leaflet-container a\s*\{/m.test(cssSource), 'Must not override all Leaflet links globally');

  // 5. UX-05.3: Verbatim approved founder story, introductions, and privacy-safe structure
  const normalizeText = (s: string) =>
    s
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();

  const aboutSource = await fs.readFile(path.resolve(process.cwd(), 'components/AboutPage.tsx'), 'utf8');
  const aboutText = normalizeText(aboutSource);

  const expectedAboutIntro =
    'Zyva founded and developed Connect MS as a student-led community initiative inspired by her experiences with the MS community and her desire to make information, resources, and support more accessible.';
  assert.ok(aboutText.includes(expectedAboutIntro), 'About founder introduction must match approved text verbatim');

  const expectedStoryParagraphs = [
    "When I was in first grade, someone close to me was diagnosed with multiple sclerosis (MS). At the time, I didn't fully understand what the diagnosis meant, but as I grew older, I wanted to better understand what it meant for someone I loved.",
    "As I learned more about MS and began listening to people share their experiences, I gained a much deeper understanding of what it meant to live with the disease. I saw how differently MS affected each person, how it could change someone's everyday life, and how those changes extended beyond the individual to their families and loved ones.",
    "What stayed with me was not only the challenges people faced, but also the resilience they showed and the way they supported one another. I found myself wanting to do something to help. One challenge I kept coming back to was something that seemed simple but could make an already difficult journey even harder: finding the right information and resources.",
    "There are many organizations doing incredible work to support people with MS, but information about specialists, rehabilitation centers, support groups, treatment options, and clinical trials is often scattered across different websites. Finding that information shouldn't be another source of stress for someone who is already navigating life with a chronic illness.",
    "That's why I created Connect MS. I wanted to bring these resources together in one accessible platform where people could explore what is available near them and learn about options they may not have known existed. What began as a personal desire to help became an opportunity to create something meaningful that could help others, too.",
    "Whether you're newly diagnosed, have been living with MS for years, or are supporting someone you love, I hope Connect MS makes it easier to find the information, resources, and support you need. While I can't take away the challenges that come with MS, I hope I can make the journey a little less overwhelming and remind you that you don't have to navigate it alone.",
  ];

  const storyMatch = aboutSource.match(/<article[^>]*aria-labelledby="my-story-heading"[^>]*>([\s\S]*?)<\/article>/);
  assert.ok(storyMatch, 'Expected My Story article section');
  const storyBody = storyMatch[1];
  const paragraphMatches = Array.from(storyBody.matchAll(/<p(?:\s+[^>]*)?>([\s\S]*?)<\/p>/g)).map((m) =>
    normalizeText(m[1]),
  );
  assert.equal(paragraphMatches.length, 6, 'My Story must contain exactly 6 paragraphs');
  assert.deepEqual(paragraphMatches, expectedStoryParagraphs, 'All 6 story paragraphs must match approved wording verbatim');
  assert.ok(!storyBody.includes('border-l-4'), 'Standalone emphasized closing quote border must be removed');
  assert.ok(storyBody.includes('h-0.5 w-10 bg-accent-600'), 'Orange accent rule under My Story heading must remain');
  assert.ok(
    aboutText.includes('Connect MS is a free, student-led community initiative founded, developed, and led by Zyva.'),
    'About closing CTA statement must remain verbatim',
  );

  const homeText = normalizeText(homeSource);
  const expectedHomeIntro =
    'Inspired by the resilience and experiences of people living with multiple sclerosis, Zyva founded and developed Connect MS to make finding information, resources, and support a little easier for individuals and families navigating MS.';
  assert.ok(homeText.includes(expectedHomeIntro), 'Homepage founder introduction must match approved text verbatim');

  console.log('ALL UX-05.1, UX-05.2 & UX-05.3 ASSERTIONS PASSED', {
    zipsVerified: ['48178', '43015'],
    categoriesVerified: CATEGORY_LEGEND_ITEMS.length,
    clearDirectoryButtonInstances: clearBtnMatches.length,
    storyParagraphsVerified: paragraphMatches.length,
  });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
