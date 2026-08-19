import { Resource, ResourceType, SubmissionStatus, ClinicalTrial, Treatment } from '../types';
import { MI_ZIPS } from '../constants';

const fetchCSVTextWithFallback = async (rawUrl: string): Promise<string> => {
  const candidateUrls: string[] = [];

  let primaryUrl = rawUrl;
  if (rawUrl.includes('docs.google.com/spreadsheets') && !rawUrl.includes('pub?output=csv') && !rawUrl.includes('export?format=csv')) {
    const idMatch = rawUrl.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (idMatch) {
      primaryUrl = `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=csv`;
    }
  }

  candidateUrls.push(primaryUrl);

  if (primaryUrl.includes('docs.google.com/spreadsheets')) {
    if (primaryUrl.includes('pub?output=csv') && !primaryUrl.includes('gid=')) {
      candidateUrls.push(`${primaryUrl}&gid=0&single=true`);
    }
    candidateUrls.push(`https://corsproxy.io/?${encodeURIComponent(primaryUrl)}`);
    candidateUrls.push(`https://api.allorigins.win/raw?url=${encodeURIComponent(primaryUrl)}`);
  }

  let lastError: any = null;
  for (const targetUrl of candidateUrls) {
    try {
      const response = await fetch(targetUrl);
      if (response.ok) {
        const text = await response.text();
        if (text && text.trim().length > 0) {
          return text;
        }
      } else {
        lastError = new Error(`Fetch failed: ${response.status}`);
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All CSV fetch endpoints failed');
};

/**
 * Deterministic id derived from a row's identifying fields.
 *
 * Ids used to embed the CSV row number, so inserting one row into the Google
 * Sheet renumbered everything below it: the pinned map marker jumped to a
 * different clinic and the dedupe pass could discard real entries.
 */
const stableId = (prefix: string, ...parts: (string | undefined)[]): string => {
  const seed = parts.filter(Boolean).join('|').toLowerCase();
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) >>> 0;
  }
  const slug = seed.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28);
  return `${prefix}_${hash.toString(36)}_${slug}`;
};

/** Pulls the first phone-shaped substring out of a free-text contact field. */
const extractPhone = (value: string): string | undefined => {
  const match = value.match(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/);
  return match ? match[0].trim() : undefined;
};

export const CSVService = {
  fetchExternalData: async (url: string, defaultType: ResourceType = ResourceType.SPECIALIST): Promise<Resource[]> => {
    try {
      const text = await fetchCSVTextWithFallback(url);
      return CSVService.parseCSV(text, defaultType);
    } catch (error: any) {
      console.warn('[CSVService] Notice fetching external data:', error?.message || error);
      return [];
    }
  },

  parseCSV: (text: string, defaultType: ResourceType = ResourceType.SPECIALIST): Resource[] => {
    const rows = CSVService.tokenizeCSV(text);
    if (rows.length < 2) return [];

    const headers = rows[0].map(h => h.toLowerCase());
    const findHeader = (names: string[]) => headers.findIndex(h => names.some(name => h.includes(name)));

    const idx = {
      specName: findHeader(['specialist name']),
      clinicName: findHeader(['clinic name', 'facility', 'organization', 'center name', 'group name']),
      address: findHeader(['address', 'street', 'location']),
      city: findHeader(['city', 'town']),
      state: findHeader(['state', 'province']),
      zip: findHeader(['zip', 'postal', 'post']),
      lat: findHeader(['lat', 'latitude']),
      lng: findHeader(['lng', 'long', 'longitude']),
      type: findHeader(['type', 'category', 'specialty']),
      description: findHeader(['desc', 'info', 'about', 'details']),
      url: findHeader(['url', 'link', 'website']),
      contact: findHeader(['contact', 'phone'])
    };

    const resources: Resource[] = [];
    for (let i = 1; i < rows.length; i++) {
      const values = rows[i];
      if (values.length < 2) continue;
      
      let type = defaultType;
      if (idx.type !== -1) {
        const typeStr = (values[idx.type] || '').toUpperCase();
        if (typeStr.includes('REHAB')) type = ResourceType.REHAB;
        else if (typeStr.includes('SUPPORT')) type = ResourceType.SUPPORT;
        else if (typeStr.includes('NUTRITION')) type = ResourceType.NUTRITION;
        else if (typeStr.includes('SPECIALIST')) type = ResourceType.SPECIALIST;
      }

      let lat = idx.lat !== -1 ? parseFloat(values[idx.lat]) : NaN;
      let lng = idx.lng !== -1 ? parseFloat(values[idx.lng]) : NaN;

      if (isNaN(lat) || isNaN(lng)) {
        const rawZip = idx.zip !== -1 ? values[idx.zip] : '';
        const cleanZip = rawZip.substring(0, 5);
        if (MI_ZIPS[cleanZip]) {
          lat = MI_ZIPS[cleanZip].lat;
          lng = MI_ZIPS[cleanZip].lng;
        } else {
          // Robust fallback geocoding by city, address, zip prefix, or default region
          const cNameLower = (idx.city !== -1 ? values[idx.city] : '').toLowerCase();
          const addrLower = (idx.address !== -1 ? values[idx.address] : '').toLowerCase();
          
          if (cNameLower.includes('columbus') || addrLower.includes('columbus') || addrLower.includes('oh 43221')) {
            lat = 40.0050; lng = -83.0400;
          } else if (cNameLower.includes('ann arbor') || addrLower.includes('ann arbor')) {
            lat = 42.2808; lng = -83.7430;
          } else if (cNameLower.includes('detroit') || addrLower.includes('detroit')) {
            lat = 42.3314; lng = -83.0458;
          } else if (cNameLower.includes('grand rapids') || addrLower.includes('grand rapids')) {
            lat = 42.9634; lng = -85.6681;
          } else if (cNameLower.includes('lansing') || addrLower.includes('lansing')) {
            lat = 42.7325; lng = -84.5555;
          } else if (cNameLower.includes('toledo') || addrLower.includes('toledo')) {
            lat = 41.6639; lng = -83.5552;
          } else if (cleanZip.startsWith('48') || cleanZip.startsWith('49')) {
            lat = 42.7325; lng = -84.5555;
          } else if (cleanZip.startsWith('43') || cleanZip.startsWith('44') || cleanZip.startsWith('45')) {
            lat = 40.0050; lng = -83.0400;
          } else {
            lat = 42.7325; lng = -84.5555;
          }
        }
      }

      const sName = idx.specName !== -1 ? values[idx.specName] : '';
      const cName = idx.clinicName !== -1 ? values[idx.clinicName] : '';
      let displayName = sName && cName ? `${sName} (${cName})` : sName || cName || `Resource ${i}`;
      displayName = displayName.replace(/\s+/g, ' ').trim();

      const contactInfo = idx.contact !== -1 ? values[idx.contact] : '';
      const rawDesc = idx.description !== -1 ? values[idx.description] : '';
      
      let baseDesc = rawDesc;
      if (!baseDesc) {
        if (type === ResourceType.SPECIALIST) {
          baseDesc = cName ? `Specialized MS clinical care at ${cName}` : `Multiple Sclerosis Specialist Practice`;
        } else if (type === ResourceType.REHAB) {
          baseDesc = cName ? `Specialized MS Rehabilitation Center at ${cName}` : `Multiple Sclerosis Rehabilitation Facility`;
        } else if (type === ResourceType.SUPPORT) {
          baseDesc = `Multiple Sclerosis Support Group & Community`;
        } else {
          baseDesc = `${type} Center`;
        }
      }

      const finalDesc = contactInfo ? `${contactInfo}${baseDesc ? ' - ' + baseDesc : ''}` : baseDesc;

      const addressVal = idx.address !== -1 ? values[idx.address] : '';
      const cityVal = idx.city !== -1 ? values[idx.city] : '';
      const zipVal = idx.zip !== -1 ? values[idx.zip] : '';
      const urlVal = idx.url !== -1 ? values[idx.url] : undefined;
      // The sheets carry a State column that used to be dropped, forcing the map
      // to guess a state from zip prefixes.
      const stateVal = idx.state !== -1 ? (values[idx.state] || '').trim() : '';
      const phoneVal = contactInfo ? extractPhone(contactInfo) : undefined;

      // Filter out invalid/empty rows or standalone URL rows accidentally placed in name field
      const isInvalidName = !displayName || 
        displayName.toLowerCase().startsWith('http://') || 
        displayName.toLowerCase().startsWith('https://') || 
        displayName.toLowerCase() === 'group name' ||
        (displayName.startsWith('Resource ') && !addressVal && !cityVal && !zipVal && !urlVal);

      if (!isInvalidName && !isNaN(lat) && !isNaN(lng)) {
        const prefix = type === ResourceType.REHAB ? 'rehab' : type === ResourceType.SUPPORT ? 'support' : 'spec';
        resources.push({
          id: stableId(prefix, displayName, addressVal, cityVal, zipVal),
          name: displayName,
          address: addressVal,
          city: cityVal,
          state: stateVal || undefined,
          zip: zipVal,
          lat,
          lng,
          type,
          description: finalDesc,
          url: urlVal,
          phone: phoneVal,
          status: SubmissionStatus.APPROVED,
          isExternal: true
        });
      }
    }
    return resources;
  },

  fetchExternalTrials: async (url: string): Promise<ClinicalTrial[]> => {
    try {
      const text = await fetchCSVTextWithFallback(url);
      return CSVService.parseTrialsCSV(text);
    } catch (error: any) {
      console.warn('[CSVService] Notice fetching external trials:', error?.message || error);
      return [];
    }
  },

  parseTrialsCSV: (text: string): ClinicalTrial[] => {
    const rows = CSVService.tokenizeCSV(text);
    if (rows.length < 2) return [];

    const headers = rows[0].map(h => h.toLowerCase());
    const findHeader = (names: string[]) => headers.findIndex(h => names.some(name => h.includes(name)));

    const idxTitle = findHeader(['title', 'study title']);
    const idxUrl = findHeader(['url', 'link', 'study url']);
    const idxStatus = findHeader(['status', 'study status']);
    const idxCond = findHeader(['condition', 'conditions']);
    const idxInterv = findHeader(['intervention', 'interventions']);
    const idxSex = findHeader(['sex', 'gender']);
    const idxAge = findHeader(['age']);
    const idxStart = findHeader(['start date', 'start']);
    const idxComp = findHeader(['completion date', 'completion', 'end']);
    const idxLoc = findHeader(['location', 'locations', 'site', 'sites']);

    const trials: ClinicalTrial[] = [];
    for (let i = 1; i < rows.length; i++) {
      const v = rows[i];
      if (v.length < 1) continue;

      const title = idxTitle !== -1 && v[idxTitle] ? v[idxTitle] : v[0];
      if (!title || title.trim().toLowerCase() === 'study title' || title.trim().toLowerCase() === 'title') continue;

      trials.push({
        title: title,
        url: idxUrl !== -1 && v[idxUrl] ? v[idxUrl] : (v[1] || ''),
        status: idxStatus !== -1 && v[idxStatus] ? v[idxStatus] : (v[2] || ''),
        conditions: idxCond !== -1 && v[idxCond] ? v[idxCond] : (v[3] || ''),
        interventions: idxInterv !== -1 && v[idxInterv] ? v[idxInterv] : (v[4] || ''),
        sex: idxSex !== -1 && v[idxSex] ? v[idxSex] : (v[5] || ''),
        age: idxAge !== -1 && v[idxAge] ? v[idxAge] : (v[6] || ''),
        startDate: idxStart !== -1 && v[idxStart] ? v[idxStart] : '',
        completionDate: idxComp !== -1 && v[idxComp] ? v[idxComp] : '',
        locations: idxLoc !== -1 && v[idxLoc] ? v[idxLoc] : (v[9] || v[8] || '')
      });
    }
    return trials;
  },

  fetchExternalTreatments: async (url: string): Promise<Treatment[]> => {
    try {
      const text = await fetchCSVTextWithFallback(url);
      return CSVService.parseTreatmentsCSV(text);
    } catch (error: any) {
      console.warn('[CSVService] Notice fetching external treatments:', error?.message || error);
      return [];
    }
  },

  parseTreatmentsCSV: (text: string): Treatment[] => {
    const rows = CSVService.tokenizeCSV(text);
    if (rows.length < 2) return [];

    const headers = rows[0].map(h => h.toLowerCase());
    const findHeader = (names: string[]) => headers.findIndex(h => names.some(name => h.includes(name)));

    const idxName = findHeader(['name', 'treatment']);
    const idxType = findHeader(['type', 'category']);
    const idxFreq = findHeader(['frequency', 'schedule', 'dose']);
    const idxUrl = findHeader(['url', 'link', 'website']);
    const idxDesc = findHeader(['desc', 'about', 'details', 'info']);

    const treatments: Treatment[] = [];
    for (let i = 1; i < rows.length; i++) {
      const v = rows[i];
      if (v.length < 1) continue;

      const name = idxName !== -1 ? v[idxName] : v[0];
      if (!name || name.trim().toLowerCase() === 'name') continue;

      treatments.push({
        name: name,
        type: idxType !== -1 && v[idxType] ? v[idxType] : (v[1] || ''),
        frequency: idxFreq !== -1 && v[idxFreq] ? v[idxFreq] : (v[2] || ''),
        url: idxUrl !== -1 && v[idxUrl] ? v[idxUrl] : (v[3] || ''),
        description: idxDesc !== -1 && v[idxDesc] ? v[idxDesc] : (v[4] || '')
      });
    }
    return treatments;
  },

  tokenizeCSV: (text: string): string[][] => {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (char === '"' && inQuotes && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if ((char === '\r' || char === '\n') && !inQuotes) {
        if (char === '\r' && nextChar === '\n') i++;
        currentRow.push(currentField.trim());
        if (currentRow.some(field => field !== '')) rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
    if (currentField !== '' || currentRow.length > 0) {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
    }
    return rows;
  }
};