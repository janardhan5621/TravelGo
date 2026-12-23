import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Bookmark,
  Car,
  CheckCircle2,
  Compass,
  Crosshair,
  ExternalLink,
  Heart,
  MapPin,
  Navigation,
  Radio,
  Route as RouteIcon,
  Star,
  Tag,
  Trash2,
  Utensils,
} from 'lucide-react';
import { apiRequest, formatCurrency, getAuthToken } from '../../lib/api.ts';
import {
  VEHICLE_CATEGORY_META,
  buildEstimatedRoutes,
  buildGoogleMapsDirUrl,
  buildGoogleMapsFoodSearchUrl,
  haversineKm,
} from '../../lib/geo.ts';
import { downloadRideReceipt } from '../../lib/receipt.ts';
import type {
  Destination,
  FareBreakdown,
  FoodPlace,
  RideBooking,
  SavedPlace,
  User,
  Vehicle,
  VehicleCategory,
} from '../../types.ts';
import { SafeImage } from './SafeImage.tsx';

interface InteractiveMapPageProps {
  destinations: Destination[];
  wishlistIds: string[];
  user: User | null;
  googleMapsConfigured?: boolean;
  initialTab?: HubTab;
  onToggleWishlist: (destinationId: string) => void;
  onSelectDestination: (destinationId: string) => void;
  onRequireAuth: () => void;
}

type HubTab = 'vehicles' | 'routes' | 'food' | 'places';

const FOOD_CATEGORIES = [
  'Restaurants',
  'Cafes',
  'Hotels',
  'Food Courts',
  'Street Food',
  'Fast Food',
  'Bakeries',
  'Vegetarian',
];

export function InteractiveMapPage({
  destinations,
  wishlistIds,
  user,
  googleMapsConfigured = false,
  initialTab,
  onToggleWishlist,
  onSelectDestination,
  onRequireAuth,
}: InteractiveMapPageProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerDestRef = useRef<L.LayerGroup | null>(null);
  const layerMobilityRef = useRef<L.LayerGroup | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const pickModeRef = useRef<'pickup' | 'drop' | 'none'>('none');

  const [hubTab, setHubTab] = useState<HubTab>(initialTab || 'vehicles');
  useEffect(() => {
    if (initialTab) setHubTab(initialTab);
  }, [initialTab]);
  const [selectedDestId, setSelectedDestId] = useState<string>(destinations[0]?.destination_id || '');
  const [pickMode, setPickMode] = useState<'pickup' | 'drop' | 'none'>('none');

  // Live User GPS state
  const [userPos, setUserPos] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [userTrail, setUserTrail] = useState<[number, number][]>([]);
  const [trackingGps, setTrackingGps] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsError, setGpsError] = useState('');

  // Pickup & Drop-off
  const [pickup, setPickup] = useState<{ lat: number; lng: number; address: string } | null>(null);
  const [drop, setDrop] = useState<{ lat: number; lng: number; address: string } | null>(null);

  // Vehicles & Discovery Filters
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehCategory, setVehCategory] = useState<string>('all');
  const [vehSort, setVehSort] = useState<'price' | 'nearest' | 'fastest'>('price');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [couponCode, setCouponCode] = useState('');
  const [fareQuote, setFareQuote] = useState<{ distance_km: number; estimated_duration_min: number; fare_breakdown: FareBreakdown } | null>(null);
  const [bookingError, setBookingError] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);

  // Active Ride Live Tracking via authenticated SSE
  const [activeRide, setActiveRide] = useState<RideBooking | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);

  // Route selection
  const [selectedMode, setSelectedMode] = useState<'driving' | 'two_wheeler' | 'cycling' | 'walking' | 'transit'>('driving');

  // Nearby Food Zones (honest API check, zero fabricated places)
  const [foodCategory, setFoodCategory] = useState('Restaurants');
  const [foodOpenOnly, setFoodOpenOnly] = useState(false);
  const [foodMinRating, setFoodMinRating] = useState('0');
  const [foodPlaces, setFoodPlaces] = useState<FoodPlace[]>([]);
  const [foodNotice, setFoodNotice] = useState('');

  // Saved Places
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([]);
  const [saveLabel, setSaveLabel] = useState('');
  const [saveCategory, setSaveCategory] = useState<SavedPlace['category']>('favorite');

  const selectedDest = destinations.find((d) => d.destination_id === selectedDestId) || destinations[0] || null;
  const referenceCenter = useMemo(() => {
    if (pickup) return { lat: pickup.lat, lng: pickup.lng };
    if (userPos) return { lat: userPos.lat, lng: userPos.lng };
    if (selectedDest?.latitude != null && selectedDest?.longitude != null) {
      return { lat: selectedDest.latitude, lng: selectedDest.longitude };
    }
    return { lat: 36.3932, lng: 25.4615 };
  }, [pickup, userPos, selectedDest]);

  const routeOptions = useMemo(() => {
    if (!pickup || !drop) return [];
    return buildEstimatedRoutes(pickup.lat, pickup.lng, drop.lat, drop.lng);
  }, [pickup, drop]);

  useEffect(() => {
    pickModeRef.current = pickMode;
  }, [pickMode]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [26, 28],
      zoom: 2,
      minZoom: 2,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);
    layerDestRef.current = L.layerGroup().addTo(map);
    layerMobilityRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const mode = pickModeRef.current;
      if (mode === 'none') return;
      const lat = Math.round(e.latlng.lat * 100000) / 100000;
      const lng = Math.round(e.latlng.lng * 100000) / 100000;
      const label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      if (mode === 'pickup') {
        setPickup({ lat, lng, address: label });
        setPickMode('drop');
      } else {
        setDrop({ lat, lng, address: label });
        setPickMode('none');
      }
    });

    mapRef.current = map;
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      layerDestRef.current = null;
      layerMobilityRef.current = null;
    };
  }, []);

  // Draw destination markers
  useEffect(() => {
    const layer = layerDestRef.current;
    if (!layer) return;
    layer.clearLayers();
    destinations.forEach((d) => {
      const lat = d.latitude ?? 20;
      const lng = d.longitude ?? 0;
      const isActive = d.destination_id === selectedDestId;
      const marker = L.circleMarker([lat, lng], {
        radius: isActive ? 9 : 6,
        color: isActive ? '#E0F2FE' : '#38BDF8',
        weight: isActive ? 3 : 2,
        fillColor: isActive ? '#0EA5E9' : '#0284C7',
        fillOpacity: 0.9,
      });
      marker.bindTooltip(`${d.name}, ${d.country}`, { direction: 'top', offset: [0, -8] });
      marker.on('click', () => {
        setSelectedDestId(d.destination_id);
        if (pickModeRef.current === 'drop') {
          setDrop({ lat, lng, address: `${d.name}, ${d.country}` });
          setPickMode('none');
        }
      });
      marker.addTo(layer);
    });
  }, [destinations, selectedDestId]);

  // Draw user GPS, trail, pickup/drop, route line, live vehicles, and assigned driver
  useEffect(() => {
    const layer = layerMobilityRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (userTrail.length > 1) {
      L.polyline(userTrail, { color: '#38BDF8', weight: 2.5, opacity: 0.55, dashArray: '4 6' }).addTo(layer);
    }

    if (userPos) {
      if (userPos.accuracy && userPos.accuracy > 0 && userPos.accuracy < 20000) {
        L.circle([userPos.lat, userPos.lng], {
          radius: userPos.accuracy,
          color: '#38BDF8',
          weight: 1,
          fillColor: '#0EA5E9',
          fillOpacity: 0.14,
        }).addTo(layer);
      }
      L.circleMarker([userPos.lat, userPos.lng], {
        radius: 7,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#22D3EE',
        fillOpacity: 1,
      })
        .bindTooltip(`Your GPS location${userPos.accuracy ? ` (±${Math.round(userPos.accuracy)}m)` : ''}`, { direction: 'top' })
        .addTo(layer);
    }

    if (pickup) {
      L.circleMarker([pickup.lat, pickup.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#10B981',
        fillOpacity: 1,
      })
        .bindTooltip(`Pickup: ${pickup.address}`, { direction: 'top' })
        .addTo(layer);
    }

    if (drop) {
      L.circleMarker([drop.lat, drop.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#F43F5E',
        fillOpacity: 1,
      })
        .bindTooltip(`Drop-off: ${drop.address}`, { direction: 'top' })
        .addTo(layer);
    }

    if (pickup && drop) {
      const modeColor =
        selectedMode === 'walking' ? '#34D399' : selectedMode === 'cycling' ? '#FBBF24' : selectedMode === 'two_wheeler' ? '#FB923C' : '#38BDF8';
      L.polyline(
        [
          [pickup.lat, pickup.lng],
          [drop.lat, drop.lng],
        ],
        {
          color: modeColor,
          weight: 3.5,
          opacity: 0.9,
          dashArray: selectedMode === 'walking' ? '4 8' : '8 6',
        }
      ).addTo(layer);
    }

    // Live vehicle markers (only vehicles with real reported GPS coordinates)
    vehicles.forEach((v) => {
      if (v.lat == null || v.lng == null) return;
      const meta = VEHICLE_CATEGORY_META[v.category];
      const icon = L.divIcon({
        className: 'tg-veh-pin',
        html: `<div style="background:${meta.color};color:#060D1A;font-weight:800;font-size:10px;padding:2px 6px;border-radius:999px;border:2px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.45);white-space:nowrap;">${meta.short}</div>`,
        iconSize: [38, 22],
        iconAnchor: [19, 11],
      });
      L.marker([v.lat, v.lng], { icon })
        .bindTooltip(`${v.name}${v.is_demo ? ' (DEMO)' : ' (LIVE)'}`, { direction: 'top', offset: [0, -10] })
        .on('click', () => setSelectedVehicleId(v.vehicle_id))
        .addTo(layer);
    });

    // Assigned driver live GPS marker
    if (activeRide?.driver_location) {
      const dl = activeRide.driver_location;
      const drvIcon = L.divIcon({
        className: 'tg-drv-pin',
        html: `<div style="background:#FBBF24;color:#060D1A;font-weight:800;font-size:10px;padding:3px 7px;border-radius:999px;border:2px solid #fff;box-shadow:0 0 14px rgba(251,191,36,0.75);white-space:nowrap;">DRIVER</div>`,
        iconSize: [52, 24],
        iconAnchor: [26, 12],
      });
      L.marker([dl.lat, dl.lng], { icon: drvIcon })
        .bindTooltip(`Assigned driver: ${activeRide.driver_name || 'Live GPS'}`, { direction: 'top', offset: [0, -12] })
        .addTo(layer);

      if (pickup) {
        L.polyline(
          [
            [dl.lat, dl.lng],
            [pickup.lat, pickup.lng],
          ],
          { color: '#FBBF24', weight: 2.5, dashArray: '5 5', opacity: 0.85 }
        ).addTo(layer);
      }
    }
  }, [userPos, userTrail, pickup, drop, vehicles, activeRide, selectedMode]);

  // Fetch vehicles whenever filters or coordinates change
  const fetchVehicles = useCallback(async () => {
    const params = new URLSearchParams({
      category: vehCategory,
      sort: vehSort,
      available_only: String(availableOnly),
    });
    if (pickup) {
      params.set('lat', String(pickup.lat));
      params.set('lng', String(pickup.lng));
    } else if (userPos) {
      params.set('lat', String(userPos.lat));
      params.set('lng', String(userPos.lng));
    }
    if (drop) {
      params.set('drop_lat', String(drop.lat));
      params.set('drop_lng', String(drop.lng));
    }
    try {
      const res = await apiRequest<{ vehicles: Vehicle[] }>(`/api/vehicles?${params.toString()}`);
      setVehicles(res.vehicles);
      if (!selectedVehicleId && res.vehicles[0]) {
        setSelectedVehicleId(res.vehicles[0].vehicle_id);
      }
    } catch {
      // ignore transient error
    }
  }, [vehCategory, vehSort, availableOnly, pickup, drop, userPos, selectedVehicleId]);

  useEffect(() => {
    void fetchVehicles();
  }, [fetchVehicles]);

  // Fetch fare quote when vehicle/pickup/drop change
  useEffect(() => {
    if (!pickup || !drop || !selectedVehicleId) {
      setFareQuote(null);
      return;
    }
    let active = true;
    apiRequest<{ distance_km: number; estimated_duration_min: number; fare_breakdown: FareBreakdown }>('/api/rides/quote', {
      method: 'POST',
      body: JSON.stringify({
        vehicle_id: selectedVehicleId,
        pickup_lat: pickup.lat,
        pickup_lng: pickup.lng,
        drop_lat: drop.lat,
        drop_lng: drop.lng,
        coupon_code: couponCode,
      }),
    })
      .then((res) => {
        if (active) {
          setFareQuote(res);
          setBookingError('');
        }
      })
      .catch((err) => {
        if (active) {
          setFareQuote(null);
          if (couponCode.trim()) setBookingError(err instanceof Error ? err.message : 'Invalid coupon.');
        }
      });
    return () => {
      active = false;
    };
  }, [pickup, drop, selectedVehicleId, couponCode]);

  // Load saved places for authenticated user
  const loadSavedPlaces = useCallback(async () => {
    if (!user) {
      setSavedPlaces([]);
      return;
    }
    try {
      const res = await apiRequest<{ places: SavedPlace[] }>('/api/saved-places');
      setSavedPlaces(res.places);
    } catch {
      setSavedPlaces([]);
    }
  }, [user]);

  useEffect(() => {
    void loadSavedPlaces();
  }, [loadSavedPlaces]);

  // Load food discovery status honestly
  useEffect(() => {
    if (hubTab !== 'food') return;
    apiRequest<{ configured: boolean; places: FoodPlace[]; message: string }>(
      `/api/food/nearby?lat=${referenceCenter.lat}&lng=${referenceCenter.lng}&category=${encodeURIComponent(foodCategory)}`
    )
      .then((res) => {
        setFoodPlaces(res.places || []);
        setFoodNotice(res.message);
      })
      .catch(() => {
        setFoodNotice('Unable to query nearby food discovery service.');
      });
  }, [hubTab, foodCategory, referenceCenter.lat, referenceCenter.lng]);

  // Authenticated SSE stream for active ride tracking
  useEffect(() => {
    if (!activeRide || !user || ['Completed', 'Cancelled'].includes(activeRide.status)) {
      setStreamConnected(false);
      return;
    }
    const token = getAuthToken();
    if (!token) return;
    const ctrl = new AbortController();

    (async () => {
      try {
        const res = await fetch(`/api/rides/${activeRide.ride_id}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) return;
        setStreamConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';
          for (const block of parts) {
            const line = block.split('\n').find((l) => l.startsWith('data: '));
            if (!line) continue;
            try {
              const payload = JSON.parse(line.slice(6));
              if (payload.type === 'snapshot' || payload.type === 'status') {
                setActiveRide(payload.ride);
              } else if (payload.type === 'location' && payload.location) {
                setActiveRide((prev) => (prev ? { ...prev, driver_location: payload.location } : prev));
              }
            } catch {
              // ignore malformed chunk
            }
          }
        }
      } catch {
        setStreamConnected(false);
      }
    })();

    return () => {
      ctrl.abort();
      setStreamConnected(false);
    };
  }, [activeRide?.ride_id, activeRide?.status, user]);

  // Browser GPS Controls
  const handleLocateOnce = () => {
    setGpsError('');
    if (!('geolocation' in navigator)) {
      setGpsError('Your browser does not support GPS geolocation.');
      return;
    }
    setGpsStatus('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        setUserPos(next);
        setUserTrail((prev) => [...prev.slice(-24), [next.lat, next.lng]]);
        if (!pickup) {
          setPickup({ lat: next.lat, lng: next.lng, address: `My GPS (${next.lat.toFixed(4)}, ${next.lng.toFixed(4)})` });
        }
        setGpsStatus(
          next.accuracy > 150
            ? `Low GPS accuracy (±${Math.round(next.accuracy)}m)`
            : `Located (±${Math.round(next.accuracy)}m)`
        );
        mapRef.current?.flyTo([next.lat, next.lng], 13, { duration: 0.9 });
      },
      (err) => {
        setGpsStatus('');
        if (err.code === err.PERMISSION_DENIED) setGpsError('Location permission was denied. Enable it in browser settings or pick pickup manually on the map.');
        else if (err.code === err.TIMEOUT) setGpsError('GPS request timed out. Try again or select a point manually.');
        else setGpsError('GPS position is currently unavailable.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  };

  const toggleLiveWatch = () => {
    setGpsError('');
    if (trackingGps) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setTrackingGps(false);
      setGpsStatus('Location sharing stopped');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Browser geolocation is unavailable.');
      return;
    }
    setTrackingGps(true);
    setGpsStatus('Live GPS active');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        setUserPos(next);
        setUserTrail((prev) => {
          const last = prev[prev.length - 1];
          if (last && haversineKm(last[0], last[1], next.lat, next.lng) < 0.01) return prev;
          return [...prev.slice(-39), [next.lat, next.lng]];
        });
        setGpsStatus(
          next.accuracy > 150
            ? `Live GPS (low accuracy ±${Math.round(next.accuracy)}m)`
            : `Live GPS (±${Math.round(next.accuracy)}m)`
        );
      },
      (err) => {
        setTrackingGps(false);
        setGpsStatus('');
        setGpsError(err.code === err.PERMISSION_DENIED ? 'Location permission denied.' : 'Live GPS watch error or timeout.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 }
    );
  };

  const handleConfirmRide = async () => {
    setBookingError('');
    setBookingSuccess('');
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!pickup || !drop || !selectedVehicleId) {
      setBookingError('Please select pickup, destination, and a vehicle first.');
      return;
    }
    setBookingBusy(true);
    try {
      const res = await apiRequest<{ ride: RideBooking }>('/api/rides', {
        method: 'POST',
        body: JSON.stringify({
          vehicle_id: selectedVehicleId,
          pickup_lat: pickup.lat,
          pickup_lng: pickup.lng,
          pickup_address: pickup.address,
          drop_lat: drop.lat,
          drop_lng: drop.lng,
          drop_address: drop.address,
          travel_mode: selectedMode,
          coupon_code: couponCode,
        }),
      });
      setActiveRide(res.ride);
      setBookingSuccess(`Ride ${res.ride.ride_id} booked (${res.ride.status}). Payment: ${res.ride.payment_status}.`);
      void fetchVehicles();
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Unable to book ride.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleCancelActiveRide = async () => {
    if (!activeRide) return;
    try {
      const res = await apiRequest<{ ride: RideBooking }>(`/api/rides/${activeRide.ride_id}`, { method: 'DELETE' });
      setActiveRide(res.ride);
      setBookingSuccess(`Ride ${res.ride.ride_id} cancelled.`);
      void fetchVehicles();
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Could not cancel ride.');
    }
  };

  const handleSavePlace = async (source: 'pickup' | 'drop') => {
    const pt = source === 'pickup' ? pickup : drop;
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!pt || !saveLabel.trim()) return;
    try {
      await apiRequest('/api/saved-places', {
        method: 'POST',
        body: JSON.stringify({
          label: saveLabel.trim(),
          address: pt.address,
          lat: pt.lat,
          lng: pt.lng,
          category: saveCategory,
        }),
      });
      setSaveLabel('');
      void loadSavedPlaces();
    } catch {
      // ignore
    }
  };

  const handleDeletePlace = async (id: string) => {
    try {
      await apiRequest(`/api/saved-places/${id}`, { method: 'DELETE' });
      void loadSavedPlaces();
    } catch {
      // ignore
    }
  };

  const focusDestination = (d: Destination) => {
    setSelectedDestId(d.destination_id);
    if (d.latitude != null && d.longitude != null) {
      mapRef.current?.flyTo([d.latitude, d.longitude], 6, { duration: 0.9 });
    }
  };

  const filteredFood = useMemo(() => {
    const minR = Number(foodMinRating) || 0;
    return foodPlaces.filter((f) => {
      if (foodOpenOnly && !f.open_now) return false;
      if ((f.rating || 0) < minR) return false;
      return true;
    });
  }, [foodPlaces, foodOpenOnly, foodMinRating]);

  return (
    <section className="max-w-7xl mx-auto px-6 py-10">
      <div className="mb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mb-1.5">
            Smart Travel &amp; Live Mobility Map
          </h1>
          <p className="text-sm text-slate-400">
            Track your live GPS, click the map to choose pickup &amp; drop-off, compare estimated routes, book vehicles, and launch external directions.
          </p>
        </div>

        {/* Status notice for optional Google Maps API */}
        {!googleMapsConfigured && (
          <div className="tg-glass px-3.5 py-2 rounded-lg text-xs text-sky-200 border border-sky-500/30">
            OpenStreetMap / CARTO active (no Google Maps API key required). Demo vehicles are labeled <strong className="text-amber-300">DEMO DATA</strong>.
          </div>
        )}
      </div>

      {/* Pickup / Drop Controls Bar */}
      <div className="tg-glass rounded-xl p-4 mb-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPickMode(pickMode === 'pickup' ? 'none' : 'pickup')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
              pickMode === 'pickup'
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-[#060D1A] border-slate-700 text-emerald-300 hover:border-emerald-400'
            }`}
          >
            {pickMode === 'pickup' ? 'Click Map...' : 'Set Pickup'}
          </button>
          <input
            type="text"
            value={pickup?.address || ''}
            onChange={(e) => pickup && setPickup({ ...pickup, address: e.target.value })}
            placeholder="Use GPS or click map"
            className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          />
        </div>

        <div className="md:col-span-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPickMode(pickMode === 'drop' ? 'none' : 'drop')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
              pickMode === 'drop'
                ? 'bg-rose-600 border-rose-400 text-white'
                : 'bg-[#060D1A] border-slate-700 text-rose-300 hover:border-rose-400'
            }`}
          >
            {pickMode === 'drop' ? 'Click Map...' : 'Set Drop-off'}
          </button>
          <input
            type="text"
            value={drop?.address || ''}
            onChange={(e) => drop && setDrop({ ...drop, address: e.target.value })}
            placeholder="Click map or destination"
            className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          />
        </div>

        <div className="md:col-span-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleLocateOnce}
            className="btn-3d-outline inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-sky-500/40 bg-sky-950/40 text-xs font-semibold text-sky-200 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            My Location
          </button>
          <button
            type="button"
            onClick={toggleLiveWatch}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
              trackingGps
                ? 'bg-cyan-600 border-cyan-300 text-white'
                : 'border-slate-700 bg-[#060D1A] text-slate-200 hover:border-sky-400'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${trackingGps ? 'animate-pulse' : ''}`} />
            {trackingGps ? 'Stop GPS' : 'Live Watch'}
          </button>
        </div>

        {(gpsStatus || gpsError) && (
          <div className="md:col-span-12 text-xs flex flex-wrap items-center gap-3 pt-1">
            {gpsStatus && <span className="text-cyan-300">{gpsStatus}</span>}
            {gpsError && <span className="text-rose-300">{gpsError}</span>}
          </div>
        )}
      </div>

      {/* Main Map + Multi-Tool Smart Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Map Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl overflow-hidden border border-[#1E3250] bg-[#0B1526] h-[440px] lg:h-[560px] relative z-10 shadow-2xl">
            <div ref={mapElRef} className="w-full h-full" />
            {/* Floating Current Location FAB */}
            <button
              type="button"
              onClick={handleLocateOnce}
              title="Center on my current location"
              aria-label="Center on my current location"
              className="absolute bottom-5 right-5 z-[400] p-3 rounded-full bg-sky-600 hover:bg-sky-500 text-white border border-sky-300/60 shadow-xl cursor-pointer transition-transform hover:scale-105 active:scale-95"
            >
              <Crosshair className="w-5 h-5" />
            </button>
            {pickMode !== 'none' && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[400] px-4 py-1.5 rounded-full bg-[#060D1A]/90 border border-sky-400 text-xs font-semibold text-sky-200 shadow-lg pointer-events-none">
                Tap anywhere on the map to place {pickMode === 'pickup' ? 'Pickup' : 'Drop-off'} pin
              </div>
            )}
          </div>

          {/* Active Ride Live Tracking Card */}
          {activeRide && (
            <div className="tg-glass-strong tg-confirm-pop rounded-xl p-5 border border-sky-400/40">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-sky-300 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Ride {activeRide.ride_id} · {activeRide.status}</span>
                    {streamConnected && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px]">
                        <Radio className="w-3 h-3 animate-pulse" />
                        Live Stream
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-white mt-1">
                    {activeRide.vehicle_name} {activeRide.is_demo_vehicle && <span className="text-[10px] ml-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">DEMO DATA</span>}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-lg font-bold text-white">{formatCurrency(activeRide.total_fare)}</div>
                  <div className="text-[11px] text-amber-300">Payment: {activeRide.payment_status}</div>
                </div>
              </div>

              <div className="text-xs text-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                <div>Driver: <strong className="text-white">{activeRide.driver_name || 'Awaiting driver assignment'}</strong></div>
                <div>
                  Driver GPS:{' '}
                  <strong className={activeRide.driver_location ? 'text-emerald-300' : 'text-slate-400'}>
                    {activeRide.driver_location
                      ? `${activeRide.driver_location.lat.toFixed(4)}, ${activeRide.driver_location.lng.toFixed(4)}`
                      : 'Waiting for driver GPS signal'}
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadRideReceipt(activeRide)}
                  className="btn-3d px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Download Receipt
                </button>
                {activeRide.status !== 'Cancelled' && activeRide.status !== 'Completed' && (
                  <button
                    type="button"
                    onClick={() => void handleCancelActiveRide()}
                    className="btn-3d-outline px-3.5 py-1.5 rounded-lg border border-rose-500/50 text-xs font-semibold text-rose-300 cursor-pointer"
                  >
                    Cancel Ride
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Smart Mobility Panel */}
        <div className="lg:col-span-5 space-y-4">
          {/* Panel Switcher Tabs */}
          <div className="tg-glass rounded-xl p-1 grid grid-cols-4 gap-1">
            {([
              ['vehicles', 'Vehicles', Car],
              ['routes', 'Routes', RouteIcon],
              ['food', 'Food', Utensils],
              ['places', 'Places', Compass],
            ] as [HubTab, string, typeof Car][]).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setHubTab(key)}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  hubTab === key ? 'bg-sky-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Tab 1: Vehicles & Booking */}
          {hubTab === 'vehicles' && (
            <div className="tg-glass rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Nearby &amp; Fleet Vehicles</h2>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="accent-sky-500"
                  />
                  Available only
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={vehCategory}
                  onChange={(e) => setVehCategory(e.target.value)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                >
                  <option value="all">All categories</option>
                  {(Object.keys(VEHICLE_CATEGORY_META) as VehicleCategory[]).map((cat) => (
                    <option key={cat} value={cat}>{VEHICLE_CATEGORY_META[cat].label}</option>
                  ))}
                </select>
                <select
                  value={vehSort}
                  onChange={(e) => setVehSort(e.target.value as 'price' | 'nearest' | 'fastest')}
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                >
                  <option value="price">Lowest fare</option>
                  <option value="nearest">Nearest live GPS</option>
                  <option value="fastest">Fastest arrival</option>
                </select>
              </div>

              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {vehicles.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No vehicles match these filters.</p>
                ) : (
                  vehicles.map((v) => {
                    const meta = VEHICLE_CATEGORY_META[v.category];
                    const active = v.vehicle_id === selectedVehicleId;
                    return (
                      <button
                        key={v.vehicle_id}
                        type="button"
                        onClick={() => setSelectedVehicleId(v.vehicle_id)}
                        className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'bg-sky-950/60 border-sky-400 shadow-[0_0_20px_-8px_rgba(56,189,248,0.6)]'
                            : 'bg-[#081222] border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded text-[#060D1A]"
                                style={{ backgroundColor: meta.color }}
                              >
                                {meta.short}
                              </span>
                              <span className="text-xs font-semibold text-white">{v.name}</span>
                              {v.is_demo ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  DEMO DATA
                                </span>
                              ) : v.location_updated_at ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                                  LIVE GPS
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">
                              {v.registration_number} · {v.capacity} seats · {v.available ? 'Available' : 'Busy'}
                              {v.distance_km != null ? ` · ${v.distance_km} km away` : ''}
                              {v.eta_min != null ? ` · ETA ${v.eta_min} min` : ''}
                            </div>
                          </div>
                          <div className="font-mono text-sm font-bold text-white shrink-0">
                            {formatCurrency(v.estimated_fare ?? v.base_fare)}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Coupon & Fare Breakdown */}
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Optional coupon code (e.g. OCEAN15)"
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono uppercase rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                  />
                </div>

                {fareQuote ? (
                  <div className="bg-[#081222] border border-slate-800 rounded-lg p-3 text-xs space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Est. distance / time</span>
                      <span className="font-mono text-slate-200">{fareQuote.distance_km} km · {fareQuote.estimated_duration_min} min</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Base + distance + time</span>
                      <span className="font-mono text-slate-200">
                        {formatCurrency(fareQuote.fare_breakdown.base_fare + fareQuote.fare_breakdown.distance_fare + fareQuote.fare_breakdown.time_fare)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Taxes &amp; fees (8%)</span>
                      <span className="font-mono text-slate-200">{formatCurrency(fareQuote.fare_breakdown.taxes_fees)}</span>
                    </div>
                    {fareQuote.fare_breakdown.discount_amount > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Coupon discount</span>
                        <span className="font-mono">-{formatCurrency(fareQuote.fare_breakdown.discount_amount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-white font-bold pt-1.5 border-t border-slate-800">
                      <span>Estimated Total</span>
                      <span className="font-mono text-sky-300">{formatCurrency(fareQuote.fare_breakdown.total_fare)}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Set both <strong className="text-emerald-300">Pickup</strong> and <strong className="text-rose-300">Drop-off</strong> on the map to preview the server-verified fare breakdown.
                  </p>
                )}

                {bookingError && <div className="text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-lg p-2.5">{bookingError}</div>}
                {bookingSuccess && <div className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-lg p-2.5">{bookingSuccess}</div>}

                <button
                  type="button"
                  disabled={bookingBusy || !pickup || !drop || !selectedVehicleId}
                  onClick={() => void handleConfirmRide()}
                  className="btn-3d w-full py-2.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {bookingBusy ? 'Booking ride...' : user ? 'Confirm Vehicle Booking' : 'Sign In to Book Vehicle'}
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: Multiple Travel Routes */}
          {hubTab === 'routes' && (
            <div className="tg-glass rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">Compare Travel Modes</h2>
              {!pickup || !drop ? (
                <p className="text-xs text-slate-400 py-4">
                  Select both a <strong className="text-emerald-300">Pickup</strong> and <strong className="text-rose-300">Drop-off</strong> point on the map to compare travel options.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {routeOptions.map((r) => (
                    <button
                      key={r.mode}
                      type="button"
                      disabled={!r.supported}
                      onClick={() => setSelectedMode(r.mode)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors ${
                        !r.supported
                          ? 'opacity-60 border-slate-800 bg-[#081222] cursor-not-allowed'
                          : selectedMode === r.mode
                          ? 'border-sky-400 bg-sky-950/60 cursor-pointer'
                          : 'border-slate-800 bg-[#081222] hover:border-slate-600 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">{r.label}</span>
                          {r.recommended && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-semibold">
                              Recommended
                            </span>
                          )}
                        </div>
                        {r.supported ? (
                          <span className="font-mono text-xs font-bold text-white">
                            {r.duration_min} min · {r.distance_km} km
                          </span>
                        ) : (
                          <span className="text-[10px] text-amber-300">Unavailable</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{r.supported ? r.traffic_note : r.reason}</p>
                    </button>
                  ))}

                  <a
                    href={buildGoogleMapsDirUrl(
                      drop.lat,
                      drop.lng,
                      pickup.lat,
                      pickup.lng,
                      selectedMode === 'walking' ? 'walking' : selectedMode === 'cycling' ? 'bicycling' : 'driving'
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-3d-outline w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-sky-500/50 text-xs font-semibold text-sky-200"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Open Turn-by-Turn in Google Maps
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Nearby Food Discovery (Zero fake places!) */}
          {hubTab === 'food' && (
            <div className="tg-glass rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-white mb-1">Nearby Food Zones</h2>
                <p className="text-[11px] text-slate-400">
                  Centered at {referenceCenter.lat.toFixed(4)}, {referenceCenter.lng.toFixed(4)}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {FOOD_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFoodCategory(cat)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                      foodCategory === cat
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-[#060D1A] border-slate-700 text-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={foodOpenOnly}
                    onChange={(e) => setFoodOpenOnly(e.target.checked)}
                    className="accent-sky-500"
                  />
                  Open now
                </label>
                <select
                  value={foodMinRating}
                  onChange={(e) => setFoodMinRating(e.target.value)}
                  className="px-2 py-1 text-xs rounded border border-slate-700 bg-[#060D1A] text-slate-100"
                >
                  <option value="0">Any rating</option>
                  <option value="3.5">3.5+ stars</option>
                  <option value="4">4.0+ stars</option>
                  <option value="4.5">4.5+ stars</option>
                </select>
              </div>

              {filteredFood.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#081222] border border-slate-800 space-y-3 text-xs text-slate-300">
                  <p>{foodNotice || 'Google Places API is not currently configured for live in-app restaurant results.'}</p>
                  <a
                    href={buildGoogleMapsFoodSearchUrl(foodCategory, referenceCenter.lat, referenceCenter.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-3d w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Search {foodCategory} on Google Maps
                  </a>
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {filteredFood.map((place) => (
                    <div key={place.place_id} className="p-3 rounded-lg bg-[#081222] border border-slate-800 text-xs">
                      <div className="font-semibold text-white">{place.name}</div>
                      <div className="text-slate-400">{place.address}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: TravelGo Destinations & Saved Places */}
          {hubTab === 'places' && (
            <div className="space-y-4">
              {selectedDest && (
                <div className="tg-glass rounded-xl overflow-hidden">
                  <div className="aspect-[16/9] bg-slate-900 relative">
                    <SafeImage src={selectedDest.image} alt={selectedDest.name} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(selectedDest.destination_id)}
                      aria-label="Toggle wishlist"
                      className="absolute top-2.5 right-2.5 p-2 rounded-full bg-[#060D1A]/80 border border-slate-700 text-white hover:border-rose-400 cursor-pointer"
                    >
                      <Heart
                        className={`w-4 h-4 ${wishlistIds.includes(selectedDest.destination_id) ? 'fill-rose-500 text-rose-500' : 'text-slate-200'}`}
                      />
                    </button>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between text-[11px] text-sky-300 mb-1">
                      <span>{selectedDest.country}</span>
                      {(selectedDest.review_count || 0) > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-400">
                          <Star className="w-3 h-3 fill-amber-400" /> {selectedDest.average_rating}
                        </span>
                      )}
                    </div>
                    <div className="font-display text-lg font-bold text-white mb-2">{selectedDest.name}</div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedDest.latitude != null && selectedDest.longitude != null) {
                            setDrop({ lat: selectedDest.latitude, lng: selectedDest.longitude, address: `${selectedDest.name}, ${selectedDest.country}` });
                            setHubTab('vehicles');
                          }
                        }}
                        className="btn-3d flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Set as Drop-off
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectDestination(selectedDest.destination_id)}
                        className="btn-3d-outline px-3 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-sky-300 cursor-pointer"
                      >
                        Packages
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Saved Places */}
              <div className="tg-glass rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Bookmark className="w-3.5 h-3.5 text-sky-400" />
                  <span>Saved Places</span>
                </div>
                {user && (pickup || drop) && (
                  <div className="flex flex-wrap gap-1.5">
                    <input
                      type="text"
                      value={saveLabel}
                      onChange={(e) => setSaveLabel(e.target.value)}
                      placeholder="Label (e.g. Hotel)"
                      className="flex-1 min-w-[100px] px-2.5 py-1.5 text-xs rounded border border-slate-700 bg-[#060D1A] text-slate-100"
                    />
                    <select
                      value={saveCategory}
                      onChange={(e) => setSaveCategory(e.target.value as SavedPlace['category'])}
                      className="px-2 py-1.5 text-xs rounded border border-slate-700 bg-[#060D1A] text-slate-100"
                    >
                      <option value="favorite">Favorite</option>
                      <option value="home">Home</option>
                      <option value="work">Work</option>
                      <option value="hotel">Hotel</option>
                      <option value="airport">Airport</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleSavePlace(pickup ? 'pickup' : 'drop')}
                      className="btn-3d px-3 py-1.5 rounded text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                )}
                {!user ? (
                  <p className="text-[11px] text-slate-400">Sign in to save favorite pickup and drop-off locations.</p>
                ) : savedPlaces.length === 0 ? (
                  <p className="text-[11px] text-slate-400">No saved places yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {savedPlaces.map((sp) => (
                      <div key={sp.place_id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#081222] text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setPickup({ lat: sp.lat, lng: sp.lng, address: sp.label });
                            mapRef.current?.flyTo([sp.lat, sp.lng], 12);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="font-semibold text-white truncate">{sp.label}</div>
                          <div className="text-[10px] text-slate-400 truncate capitalize">{sp.category} · {sp.address}</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePlace(sp.place_id)}
                          aria-label={`Remove ${sp.label}`}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Jump to Destination */}
              <div className="tg-glass rounded-xl p-4 max-h-48 overflow-y-auto space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 mb-1.5">TravelGo Destinations</div>
                {destinations.map((d) => (
                  <button
                    key={d.destination_id}
                    type="button"
                    onClick={() => focusDestination(d)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs cursor-pointer ${
                      d.destination_id === selectedDestId ? 'bg-sky-600/20 text-white' : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
                      {d.name}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">{d.country}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
