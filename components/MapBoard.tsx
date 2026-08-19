
import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import { Resource, ResourceType, SubmissionStatus } from '../types';
import { COLORS, MI_ZIPS, MICHIGAN_CENTER, DEFAULT_ZOOM } from '../constants';
import { GeminiService } from '../services/geminiService';

interface MapBoardProps {
  resources: Resource[];
  activeTab: ResourceType;
  isLoading?: boolean;
}

const getResourceState = (r: Resource): string => {
  if (!r) return 'MI';
  
  const addr = r.address || '';
  const stateMatch = addr.match(/\b(MI|OH|IN|IL|WI|KY|PA|NY|FL|CA)\b/i);
  if (stateMatch) {
    return stateMatch[1].toUpperCase();
  }

  const zip = r.zip ? r.zip.trim() : '';
  if (zip.startsWith('48') || zip.startsWith('49')) return 'MI';
  if (zip.startsWith('43') || zip.startsWith('44') || zip.startsWith('45')) return 'OH';
  if (zip.startsWith('46') || zip.startsWith('47')) return 'IN';
  if (zip.startsWith('60') || zip.startsWith('61') || zip.startsWith('62')) return 'IL';
  if (zip.startsWith('53') || zip.startsWith('54')) return 'WI';

  return 'MI';
};

const getStateCode = (zip: string, rawState?: string): string => {
  if (rawState) {
    const s = rawState.toUpperCase().trim();
    if (s.length === 2) return s;
    if (s.includes('MICHIGAN')) return 'MI';
    if (s.includes('OHIO')) return 'OH';
    if (s.includes('INDIANA')) return 'IN';
    if (s.includes('ILLINOIS')) return 'IL';
    if (s.includes('WISCONSIN')) return 'WI';
    if (s.includes('FLORIDA')) return 'FL';
    if (s.includes('KENTUCKY')) return 'KY';
    if (s.includes('PENNSYLVANIA')) return 'PA';
  }
  if (!zip) return 'MI';
  const z = zip.trim();
  if (z.startsWith('48') || z.startsWith('49')) return 'MI';
  if (z.startsWith('43') || z.startsWith('44') || z.startsWith('45')) return 'OH';
  if (z.startsWith('46') || z.startsWith('47')) return 'IN';
  if (z.startsWith('60') || z.startsWith('61') || z.startsWith('62')) return 'IL';
  if (z.startsWith('53') || z.startsWith('54')) return 'WI';
  return 'MI';
};

const getDistanceFromLatLonInMiles = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 3958.8; 
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

interface PositionedResource extends Resource {
  displayLat: number;
  displayLng: number;
}

const applyLocationOffset = (data: Resource[]): PositionedResource[] => {
  // Group resources by exact lat,lng rounded to 3 decimal places (~100m)
  const groups: Record<string, Resource[]> = {};

  data.forEach((r) => {
    const key = `${r.lat.toFixed(3)},${r.lng.toFixed(3)}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(r);
  });

  const result: PositionedResource[] = [];

  Object.values(groups).forEach((group) => {
    if (group.length === 1) {
      result.push({
        ...group[0],
        displayLat: group[0].lat,
        displayLng: group[0].lng,
      });
    } else {
      const goldenAngle = 2.3999632297286533; // Golden angle (~137.5 degrees)
      // Generous step distance (~1 mile offset on map) so every specialist is visually distinct at all zoom levels
      const baseDistance = 0.015;

      group.forEach((r, index) => {
        if (index === 0) {
          result.push({
            ...r,
            displayLat: r.lat,
            displayLng: r.lng,
          });
        } else {
          const radius = baseDistance * Math.sqrt(index);
          const angle = index * goldenAngle;

          const latOffset = radius * Math.cos(angle);
          const lngOffset = (radius * Math.sin(angle)) / Math.cos(r.lat * (Math.PI / 180));

          result.push({
            ...r,
            displayLat: r.lat + latOffset,
            displayLng: r.lng + lngOffset,
          });
        }
      });
    }
  });

  return result;
};

const MapController: React.FC<{ 
    center: [number, number]; 
    zoom: number; 
    fitData?: PositionedResource[];
    pinnedId?: string | null;
    activeTab: ResourceType;
}> = ({ center, zoom, fitData, pinnedId, activeTab }) => {
  const map = useMap();
  
  // 1. Observe container resize to ensure Leaflet updates its dimensions immediately
  useEffect(() => {
    const container = map.getContainer();
    if (!container) return;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
    };
  }, [map]);

  // 2. Force invalidate map size on tab switch, mount, or data update
  useEffect(() => {
    const invalidate = () => {
      map.invalidateSize();
    };

    invalidate();
    const timer1 = setTimeout(invalidate, 100);
    const timer2 = setTimeout(invalidate, 300);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [map, activeTab, fitData?.length]);

  // 3. Update view or fit bounds safely after invalidating size
  useEffect(() => {
    map.invalidateSize();
    if (pinnedId && fitData) {
      const target = fitData.find(r => r.id === pinnedId);
      if (target) {
        map.setView([target.displayLat, target.displayLng], 12, { animate: true });
        return;
      }
    }
    if (fitData && fitData.length > 0) {
        const bounds = fitData.map(r => [r.displayLat, r.displayLng] as [number, number]);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 11 });
    } else {
        map.setView(center, zoom);
    }
  }, [map, fitData, pinnedId, center, zoom]);
  
  return null;
};

const findClosestZip = (lat: number, lng: number): string => {
  let minDistance = Infinity;
  let closestZip = '48150';
  for (const [zip, coords] of Object.entries(MI_ZIPS)) {
    const dist = getDistanceFromLatLonInMiles(lat, lng, coords.lat, coords.lng);
    if (dist < minDistance) {
      minDistance = dist;
      closestZip = zip;
    }
  }
  return closestZip;
};

const MapBoard: React.FC<MapBoardProps> = ({ resources, activeTab, isLoading = false }) => {
  const [zipSearch, setZipSearch] = useState('48150');
  const [radius, setRadius] = useState(50);
  const [userLocationZip, setUserLocationZip] = useState<string | null>(null);
  const [userLocationState, setUserLocationState] = useState<string>('MI');
  const [selectedState, setSelectedState] = useState<string>('MI');
  const [isLocatingUser, setIsLocatingUser] = useState(false);
  const [filteredData, setFilteredData] = useState<Resource[]>([]);
  const [mapCenter, setMapCenter] = useState<[number, number]>([MICHIGAN_CENTER.lat, MICHIGAN_CENTER.lng]);
  const [mapZoom, setMapZoom] = useState(DEFAULT_ZOOM);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [resolvedZips, setResolvedZips] = useState<Record<string, { lat: number, lng: number }>>({});
  
  // Interaction State
  const [pinnedResourceId, setPinnedResourceId] = useState<string | null>(null);
  
  // Directory search state
  const [directorySearch, setDirectorySearch] = useState('');

  const availableStates = useMemo(() => {
    const set = new Set<string>(['MI', 'OH', 'IN', 'IL', 'WI']);
    resources.forEach(r => {
      const st = getResourceState(r);
      if (st) set.add(st);
    });
    return Array.from(set).sort();
  }, [resources]);

  const detectUserLocation = () => {
    setIsLocatingUser(true);
    if (!navigator.geolocation) {
      setZipSearch(prev => prev || '48150');
      setSelectedState(prev => prev || 'MI');
      setRadius(50);
      setIsLocatingUser(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude: lat, longitude: lng } = position.coords;
        let detectedZip = '';
        let rawStateNameOrCode = '';
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, {
            headers: { 'User-Agent': 'MSConnectApp/1.0' }
          });
          if (res.ok) {
            const data = await res.json();
            const rawZip = data?.address?.postcode;
            if (rawZip) {
              const match = rawZip.match(/\d{5}/);
              if (match) detectedZip = match[0];
            }
            rawStateNameOrCode = data?.address?.['ISO3166-2-lvl4']?.split('-')[1] || data?.address?.state || '';
          }
        } catch (err) {
          console.warn('Reverse geocoding error:', err);
        }

        if (!detectedZip) {
          detectedZip = findClosestZip(lat, lng);
        }

        const detectedState = getStateCode(detectedZip, rawStateNameOrCode);

        setResolvedZips(prev => ({ ...prev, [detectedZip]: { lat, lng } }));
        setUserLocationZip(detectedZip);
        setUserLocationState(detectedState);
        setZipSearch(detectedZip);
        setSelectedState(detectedState);
        setRadius(50);
        setIsLocatingUser(false);
      },
      (error) => {
        console.warn('Geolocation failed or denied, defaulting to Livonia/Metro Detroit (48150, MI):', error);
        setUserLocationZip('48150');
        setUserLocationState('MI');
        setZipSearch('48150');
        setSelectedState('MI');
        setRadius(50);
        setIsLocatingUser(false);
      },
      { timeout: 6000, enableHighAccuracy: true }
    );
  };

  const handleStateChange = (newState: string) => {
    setSelectedState(newState);
    const userSt = userLocationState || 'MI';
    const userZip = userLocationZip || '48150';

    if (newState === userSt) {
      setZipSearch(userZip);
    } else {
      setZipSearch('');
    }
  };

  const handleExportCSV = () => {
    if (!displayedDirectory || displayedDirectory.length === 0) return;

    const headers = ["Name", "Type", "Address", "City", "Zip Code", "Latitude", "Longitude", "URL", "Description"];

    const csvRows = displayedDirectory.map(r => {
      const escape = (val: string | number | undefined) => {
        if (val === undefined || val === null) return '""';
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      };
      return [
        escape(r.name),
        escape(r.type),
        escape(r.address),
        escape(r.city),
        escape(r.zip),
        escape(r.lat),
        escape(r.lng),
        escape(r.url),
        escape(r.description)
      ].join(',');
    });

    const csvContent = [headers.join(','), ...csvRows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    
    const tabName = activeTab.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const zipSuffix = zipSearch ? `_zip_${zipSearch}` : '';
    const filename = `ms_${tabName}_resources${zipSuffix}.csv`;

    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Run geolocation detection on mount
  useEffect(() => {
    detectUserLocation();
  }, []);

  // Ensure all map tabs (MS Specialists, Rehab Centers, Support Groups, Nutrition Experts) default to selecting current user state and 50-mile radius of user location zip code
  useEffect(() => {
    setZipSearch(userLocationZip || '48150');
    setSelectedState(userLocationState || 'MI');
    setRadius(50);
  }, [activeTab, userLocationZip, userLocationState]);

  const displayedDirectory = filteredData.filter(r => {
    if (!directorySearch.trim()) return true;
    const q = directorySearch.toLowerCase();
    return (
      r.name.toLowerCase().includes(q) ||
      r.address.toLowerCase().includes(q) ||
      r.city.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    );
  });

  // Geocoding logic for unknown zips
  useEffect(() => {
    const resolveZip = async () => {
      if (zipSearch.length === 5) {
        if (MI_ZIPS[zipSearch]) return;
        if (resolvedZips[zipSearch]) return;

        setIsGeocoding(true);
        const coords = await GeminiService.getZipCoordinates(zipSearch);
        if (coords) {
          setResolvedZips(prev => ({ ...prev, [zipSearch]: coords }));
        }
        setIsGeocoding(false);
      }
    };
    
    const timeout = setTimeout(resolveZip, 500); 
    return () => clearTimeout(timeout);
  }, [zipSearch, resolvedZips]);

  // Filter resources
  useEffect(() => {
    let data = resources.filter(
      (r) => (activeTab === 'ALL' || r.type === activeTab) && r.status === SubmissionStatus.APPROVED
    );

    if (selectedState !== 'ALL') {
      data = data.filter((r) => getResourceState(r) === selectedState);
    }

    let activeCoords: { lat: number, lng: number } | null = null;
    
    if (zipSearch.length === 5) {
      if (MI_ZIPS[zipSearch]) {
        activeCoords = MI_ZIPS[zipSearch];
      } else if (resolvedZips[zipSearch]) {
        activeCoords = resolvedZips[zipSearch];
      }
    }

    if (activeCoords) {
      setMapCenter([activeCoords.lat, activeCoords.lng]);
      setMapZoom(10);
      
      const finalCoords = activeCoords;
      data = data.filter((r) => {
        const dist = getDistanceFromLatLonInMiles(finalCoords.lat, finalCoords.lng, r.lat, r.lng);
        return dist <= radius;
      });
    } else if (zipSearch === '') {
      if (data.length > 0) {
        const avgLat = data.reduce((acc, r) => acc + r.lat, 0) / data.length;
        const avgLng = data.reduce((acc, r) => acc + r.lng, 0) / data.length;
        setMapCenter([avgLat, avgLng]);
        setMapZoom(selectedState !== 'ALL' ? 7 : DEFAULT_ZOOM);
      } else {
        setMapCenter([MICHIGAN_CENTER.lat, MICHIGAN_CENTER.lng]);
        setMapZoom(DEFAULT_ZOOM);
      }
    }

    setFilteredData(data);
    // Unpin if active tab changes and pinned item is no longer visible
    if (pinnedResourceId && !data.some(r => r.id === pinnedResourceId)) {
        setPinnedResourceId(null);
    }
  }, [resources, activeTab, zipSearch, radius, resolvedZips, selectedState]);

  const currentColor = COLORS[activeTab];
  const positionedData = applyLocationOffset(filteredData);

  return (
    <>
      {/* Top Header Badge Row */}
      <div className="mb-4 bg-white border border-slate-200 rounded-xl p-3.5 px-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {activeTab === 'ALL' ? (
            <div className="flex items-center -space-x-1">
              <div className="w-3.5 h-3.5 rounded-full border border-white" style={{ backgroundColor: COLORS[ResourceType.SPECIALIST] }} title="MS Specialists"></div>
              <div className="w-3.5 h-3.5 rounded-full border border-white" style={{ backgroundColor: COLORS[ResourceType.REHAB] }} title="Rehab Centers"></div>
              <div className="w-3.5 h-3.5 rounded-full border border-white" style={{ backgroundColor: COLORS[ResourceType.SUPPORT] }} title="Support Groups"></div>
            </div>
          ) : (
            <div className="w-3.5 h-3.5 rounded-full shadow-xs" style={{ backgroundColor: currentColor }}></div>
          )}
          <span className="font-extrabold text-slate-900 text-sm sm:text-base">
            {activeTab === ResourceType.SPECIALIST ? 'MS Specialists' : activeTab === ResourceType.REHAB ? 'Rehab Centers' : activeTab === ResourceType.SUPPORT ? 'Support Groups' : 'All MS Resources'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 bg-orange-50 border border-orange-200/80 text-orange-950 px-3.5 py-1.5 rounded-full text-xs font-extrabold tracking-tight shadow-xs">
            <svg className="w-4 h-4 text-orange-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span>
              <strong className="text-orange-700 text-sm mr-1">{filteredData.length}</strong>
              {filteredData.length === 1 ? 'Resource' : 'Resources'} found in your area
            </span>
            {zipSearch ? (
              <span className="bg-orange-100/80 text-orange-900 text-[10px] px-2.5 py-0.5 rounded-md font-bold uppercase tracking-wider ml-1">
                {radius} mi ({zipSearch}{selectedState && selectedState !== 'ALL' ? `, ${selectedState}` : ''})
              </span>
            ) : selectedState && selectedState !== 'ALL' ? (
              <span className="bg-amber-100 text-amber-900 text-[10px] px-2.5 py-0.5 rounded-md font-bold uppercase tracking-wider ml-1 border border-amber-200">
                State: {selectedState} (All Zips)
              </span>
            ) : null}
          </span>
        </div>
      </div>

      <div className="flex flex-col md:block relative w-full rounded-xl overflow-hidden shadow-lg border border-slate-200 bg-white">
        <div className="relative w-full h-[380px] sm:h-[480px] md:h-[600px] overflow-hidden">
        {isLoading && (
          <div className="absolute inset-0 z-[1500] bg-slate-900/35 backdrop-blur-sm flex flex-col items-center justify-center p-6 transition-all duration-300">
            <div className="bg-white/95 backdrop-blur-md p-6 rounded-2xl shadow-2xl border border-slate-200 text-slate-800 flex flex-col items-center max-w-sm text-center transform animate-in fade-in zoom-in duration-200">
              <div className="relative w-12 h-12 mb-4">
                <div className="absolute inset-0 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                <div className="absolute inset-2 border-4 border-slate-100 border-b-indigo-400 rounded-full animate-spin [animation-direction:reverse]"></div>
              </div>
              <h3 className="font-extrabold text-slate-900 text-base mb-1">Loading Map Resources</h3>
              <p className="text-xs text-slate-500 font-medium leading-relaxed mb-3">
                Fetching & processing live Google Sheets dataset...
              </p>
              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div className="bg-indigo-600 h-full w-2/3 rounded-full animate-pulse"></div>
              </div>
            </div>
          </div>
        )}
      <MapContainer
        center={[MICHIGAN_CENTER.lat, MICHIGAN_CENTER.lng]}
        zoom={DEFAULT_ZOOM}
        scrollWheelZoom={true}
        className="w-full h-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapController 
            center={mapCenter} 
            zoom={mapZoom} 
            fitData={positionedData.length > 0 && zipSearch === '' ? positionedData : undefined}
            pinnedId={pinnedResourceId}
            activeTab={activeTab}
        />

        {positionedData.map((res) => (
          <CircleMarker
            key={res.id}
            center={[res.displayLat, res.displayLng]}
            pathOptions={{
              color: 'white',
              weight: 2,
              fillColor: pinnedResourceId === res.id ? COLORS.HOVER : (COLORS[res.type as ResourceType] || currentColor),
              fillOpacity: 0.9,
            }}
            radius={pinnedResourceId === res.id ? 14 : 10}
            eventHandlers={{
              mouseover: (e) => {
                if (!pinnedResourceId) {
                    e.target.openPopup();
                }
              },
              mouseout: (e) => {
                if (pinnedResourceId !== res.id) {
                    e.target.closePopup();
                }
              },
              click: (e) => {
                setPinnedResourceId(res.id);
                e.target.openPopup();
              },
            }}
          >
            <Popup 
                closeButton={false} 
                className="custom-ms-popup"
                onClose={() => {
                }}
            >
              <div className="w-56 p-1 relative group">
                {res.imageUrl && (
                    <img src={res.imageUrl} alt={res.name} className="w-full h-24 object-cover rounded-lg mb-3 shadow-sm" />
                )}
                
                <h3 className="font-extrabold text-slate-900 text-sm leading-tight mb-1">{res.name}</h3>
                <p className="text-[11px] text-slate-500 leading-tight mb-2 font-medium">{res.address}, {res.city}</p>
                
                <div className="flex items-center gap-2 mb-3">
                    <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-tighter text-white`} style={{ backgroundColor: COLORS[res.type as ResourceType] || currentColor }}>
                        {res.type}
                    </span>
                    {pinnedResourceId === res.id && (
                        <span className="text-[8px] font-black text-indigo-600 uppercase tracking-widest animate-pulse">Pinned</span>
                    )}
                </div>

                <p className="text-[10px] text-slate-600 mb-4 line-clamp-3 italic leading-relaxed border-l-2 border-slate-100 pl-2">
                    {res.description}
                </p>
                
                {res.url && (
                    <a 
                      href={res.url} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="flex items-center justify-center w-full bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest py-2.5 rounded-lg hover:bg-indigo-600 transition shadow-lg"
                    >
                      View Details
                    </a>
                )}

                {res.isExternal && (
                    <div className="mt-3 pt-2 border-t border-slate-50 text-[8px] text-slate-400 font-bold uppercase tracking-tighter text-center">
                        Verified Community Source
                    </div>
                )}
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
        </div>

      {/* Filters & Discovery Controls Panel - Stacked on Mobile, Floating Overlay on Desktop */}
      <div className="w-full p-4 sm:p-5 bg-white md:bg-white/95 md:backdrop-blur-sm border-t md:border border-slate-200 md:rounded-xl md:shadow-2xl md:w-80 md:absolute md:bottom-6 md:left-6 md:z-[1000]">
        <div className="flex justify-between items-center mb-4">
            <h4 className="font-black text-slate-900 flex items-center gap-2 text-sm uppercase tracking-tight">
                <div className="w-2 h-2 rounded-full bg-orange-600"></div>
                Location Discovery
            </h4>
            <span className="bg-orange-50 text-orange-900 text-[10px] px-2.5 py-1 rounded-md font-black uppercase tracking-widest border border-orange-200">
                {filteredData.length} {activeTab === ResourceType.SPECIALIST ? 'Specialists' : activeTab === 'ALL' ? 'Resources' : 'Locations'}
            </span>
        </div>
        
        {/* State Filter Dropdown */}
        <div className="mb-4">
          <div className="flex justify-between items-center mb-1.5">
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
              Filter By State
            </label>
            {selectedState !== 'ALL' && (
              <button
                type="button"
                onClick={() => handleStateChange('ALL')}
                className="text-[9px] text-indigo-600 hover:text-indigo-800 font-bold uppercase tracking-wider transition"
              >
                Reset State
              </button>
            )}
          </div>
          <select
            value={selectedState}
            onChange={(e) => handleStateChange(e.target.value)}
            className="w-full border-2 border-slate-100 bg-slate-50 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 focus:border-indigo-500 focus:bg-white outline-none transition cursor-pointer"
          >
            <option value="ALL">All States (Full Regional Coverage)</option>
            {availableStates.map(st => (
              <option key={st} value={st}>
                {st === 'MI' ? 'MI - Michigan' : st === 'OH' ? 'OH - Ohio' : st === 'IN' ? 'IN - Indiana' : st === 'IL' ? 'IL - Illinois' : st === 'WI' ? 'WI - Wisconsin' : `${st} - State`}
              </option>
            ))}
          </select>
        </div>
        
        <div className="mb-4">
          <div className="flex justify-between items-end mb-1.5">
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400">Zip Code</label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={detectUserLocation}
                disabled={isLocatingUser}
                className="text-[9px] text-indigo-600 hover:text-indigo-800 font-bold uppercase tracking-wider flex items-center gap-1 transition disabled:opacity-50"
                title="Detect current GPS location"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                {isLocatingUser ? 'Locating...' : 'My Location'}
              </button>
              {isGeocoding && (
                <span className="text-[9px] text-indigo-600 font-black uppercase animate-pulse">Searching...</span>
              )}
              {!isGeocoding && zipSearch.length === 5 && (resolvedZips[zipSearch] || MI_ZIPS[zipSearch]) && (
                <span className="text-[9px] text-emerald-600 font-black uppercase flex items-center gap-1">
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"></path></svg>
                  Area Locked
                </span>
              )}
            </div>
          </div>
          <input
            type="text"
            maxLength={5}
            placeholder="Search Zip (e.g. 48201)"
            className="w-full border-2 border-slate-100 bg-slate-50 rounded-lg px-3 py-2.5 text-sm font-bold focus:border-indigo-500 focus:bg-white outline-none transition"
            value={zipSearch}
            onChange={(e) => setZipSearch(e.target.value.replace(/\D/g, ''))}
          />
        </div>

        <div>
          <label className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
            Search Radius
            <span className="text-indigo-600 text-xs">{radius} Miles</span>
          </label>
          <input
            type="range"
            min="5"
            max="150"
            step="5"
            className="w-full accent-indigo-600 h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer"
            value={radius}
            onChange={(e) => setRadius(parseInt(e.target.value))}
          />
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={displayedDirectory.length === 0}
            className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black uppercase tracking-widest rounded-lg transition shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-40"
            title="Export currently filtered list as CSV"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
            </svg>
            Export List (CSV)
          </button>
          {pinnedResourceId && (
            <button 
              onClick={() => setPinnedResourceId(null)}
              className="w-full py-2 bg-slate-100 text-slate-500 text-[10px] font-black uppercase tracking-widest rounded-lg hover:bg-slate-200 transition"
            >
              Clear Locked View
            </button>
          )}
        </div>
      </div>
    </div>

    {/* Directory List View for all Individual Entries */}
    <div className="mt-10 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <span>{activeTab === ResourceType.SPECIALIST ? 'MS Specialists Directory' : 'Directory View'}</span>
            <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
              {filteredData.length} Resources found in your area
            </span>
          </h3>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Every specialist is mapped as a distinct point on the map. Click any doctor to highlight on the map above.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          <div className="w-full sm:w-64">
            <input
              type="text"
              placeholder="Filter by name, clinic, or city..."
              value={directorySearch}
              onChange={(e) => setDirectorySearch(e.target.value)}
              className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-blue-600 outline-none transition"
            />
          </div>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={displayedDirectory.length === 0}
            className="flex items-center justify-center gap-2 bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-sm transition disabled:opacity-40 disabled:hover:bg-slate-900 whitespace-nowrap shrink-0"
            title="Export currently visible resources to CSV file"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
            </svg>
            Export CSV
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[500px] overflow-y-auto pr-1">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="p-4 rounded-xl border border-slate-200/80 bg-white shadow-sm animate-pulse flex flex-col justify-between h-44">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="h-4 bg-slate-200 rounded-md w-3/4"></div>
                  <div className="h-3.5 bg-slate-100 rounded w-12"></div>
                </div>
                <div className="h-3 bg-slate-100 rounded w-1/2 mb-2"></div>
                <div className="h-3 bg-slate-100 rounded w-1/3 mb-3"></div>
                <div className="h-3 bg-slate-100 rounded w-full mb-1"></div>
                <div className="h-3 bg-slate-100 rounded w-4/5"></div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-2">
                <div className="h-3 bg-slate-200 rounded w-20"></div>
                <div className="h-3 bg-slate-200 rounded w-16"></div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[500px] overflow-y-auto pr-1">
          {displayedDirectory.map((item) => (
            <div
              key={item.id}
              onClick={() => {
                setPinnedResourceId(item.id);
                window.scrollTo({ top: 180, behavior: 'smooth' });
              }}
              className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
                pinnedResourceId === item.id
                  ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-500/20 shadow-md'
                  : 'border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-white'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <h4 className="font-extrabold text-slate-900 text-sm leading-snug">
                    {item.name}
                  </h4>
                  {pinnedResourceId === item.id && (
                    <span className="bg-indigo-600 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded">
                      Active
                    </span>
                  )}
                </div>
                
                <p className="text-xs text-slate-600 font-medium mb-1">
                  {item.address}
                </p>
                <p className="text-xs text-slate-500 font-semibold mb-2">
                  {item.city}, MI {item.zip}
                </p>

                <p className="text-[11px] text-slate-600 italic line-clamp-2 mb-3 border-l-2 border-blue-300 pl-2">
                  {item.description}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200/60 mt-auto">
                <button
                  type="button"
                  className="text-[10px] font-bold text-blue-600 hover:text-blue-800 uppercase tracking-wider flex items-center gap-1"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"></path>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"></path>
                  </svg>
                  Focus on Map
                </button>

                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-[10px] font-bold text-slate-700 hover:text-indigo-600 underline"
                  >
                    View Profile &rarr;
                  </a>
                )}
              </div>
            </div>
          ))}

          {displayedDirectory.length === 0 && (
            <div className="col-span-full text-center py-10 text-slate-400 font-medium text-xs">
              No matching entries found.
            </div>
          )}
        </div>
      )}
    </div>
    </>
  );
};

export default MapBoard;
