import type { RouteOption, VehicleCategory } from '../types.ts';

export const VEHICLE_CATEGORY_META: Record<
  VehicleCategory,
  { label: string; color: string; short: string; emoji: string }
> = {
  car: { label: 'Sedan Car', color: '#38BDF8', short: 'CAR', emoji: 'C' },
  cab: { label: 'Executive Cab', color: '#0EA5E9', short: 'CAB', emoji: 'X' },
  taxi: { label: 'City Taxi', color: '#FBBF24', short: 'TAX', emoji: 'T' },
  suv: { label: 'SUV / Van', color: '#818CF8', short: 'SUV', emoji: 'S' },
  auto: { label: 'Auto-Rickshaw', color: '#34D399', short: 'AUT', emoji: 'A' },
  bike: { label: 'Motorbike', color: '#FB923C', short: 'BIK', emoji: 'B' },
};

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function isValidCoord(lat: unknown, lng: unknown): boolean {
  const la = Number(lat);
  const lo = Number(lng);
  return Number.isFinite(la) && Number.isFinite(lo) && la >= -90 && la <= 90 && lo >= -180 && lo <= 180;
}

export function buildEstimatedRoutes(
  pickupLat: number,
  pickupLng: number,
  dropLat: number,
  dropLng: number
): RouteOption[] {
  const straightKm = haversineKm(pickupLat, pickupLng, dropLat, dropLng);
  // Apply realistic road curvature multiplier for estimated distances when Routes API is unavailable
  const roadKm = Math.max(0.4, Math.round(straightKm * 1.28 * 100) / 100);
  const walkKm = Math.max(0.3, Math.round(straightKm * 1.18 * 100) / 100);

  return [
    {
      mode: 'driving',
      label: 'Car / Cab',
      supported: true,
      distance_km: roadKm,
      duration_min: Math.max(3, Math.round((roadKm / 32) * 60)),
      estimated_fare: Math.round((4.5 + roadKm * 1.45) * 100) / 100,
      recommended: true,
      traffic_note: 'Estimated distance (live traffic unavailable without Google Routes API)',
    },
    {
      mode: 'two_wheeler',
      label: 'Bike / Scooter',
      supported: true,
      distance_km: roadKm,
      duration_min: Math.max(3, Math.round((roadKm / 38) * 60)),
      estimated_fare: Math.round((1.8 + roadKm * 0.65) * 100) / 100,
      traffic_note: 'Estimated route (live traffic unavailable without Google Routes API)',
    },
    {
      mode: 'cycling',
      label: 'Cycling',
      supported: true,
      distance_km: walkKm,
      duration_min: Math.max(4, Math.round((walkKm / 15) * 60)),
      estimated_fare: 0,
      traffic_note: 'Estimated bike path distance',
    },
    {
      mode: 'walking',
      label: 'Walking',
      supported: true,
      distance_km: walkKm,
      duration_min: Math.max(5, Math.round((walkKm / 4.8) * 60)),
      estimated_fare: 0,
      traffic_note: 'Estimated walking path distance',
    },
    {
      mode: 'transit',
      label: 'Public Transit',
      supported: false,
      traffic_note: 'Unavailable',
      reason: 'Public transit schedules require Google Routes API to be enabled with a billing-active API key.',
    },
  ];
}

export function buildGoogleMapsDirUrl(
  destLat: number,
  destLng: number,
  originLat?: number | null,
  originLng?: number | null,
  travelMode: 'driving' | 'walking' | 'bicycling' | 'transit' = 'driving'
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: `${destLat},${destLng}`,
    travelmode: travelMode,
  });
  if (originLat != null && originLng != null && isValidCoord(originLat, originLng)) {
    params.set('origin', `${originLat},${originLng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildGoogleMapsFoodSearchUrl(category: string, lat: number, lng: number): string {
  const q = encodeURIComponent(`${category} near ${lat.toFixed(4)},${lng.toFixed(4)}`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}
