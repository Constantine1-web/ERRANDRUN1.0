'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type MapMouseEvent,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  MapPin,
  Check,
  Search,
  X,
  Compass,
  Navigation,
  Building2,
  BookOpen,
  Coffee,
  BedDouble,
  Shield,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ErButton } from '@/components/er';
import {
  configureMapLibreWorker,
  getDistanceMeters,
  OPENFREEMAP_STYLES,
  UNIUYO_DEFAULT_CENTER,
  useIsDarkTheme,
  type GeoPoint,
} from '@/lib/openFreeMap';

interface CampusLandmark {
  id: string;
  name: string;
  campus: 'Main Campus' | 'Town Campus' | 'Annex Campus';
  category: 'gate' | 'faculty' | 'hostel' | 'library' | 'food' | 'admin' | 'medical';
  lat: number;
  lng: number;
  tag: string;
}

const CAMPUS_LANDMARKS: CampusLandmark[] = [
  // ── Main Campus (Nwaniba Road / Use Offot) ──
  {
    id: 'mc-gate',
    name: 'Main Campus Gate (Security Post)',
    campus: 'Main Campus',
    category: 'gate',
    lat: 5.0385,
    lng: 7.9892,
    tag: 'Main Entrance & Cab Park',
  },
  {
    id: 'mc-lib',
    name: 'University Central Library',
    campus: 'Main Campus',
    category: 'library',
    lat: 5.0392,
    lng: 7.988,
    tag: 'E-Library & Study Hub',
  },
  {
    id: 'mc-eng',
    name: 'Faculty of Engineering Complex',
    campus: 'Main Campus',
    category: 'faculty',
    lat: 5.041,
    lng: 7.9865,
    tag: 'Civil/Mech/Elect Depts',
  },
  {
    id: 'mc-sci',
    name: 'Faculty of Science & Laboratories',
    campus: 'Main Campus',
    category: 'faculty',
    lat: 5.0398,
    lng: 7.9872,
    tag: 'Science Quadrangle',
  },
  {
    id: 'mc-cafe',
    name: 'Campus Central Cafeteria & Food Hub',
    campus: 'Main Campus',
    category: 'food',
    lat: 5.0405,
    lng: 7.9878,
    tag: 'Student Food Court',
  },
  {
    id: 'mc-hall12',
    name: 'Male Hostels (Hall 1 & Hall 2)',
    campus: 'Main Campus',
    category: 'hostel',
    lat: 5.0425,
    lng: 7.984,
    tag: 'Undergraduate Residence',
  },
  {
    id: 'mc-hall34',
    name: 'Female Hostels (Hall 3 & Hall 4)',
    campus: 'Main Campus',
    category: 'hostel',
    lat: 5.043,
    lng: 7.986,
    tag: 'Female Quads',
  },
  {
    id: 'mc-hall6',
    name: 'New Hostel (Hall 6)',
    campus: 'Main Campus',
    category: 'hostel',
    lat: 5.0438,
    lng: 7.987,
    tag: 'Hostel Complex',
  },
  {
    id: 'mc-cbn',
    name: 'CBN Centre of Excellence / Auditoriums',
    campus: 'Main Campus',
    category: 'admin',
    lat: 5.0388,
    lng: 7.986,
    tag: 'Lecture Theaters',
  },
  {
    id: 'mc-etf',
    name: 'ETF Lecture Hall Complex',
    campus: 'Main Campus',
    category: 'faculty',
    lat: 5.0402,
    lng: 7.985,
    tag: 'Multi-purpose Lecture Halls',
  },
  {
    id: 'mc-admin',
    name: 'Student Affairs & Senate Building',
    campus: 'Main Campus',
    category: 'admin',
    lat: 5.039,
    lng: 7.989,
    tag: 'Bursary & Administration',
  },
  {
    id: 'mc-health',
    name: 'University Health Centre (Clinic)',
    campus: 'Main Campus',
    category: 'medical',
    lat: 5.037,
    lng: 7.9875,
    tag: 'Campus Medical Clinic',
  },
  {
    id: 'mc-agric',
    name: 'Faculty of Agriculture',
    campus: 'Main Campus',
    category: 'faculty',
    lat: 5.0418,
    lng: 7.988,
    tag: 'Agric Pavilion & Farms',
  },
  {
    id: 'mc-sports',
    name: 'University Sports Complex & Stadium',
    campus: 'Main Campus',
    category: 'admin',
    lat: 5.036,
    lng: 7.9895,
    tag: 'Sports Ground',
  },

  // ── Town Campus (Ikpa Road) ──
  {
    id: 'tc-gate',
    name: 'Town Campus Main Gate (Ikpa Road)',
    campus: 'Town Campus',
    category: 'gate',
    lat: 5.045,
    lng: 7.922,
    tag: 'Ikpa Road Gate',
  },
  {
    id: 'tc-arts',
    name: 'Faculty of Arts & Humanities',
    campus: 'Town Campus',
    category: 'faculty',
    lat: 5.046,
    lng: 7.921,
    tag: 'Onyema Hall & Depts',
  },
  {
    id: 'tc-law',
    name: 'Faculty of Law Complex',
    campus: 'Town Campus',
    category: 'faculty',
    lat: 5.0445,
    lng: 7.923,
    tag: 'Moot Court & Law Library',
  },
  {
    id: 'tc-pg',
    name: 'Postgraduate School (PG School)',
    campus: 'Town Campus',
    category: 'admin',
    lat: 5.0465,
    lng: 7.9205,
    tag: 'PG Directorate',
  },
  {
    id: 'tc-print',
    name: 'Ikpa Road Printing & Photocopy Hub',
    campus: 'Town Campus',
    category: 'food',
    lat: 5.044,
    lng: 7.9228,
    tag: 'Business Centre & Cybercafe',
  },

  // ── Annex Campus ──
  {
    id: 'ax-gate',
    name: 'Annex Campus Gate',
    campus: 'Annex Campus',
    category: 'gate',
    lat: 5.036,
    lng: 7.935,
    tag: 'Business/Environmental Gate',
  },
  {
    id: 'ax-bus',
    name: 'Faculty of Business Administration',
    campus: 'Annex Campus',
    category: 'faculty',
    lat: 5.0368,
    lng: 7.936,
    tag: 'Accounting & Marketing',
  },
];

function findNearestLandmark(
  lat: number,
  lng: number,
): { landmark: CampusLandmark; distance: number } | null {
  let closest: CampusLandmark | null = null;
  let minDistance = Infinity;

  for (const lm of CAMPUS_LANDMARKS) {
    const dist = getDistanceMeters({ lat, lng }, { lat: lm.lat, lng: lm.lng });
    if (dist < minDistance) {
      minDistance = dist;
      closest = lm;
    }
  }

  if (closest && minDistance < 350) {
    return { landmark: closest, distance: Math.round(minDistance) };
  }
  return null;
}

interface OsmPlaceResult {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
}

interface MapPickerInnerProps {
  initialLat?: number;
  initialLng?: number;
  onConfirm?: (lat: number, lng: number, address: string) => void;
  onSelect?: (lat: number, lng: number, address: string) => void;
  onCancel?: () => void;
  title?: string;
}

function createPickerPinElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.style.width = '30px';
  el.style.height = '30px';
  el.style.borderRadius = '9999px';
  el.style.background = '#2AD475';
  el.style.border = '3px solid #0C1A2B';
  el.style.boxShadow = '0 4px 12px rgba(0,0,0,0.35)';
  el.style.cursor = 'grab';
  return el;
}

export default function MapPickerInner({
  initialLat,
  initialLng,
  onConfirm,
  onSelect,
  onCancel,
  title = 'Pinpoint Campus Location',
}: MapPickerInnerProps) {
  const [position, setPosition] = useState<GeoPoint | null>(
    initialLat && initialLng ? { lat: initialLat, lng: initialLng } : null,
  );
  const [center, setCenter] = useState<GeoPoint>(position || UNIUYO_DEFAULT_CENTER);
  const [address, setAddress] = useState('');
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [osmResults, setOsmResults] = useState<OsmPlaceResult[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const isDark = useIsDarkTheme();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const appliedDarkRef = useRef<boolean>(isDark);
  const skipNextReverseRef = useRef<boolean>(false);

  const filteredLandmarks = useMemo(() => {
    if (!searchQuery.trim()) {
      return CAMPUS_LANDMARKS.slice(0, 8);
    }
    const q = searchQuery.toLowerCase();
    return CAMPUS_LANDMARKS.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.campus.toLowerCase().includes(q) ||
        l.tag.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  // Debounced remote OpenStreetMap Photon search via /api/maps/search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setOsmResults([]);
      setSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setSearchingRemote(true);

    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/maps/search?q=${encodeURIComponent(q)}`);
        const data = res.ok ? await res.json() : null;
        if (!cancelled && data?.success && Array.isArray(data.results)) {
          setOsmResults(data.results);
        }
      } catch {
        if (!cancelled) setOsmResults([]);
      } finally {
        if (!cancelled) setSearchingRemote(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [searchQuery]);

  // Initialize OpenFreeMap MapLibre instance once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    configureMapLibreWorker();

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: isDark ? OPENFREEMAP_STYLES.dark : OPENFREEMAP_STYLES.light,
      center: [center.lng, center.lat],
      zoom: 16,
      attributionControl: false,
    });

    map.addControl(new AttributionControl({ compact: true }), 'bottom-right');
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-left');

    map.on('click', (e: MapMouseEvent) => {
      skipNextReverseRef.current = false;
      setPosition({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      setShowDropdown(false);
    });

    mapRef.current = map;

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Day (liberty) / Night (dark) style cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedDarkRef.current === isDark) return;
    appliedDarkRef.current = isDark;
    map.setStyle(isDark ? OPENFREEMAP_STYLES.dark : OPENFREEMAP_STYLES.light);
  }, [isDark]);

  // Fly map when center changes programmatically
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({ center: [center.lng, center.lat], zoom: 16, duration: 600 });
  }, [center.lat, center.lng]);

  // Keep draggable marker synced to position
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!position) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    if (!markerRef.current) {
      const marker = new Marker({
        element: createPickerPinElement(),
        draggable: true,
      })
        .setLngLat([position.lng, position.lat])
        .addTo(map);

      marker.on('dragend', () => {
        const lngLat = marker.getLngLat();
        skipNextReverseRef.current = false;
        setPosition({ lat: lngLat.lat, lng: lngLat.lng });
      });

      markerRef.current = marker;
    } else {
      markerRef.current.setLngLat([position.lng, position.lat]);
    }
  }, [position]);

  // Reverse geocode tapped coordinates using local Campus Landmarks first, then OSM
  useEffect(() => {
    if (!position) return;
    if (skipNextReverseRef.current) {
      skipNextReverseRef.current = false;
      return;
    }

    let isMounted = true;
    setIsGeocoding(true);
    const nearest = findNearestLandmark(position.lat, position.lng);

    const geocode = async () => {
      try {
        if (nearest && nearest.distance < 65) {
          if (isMounted) setAddress(`${nearest.landmark.name}, ${nearest.landmark.campus}`);
          return;
        }

        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${position.lat}&lon=${position.lng}&zoom=18&addressdetails=1`,
        );
        const data = await res.json();

        if (!isMounted) return;
        if (nearest) {
          setAddress(
            `Near ${nearest.landmark.name} (~${nearest.distance}m), ${nearest.landmark.campus}`,
          );
        } else if (data?.display_name) {
          setAddress(data.display_name.split(',').slice(0, 3).join(',').trim());
        } else {
          setAddress(`Campus Location (${position.lat.toFixed(4)}, ${position.lng.toFixed(4)})`);
        }
      } catch {
        if (!isMounted) return;
        if (nearest) {
          setAddress(`${nearest.landmark.name}, ${nearest.landmark.campus}`);
        } else {
          setAddress(`Campus Spot (${position.lat.toFixed(4)}, ${position.lng.toFixed(4)})`);
        }
      } finally {
        if (isMounted) setIsGeocoding(false);
      }
    };

    const timer = setTimeout(geocode, 350);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [position]);

  const selectPlace = (item: { name: string; lat: number; lng: number; subtitle?: string }) => {
    skipNextReverseRef.current = true;
    const nextPos = { lat: item.lat, lng: item.lng };
    setPosition(nextPos);
    setCenter(nextPos);
    setAddress(item.subtitle ? `${item.name}, ${item.subtitle}` : item.name);
    setShowDropdown(false);
    setSearchQuery('');
  };

  const handleSearchSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    if (filteredLandmarks.length > 0) {
      const lm = filteredLandmarks[0];
      selectPlace({ name: lm.name, lat: lm.lat, lng: lm.lng, subtitle: lm.campus });
      return;
    }

    if (osmResults.length > 0) {
      const first = osmResults[0];
      selectPlace(first);
      return;
    }

    setIsGeocoding(true);
    try {
      const res = await fetch(`/api/maps/search?q=${encodeURIComponent(searchQuery.trim())}`);
      const data = res.ok ? await res.json() : null;
      if (data?.results?.length > 0) {
        selectPlace(data.results[0]);
      } else {
        toast.error('Location not found. Try tapping directly on the map or picking a campus landmark.');
      }
    } catch {
      toast.error('Search unavailable right now. Tap the map to drop your pin.');
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        skipNextReverseRef.current = false;
        const nextPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPosition(nextPos);
        setCenter(nextPos);
      },
      () => {
        toast.error('Unable to retrieve your current location. Allow location permissions.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const hasDropdownResults = filteredLandmarks.length > 0 || osmResults.length > 0 || searchingRemote;

  return (
    <div
      className="fixed inset-0 z-[100] backdrop-blur-sm flex flex-col items-center justify-center p-2 sm:p-4 animate-fadeIn"
      style={{ backgroundColor: 'var(--backdrop)' }}
    >
      <div
        className="bg-[var(--surface-raised)] w-full max-w-4xl h-[92dvh] max-h-[820px] rounded-3xl border border-er-border flex flex-col overflow-hidden text-er-text transition-colors"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        {/* ── MODAL HEADER ── */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-er-divider flex items-center justify-between gap-2 shrink-0 bg-[var(--surface-raised)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-er-green-soft text-er-green-text flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-er-text leading-tight truncate">
                {title}
              </h2>
              <p className="text-[11px] text-er-muted truncate">
                Tap map to drop pin, drag to adjust, or pick a spot below.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-xl text-er-muted hover:text-er-text hover:bg-er-surface-hover transition-colors"
            title="Cancel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── SEARCH & LANDMARK COMMAND BAR ── */}
        <div className="p-3 sm:p-4 bg-[var(--surface-secondary)] border-b border-er-divider shrink-0 space-y-2.5">
          <form onSubmit={handleSearchSubmit} className="relative flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-er-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setShowDropdown(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="Search campus spot or Uyo street…"
                className="w-full h-11 pl-10 pr-8 rounded-xl border border-er-border-input bg-er-surface text-xs sm:text-sm font-semibold text-er-text placeholder:text-er-muted focus:outline-none focus:border-[var(--accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setShowDropdown(false);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-er-muted hover:text-er-text p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <ErButton type="submit" variant="primary" size="sm" className="text-xs shrink-0 px-3 sm:px-4">
              Search
            </ErButton>

            <ErButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleGetCurrentLocation}
              aria-label="Use my current GPS location"
              className="text-xs shrink-0 inline-flex items-center gap-1.5 px-3"
              title="Use my GPS"
            >
              <Navigation className="w-3.5 h-3.5 text-er-green-text" />
              <span className="hidden sm:inline">My GPS</span>
            </ErButton>

            {/* Instant Landmarks + Live OSM Search Results */}
            {showDropdown && hasDropdownResults && (
              <div className="absolute top-12 left-0 right-0 z-[600] bg-[var(--surface-raised)] border border-er-border rounded-2xl shadow-[var(--shadow-modal)] max-h-64 overflow-y-auto divide-y divide-er-divider">
                {filteredLandmarks.length > 0 && (
                  <>
                    <div className="p-2 bg-[var(--surface-secondary)] text-[10px] font-bold text-er-muted uppercase tracking-wider">
                      Verified Campus Landmarks
                    </div>
                    {filteredLandmarks.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          selectPlace({
                            name: item.name,
                            lat: item.lat,
                            lng: item.lng,
                            subtitle: item.campus,
                          })
                        }
                        className="w-full p-3 text-left hover:bg-er-surface-hover flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-er-green-soft text-er-green-text flex items-center justify-center shrink-0">
                            {item.category === 'library' ? (
                              <BookOpen className="w-3.5 h-3.5" />
                            ) : item.category === 'food' ? (
                              <Coffee className="w-3.5 h-3.5" />
                            ) : item.category === 'hostel' ? (
                              <BedDouble className="w-3.5 h-3.5" />
                            ) : item.category === 'gate' ? (
                              <Shield className="w-3.5 h-3.5" />
                            ) : (
                              <Building2 className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-er-text leading-tight truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-er-muted truncate">
                              {item.campus} · {item.tag}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-er-green-text shrink-0">
                          Snap →
                        </span>
                      </button>
                    ))}
                  </>
                )}

                {osmResults.length > 0 && (
                  <>
                    <div className="p-2 bg-[var(--surface-secondary)] text-[10px] font-bold text-er-muted uppercase tracking-wider">
                      Uyo Places
                    </div>
                    {osmResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => selectPlace(place)}
                        className="w-full p-3 text-left hover:bg-er-surface-hover flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-er-surface text-er-muted border border-er-border flex items-center justify-center shrink-0">
                            <MapPin className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-er-text leading-tight truncate">
                              {place.name}
                            </p>
                            <p className="text-[11px] text-er-muted truncate">{place.subtitle}</p>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-er-green-text shrink-0">
                          Pick →
                        </span>
                      </button>
                    ))}
                  </>
                )}

                {searchingRemote && (
                  <div className="p-3 text-xs text-er-muted">Searching nearby places…</div>
                )}
              </div>
            )}
          </form>

          {/* Quick-Pick Landmark Chips Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-er-muted shrink-0 mr-1 hidden sm:inline">
              Quick Snaps:
            </span>
            {[
              { id: 'mc-gate', label: 'Main Gate', lat: 5.0385, lng: 7.9892, name: 'Main Campus Gate', subtitle: 'Main Campus' },
              { id: 'mc-lib', label: 'Library', lat: 5.0392, lng: 7.988, name: 'University Central Library', subtitle: 'Main Campus' },
              { id: 'mc-eng', label: 'Engineering', lat: 5.041, lng: 7.9865, name: 'Faculty of Engineering', subtitle: 'Main Campus' },
              { id: 'mc-cafe', label: 'Cafeteria', lat: 5.0405, lng: 7.9878, name: 'Campus Central Cafeteria', subtitle: 'Main Campus' },
              { id: 'mc-hostel', label: 'Hostels (Hall 1-6)', lat: 5.0425, lng: 7.984, name: 'Main Campus Hostels', subtitle: 'Main Campus' },
              { id: 'tc-gate', label: 'Town Gate (Ikpa)', lat: 5.045, lng: 7.922, name: 'Town Campus Gate', subtitle: 'Town Campus' },
              { id: 'tc-law', label: 'Faculty of Law', lat: 5.0445, lng: 7.923, name: 'Faculty of Law', subtitle: 'Town Campus' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => selectPlace(chip)}
                className="min-h-[34px] px-3 py-1 rounded-full bg-er-surface hover:bg-er-surface-hover border border-er-border text-[11px] font-bold text-er-text hover:border-[var(--accent)] transition-all shrink-0 whitespace-nowrap"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── INTERACTIVE OPENFREEMAP VECTOR CANVAS ── */}
        <div className="flex-1 relative w-full bg-er-map overflow-hidden min-h-[220px]">
          <div ref={mapContainerRef} className="w-full h-full" />

          {!position && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-none z-10 w-[90%] max-w-sm flex justify-center">
              <div className="bg-[var(--sidebar-bg)]/95 text-[var(--sidebar-text-strong)] px-4 py-2 rounded-full font-bold text-xs backdrop-blur-md shadow-xl border border-er-border flex items-center gap-2 text-center">
                <Compass className="w-3.5 h-3.5 text-er-green shrink-0" />
                <span>Tap anywhere on the map to drop pin</span>
              </div>
            </div>
          )}
        </div>

        {/* ── MODAL FOOTER & CONFIRM PANEL ── */}
        <div className="p-4 sm:p-5 bg-[var(--surface-raised)] border-t border-er-divider shrink-0 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-er-green-text flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  Selected Campus Location
                </span>
                {isGeocoding && (
                  <span className="text-[11px] text-er-warn-text font-bold animate-pulse">
                    (Locking coordinates…)
                  </span>
                )}
              </div>

              <div className="mt-1">
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={isGeocoding ? 'Resolving campus landmark…' : 'Tap map or pick landmark above'}
                  className="w-full h-11 px-3.5 rounded-xl border border-er-border-input bg-[var(--surface-secondary)] text-er-text placeholder:text-er-muted font-bold text-xs sm:text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              {position && (
                <p className="text-[11px] font-mono text-er-muted mt-1">
                  GPS: {position.lat.toFixed(6)}, {position.lng.toFixed(6)}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0">
              <ErButton type="button" variant="secondary" size="sm" onClick={onCancel}>
                Cancel
              </ErButton>
              <ErButton
                type="button"
                variant="primary"
                size="md"
                disabled={!position || isGeocoding || !address.trim()}
                onClick={() => {
                  if (position) {
                    if (onConfirm) onConfirm(position.lat, position.lng, address.trim());
                    if (onSelect) onSelect(position.lat, position.lng, address.trim());
                  }
                }}
              >
                <Check className="w-4 h-4" />
                Confirm Location
              </ErButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
