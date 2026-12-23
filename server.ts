import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = fs.existsSync(path.join(__dirname, 'instance')) ? __dirname : path.resolve(__dirname, '..');
const INSTANCE_DIR = path.join(ROOT_DIR, 'instance');
const DEMO_DATA_PATH = path.join(INSTANCE_DIR, 'demo_data.json');

const PORT = Number(process.env.PORT || 3000);
const APP_MODE = process.env.APP_MODE?.toLowerCase() === 'aws' ? 'aws' : 'local';
const AWS_REGION = process.env.AWS_REGION || 'us-east-1';
const SNS_TOPIC_ARN = process.env.SNS_TOPIC_ARN || '';
const ADMIN_SETUP_CODE = (process.env.ADMIN_SETUP_CODE || '').trim();

const ALLOWED_STATUSES = new Set(['Confirmed', 'Pending', 'Completed', 'Cancelled']);
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const COUPON_CODE_RE = /^[A-Z0-9_-]{3,24}$/;
const SAFE_AVATAR_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

interface UserRecord {
  user_id: string;
  name: string;
  email: string;
  password_hash: string;
  phone: string;
  bio?: string;
  home_city?: string;
  avatar_url?: string;
  role: 'user' | 'driver' | 'admin';
  created_at: string;
}

interface DestinationRecord {
  destination_id: string;
  name: string;
  country: string;
  region: string;
  destination_type?: string;
  latitude?: number;
  longitude?: number;
  description: string;
  image: string;
  flask_image?: string;
  highlights: string[];
  best_season: string;
  estimated_budget: number;
  created_at: string;
}

interface PackageRecord {
  package_id: string;
  destination_id: string;
  title: string;
  description: string;
  price: number;
  duration: number;
  duration_label: string;
  availability: number;
  inclusions: string[];
  start_date: string;
  created_at: string;
}

interface TravellerDetail {
  name: string;
  age?: number;
  email?: string;
}

interface BookingRecord {
  booking_id: string;
  user_id: string;
  booking_type?: 'package' | 'flight' | 'train' | 'bus' | 'hotel';
  package_id: string;
  destination_id: string;
  package_title: string;
  destination_name?: string;
  destination_country?: string;
  destination_image?: string;
  listing_id?: string;
  provider?: string;
  service_code?: string;
  origin?: string;
  destination?: string;
  route_label?: string;
  departure_time?: string;
  arrival_time?: string;
  duration_label?: string;
  travel_class?: string;
  selected_seats?: string[];
  hotel_id?: string;
  hotel_name?: string;
  hotel_city?: string;
  hotel_image?: string;
  room_type?: string;
  check_in?: string;
  check_out?: string;
  nights?: number;
  rooms?: number;
  traveller_name: string;
  traveller_email: string;
  traveller_phone: string;
  travellers?: TravellerDetail[];
  travel_date: string;
  number_of_travellers: number;
  unit_price: number;
  subtotal?: number;
  discount_amount?: number;
  coupon_code?: string;
  total_price: number;
  special_requests: string;
  booking_status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled';
  created_at: string;
}

interface TransportRecord {
  listing_id: string;
  mode: 'flight' | 'train' | 'bus';
  provider: string;
  service_code: string;
  origin: string;
  destination: string;
  departure_time: string;
  arrival_time: string;
  duration_minutes: number;
  duration_label: string;
  travel_class: string;
  price: number;
  rating: number;
  amenities: string[];
  seat_layout: {
    rows: number;
    columns: string[];
    aisle_after: number;
  };
  booked_seats: string[];
}

interface HotelRecord {
  hotel_id: string;
  name: string;
  city: string;
  country: string;
  stars: number;
  rating: number;
  price_per_night: number;
  available_rooms: number;
  total_rooms: number;
  image: string;
  flask_image?: string;
  description: string;
  amenities: string[];
  room_types: { name: string; price: number; capacity: number }[];
}

interface CouponRecord {
  coupon_id: string;
  code: string;
  title: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_spend: number;
  max_discount: number;
  expiry_date: string;
  active: boolean;
  usage_count: number;
  created_at: string;
}

interface ReviewRecord {
  review_id: string;
  destination_id: string;
  user_id: string;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface WishlistRecord {
  user_id: string;
  destination_id: string;
  created_at: string;
}

interface ItineraryItemRecord {
  item_id: string;
  day: number;
  time: string;
  activity: string;
  notes: string;
}

interface ItineraryRecord {
  itinerary_id: string;
  user_id: string;
  destination_id: string;
  title: string;
  start_date: string;
  days: number;
  items: ItineraryItemRecord[];
  created_at: string;
  updated_at: string;
}

interface NotificationRecord {
  notification_id: string;
  event_type: string;
  subject: string;
  message: string;
  booking_id: string;
  user_id?: string;
  channel: 'local-simulation' | 'aws-sns';
  status: 'simulated' | 'sent' | 'failed';
  created_at: string;
}

type VehicleCategory = 'car' | 'bike' | 'auto' | 'taxi' | 'cab' | 'suv';
type RideStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Driver Assigned'
  | 'Driver Arriving'
  | 'Trip Started'
  | 'Completed'
  | 'Cancelled';
type PaymentStatus = 'Unpaid' | 'Pending Verification' | 'Authorized' | 'Refunded';

interface VehicleRecord {
  vehicle_id: string;
  driver_id?: string;
  category: VehicleCategory;
  name: string;
  registration_number: string;
  capacity: number;
  base_fare: number;
  per_km_rate: number;
  per_min_rate: number;
  available: boolean;
  is_demo: boolean;
  created_at: string;
}

interface VehicleLocationRecord {
  vehicle_id: string;
  driver_id: string;
  lat: number;
  lng: number;
  heading?: number;
  accuracy_m?: number;
  speed_kmh?: number;
  source: 'driver_gps' | 'demo_seed';
  updated_at: string;
}

interface DriverRecord {
  driver_id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string;
  license_number: string;
  vehicle_id: string;
  available: boolean;
  verified: boolean;
  rating: number;
  total_trips: number;
  created_at: string;
}

interface FareBreakdown {
  base_fare: number;
  distance_fare: number;
  time_fare: number;
  taxes_fees: number;
  discount_amount: number;
  total_fare: number;
  coupon_code?: string;
}

interface RideBookingRecord {
  ride_id: string;
  user_id: string;
  user_name: string;
  driver_id?: string;
  vehicle_id: string;
  vehicle_name: string;
  vehicle_category: VehicleCategory;
  vehicle_registration?: string;
  pickup_lat: number;
  pickup_lng: number;
  pickup_address: string;
  drop_lat: number;
  drop_lng: number;
  drop_address: string;
  distance_km: number;
  estimated_duration_min: number;
  travel_mode: 'driving' | 'two_wheeler' | 'cycling' | 'walking' | 'transit';
  fare_breakdown: FareBreakdown;
  total_fare: number;
  status: RideStatus;
  payment_status: PaymentStatus;
  payment_id?: string;
  is_demo_vehicle?: boolean;
  created_at: string;
  updated_at: string;
}

interface PaymentRecord {
  payment_id: string;
  ride_id: string;
  user_id: string;
  amount: number;
  currency: string;
  method: string;
  status: PaymentStatus;
  gateway: 'unconfigured_demo' | 'external_provider';
  created_at: string;
  updated_at: string;
}

interface SavedPlaceRecord {
  place_id: string;
  user_id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  category: 'home' | 'work' | 'hotel' | 'airport' | 'favorite';
  created_at: string;
}

interface DemoStore {
  users: UserRecord[];
  destinations: DestinationRecord[];
  packages: PackageRecord[];
  coupons: CouponRecord[];
  bookings: BookingRecord[];
  notifications: NotificationRecord[];
  reviews: ReviewRecord[];
  wishlists: WishlistRecord[];
  itineraries: ItineraryRecord[];
  drivers: DriverRecord[];
  vehicles: VehicleRecord[];
  vehicle_locations: VehicleLocationRecord[];
  ride_bookings: RideBookingRecord[];
  payments: PaymentRecord[];
  saved_places: SavedPlaceRecord[];
  transport: TransportRecord[];
  hotels: HotelRecord[];
}

interface SessionEntry {
  user_id: string;
  expires_at: number;
}

const sessions = new Map<string, SessionEntry>();
const rideListeners = new Map<string, Set<Response>>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const ALLOWED_VEHICLE_CATEGORIES = new Set<VehicleCategory>(['car', 'bike', 'auto', 'taxi', 'cab', 'suv']);
const ALLOWED_RIDE_STATUSES = new Set<RideStatus>([
  'Pending',
  'Confirmed',
  'Driver Assigned',
  'Driver Arriving',
  'Trip Started',
  'Completed',
  'Cancelled',
]);
const ALLOWED_PAYMENT_STATUSES = new Set<PaymentStatus>(['Unpaid', 'Pending Verification', 'Authorized', 'Refunded']);
const PAYMENT_GATEWAY_ENABLED = process.env.PAYMENT_GATEWAY_ENABLED?.toLowerCase() === 'true';

function broadcastRideEvent(rideId: string, payload: Record<string, unknown>) {
  const listeners = rideListeners.get(rideId);
  if (!listeners || listeners.size === 0) return;
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of listeners) {
    try {
      res.write(line);
    } catch {
      listeners.delete(res);
    }
  }
}

function parseCoord(latRaw: unknown, lngRaw: unknown): { lat: number; lng: number } | null {
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat: Math.round(lat * 1_000_000) / 1_000_000, lng: Math.round(lng * 1_000_000) / 1_000_000 };
}

function serverHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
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

function computeRideFare(
  vehicle: VehicleRecord,
  distanceKm: number,
  durationMin: number,
  store: DemoStore,
  couponCode = ''
): { breakdown: FareBreakdown; coupon?: CouponRecord; error?: string } {
  const base = Math.round(vehicle.base_fare * 100) / 100;
  const distFare = Math.round(vehicle.per_km_rate * distanceKm * 100) / 100;
  const timeFare = Math.round(vehicle.per_min_rate * durationMin * 100) / 100;
  const subtotal = Math.round((base + distFare + timeFare) * 100) / 100;
  const taxes = Math.round(subtotal * 0.08 * 100) / 100;
  const preDiscount = Math.round((subtotal + taxes) * 100) / 100;
  let discount = 0;
  let appliedCoupon: CouponRecord | undefined;
  if (couponCode.trim()) {
    const evalRes = evaluateCoupon(store, couponCode, preDiscount);
    if (evalRes.error) return { breakdown: { base_fare: base, distance_fare: distFare, time_fare: timeFare, taxes_fees: taxes, discount_amount: 0, total_fare: preDiscount }, error: evalRes.error };
    discount = evalRes.discount;
    appliedCoupon = evalRes.coupon;
  }
  const total = Math.max(1, Math.round((preDiscount - discount) * 100) / 100);
  return {
    breakdown: {
      base_fare: base,
      distance_fare: distFare,
      time_fare: timeFare,
      taxes_fees: taxes,
      discount_amount: discount,
      total_fare: total,
      coupon_code: appliedCoupon?.code || '',
    },
    coupon: appliedCoupon,
  };
}

function utcNowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeImageUrl(value: unknown, fallback = '/src/assets/images/dest_santorini_caldera_1797930625965.jpg'): string {
  const raw = String(value ?? '').trim();
  if (!raw) return fallback;
  if ((raw.startsWith('/src/assets/') || raw.startsWith('/static/')) && !raw.includes('..')) {
    return raw;
  }
  if (raw.startsWith('https://') || raw.startsWith('http://')) {
    return raw;
  }
  return fallback;
}

function sanitizeAvatarUrl(value: unknown): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (raw.length > 750_000) return null; // ~550KB image cap
  if (SAFE_AVATAR_RE.test(raw)) return raw;
  return null;
}

function safeUser(user: UserRecord) {
  return {
    user_id: user.user_id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    bio: user.bio || '',
    home_city: user.home_city || '',
    avatar_url: user.avatar_url || '',
    role: user.role,
    created_at: user.created_at,
  };
}

function readStore(): DemoStore {
  if (!fs.existsSync(INSTANCE_DIR)) {
    fs.mkdirSync(INSTANCE_DIR, { recursive: true });
  }
  if (!fs.existsSync(DEMO_DATA_PATH)) {
    const empty: DemoStore = {
      users: [],
      destinations: [],
      packages: [],
      coupons: [],
      bookings: [],
      notifications: [],
      reviews: [],
      wishlists: [],
      itineraries: [],
      drivers: [],
      vehicles: [],
      vehicle_locations: [],
      ride_bookings: [],
      payments: [],
      saved_places: [],
      transport: [],
      hotels: [],
    };
    writeStore(empty);
    return empty;
  }
  const raw = fs.readFileSync(DEMO_DATA_PATH, 'utf-8');
  const parsed = JSON.parse(raw) as Partial<DemoStore>;
  return {
    users: Array.isArray(parsed.users) ? parsed.users : [],
    destinations: Array.isArray(parsed.destinations) ? parsed.destinations : [],
    packages: Array.isArray(parsed.packages) ? parsed.packages : [],
    coupons: Array.isArray(parsed.coupons) ? parsed.coupons : [],
    bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
    wishlists: Array.isArray(parsed.wishlists) ? parsed.wishlists : [],
    itineraries: Array.isArray(parsed.itineraries) ? parsed.itineraries : [],
    drivers: Array.isArray(parsed.drivers) ? parsed.drivers : [],
    vehicles: Array.isArray(parsed.vehicles) ? parsed.vehicles : [],
    vehicle_locations: Array.isArray(parsed.vehicle_locations) ? parsed.vehicle_locations : [],
    ride_bookings: Array.isArray(parsed.ride_bookings) ? parsed.ride_bookings : [],
    payments: Array.isArray(parsed.payments) ? parsed.payments : [],
    saved_places: Array.isArray(parsed.saved_places) ? parsed.saved_places : [],
    transport: Array.isArray(parsed.transport) ? parsed.transport : [],
    hotels: Array.isArray(parsed.hotels) ? parsed.hotels : [],
  };
}

function writeStore(store: DemoStore): void {
  if (!fs.existsSync(INSTANCE_DIR)) {
    fs.mkdirSync(INSTANCE_DIR, { recursive: true });
  }
  const tmpPath = path.join(INSTANCE_DIR, `demo_data_${crypto.randomBytes(6).toString('hex')}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DEMO_DATA_PATH);
}

function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, { user_id: userId, expires_at: Date.now() + SESSION_TTL_MS });
  return token;
}

function getAuthenticatedUser(req: Request): UserRecord | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const entry = sessions.get(token);
  if (!entry) return null;
  if (entry.expires_at < Date.now()) {
    sessions.delete(token);
    return null;
  }
  const store = readStore();
  return store.users.find((u) => u.user_id === entry.user_id) || null;
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  (req as Request & { user?: UserRecord }).user = user;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  (req as Request & { user?: UserRecord }).user = user;
  next();
}

function requireDriver(req: Request, res: Response, next: NextFunction) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.role !== 'driver' && user.role !== 'admin') {
    res.status(403).json({ error: 'Driver account access required.' });
    return;
  }
  (req as Request & { user?: UserRecord }).user = user;
  next();
}

function enrichRide(ride: RideBookingRecord, store: DemoStore) {
  const driver = ride.driver_id ? store.drivers.find((d) => d.driver_id === ride.driver_id) : undefined;
  const loc = store.vehicle_locations.find((l) => l.vehicle_id === ride.vehicle_id) || null;
  return {
    ...ride,
    driver_name: driver?.name || '',
    driver_phone: driver?.phone || '',
    driver_location: loc,
  };
}

function recordNotification(
  store: DemoStore,
  eventType: string,
  subject: string,
  message: string,
  bookingId: string,
  userId?: string
): NotificationRecord {
  const item: NotificationRecord = {
    notification_id: `ntf-${crypto.randomBytes(5).toString('hex')}`,
    event_type: eventType,
    subject,
    message,
    booking_id: bookingId,
    user_id: userId || '',
    channel: APP_MODE === 'aws' && SNS_TOPIC_ARN ? 'aws-sns' : 'local-simulation',
    status: 'simulated',
    created_at: utcNowIso(),
  };
  store.notifications.unshift(item);
  store.notifications = store.notifications.slice(0, 100);
  return item;
}

function enrichDestination(d: DestinationRecord, store: DemoStore) {
  const destReviews = store.reviews.filter((r) => r.destination_id === d.destination_id);
  const reviewCount = destReviews.length;
  const avgRating =
    reviewCount > 0 ? Math.round((destReviews.reduce((s, r) => s + r.rating, 0) / reviewCount) * 10) / 10 : 0;
  const bookingCount = store.bookings.filter(
    (b) => b.destination_id === d.destination_id && b.booking_status !== 'Cancelled'
  ).length;
  return {
    ...d,
    destination_type: d.destination_type || 'Explore',
    average_rating: avgRating,
    review_count: reviewCount,
    booking_count: bookingCount,
  };
}

function enrichPackage(pkg: PackageRecord, destMap: Map<string, DestinationRecord>, bookingCounts?: Map<string, number>) {
  const dest = destMap.get(pkg.destination_id);
  return {
    ...pkg,
    destination_name: dest?.name ?? '',
    destination_country: dest?.country ?? '',
    destination_type: dest?.destination_type ?? 'Explore',
    destination_image: dest?.image ?? '/src/assets/images/dest_santorini_caldera_1797930625965.jpg',
    booking_count: bookingCounts?.get(pkg.package_id) ?? 0,
  };
}

function computeSeatCodes(item: TransportRecord): string[] {
  const rows = item.seat_layout?.rows || 8;
  const cols = item.seat_layout?.columns || ['A', 'B', 'C', 'D'];
  const out: string[] = [];
  for (let r = 1; r <= rows; r++) {
    for (const c of cols) out.push(`${r}${c}`);
  }
  return out;
}

function enrichTransport(item: TransportRecord) {
  const valid = computeSeatCodes(item);
  const booked = Array.from(new Set((item.booked_seats || []).filter((s) => valid.includes(s)))).sort();
  return {
    ...item,
    booked_seats: booked,
    total_seats: valid.length,
    available_seats: Math.max(0, valid.length - booked.length),
  };
}

function releaseBookingInventory(store: DemoStore, booking: BookingRecord) {
  const btype = booking.booking_type || 'package';
  if (btype === 'flight' || btype === 'train' || btype === 'bus') {
    const listing = store.transport.find((t) => t.listing_id === booking.listing_id);
    if (listing && Array.isArray(booking.selected_seats)) {
      const releaseSet = new Set(booking.selected_seats);
      listing.booked_seats = listing.booked_seats.filter((s) => !releaseSet.has(s));
    }
    return;
  }
  if (btype === 'hotel') {
    const hotel = store.hotels.find((h) => h.hotel_id === booking.hotel_id);
    if (hotel) {
      const qty = booking.rooms || 1;
      hotel.available_rooms = Math.min(hotel.total_rooms, hotel.available_rooms + qty);
    }
    return;
  }
  const pkg = store.packages.find((p) => p.package_id === booking.package_id);
  if (pkg) pkg.availability += booking.number_of_travellers;
}

function enrichBooking(b: BookingRecord, pkgMap: Map<string, PackageRecord>, destMap: Map<string, DestinationRecord>) {
  const btype = b.booking_type || 'package';
  if (btype === 'flight' || btype === 'train' || btype === 'bus') {
    return {
      ...b,
      booking_type: btype,
      package_title: b.package_title || `${b.provider || btype.toUpperCase()} — ${b.route_label || ''}`,
      destination_name: b.route_label || b.destination || '',
      destination_country: b.travel_class || '',
      destination_image:
        btype === 'train'
          ? '/src/assets/images/dest_swiss_alps_1797930625392.jpg'
          : btype === 'bus'
          ? '/src/assets/images/dest_kerala_backwaters_1797930626805.jpg'
          : '/src/assets/images/dest_santorini_caldera_1797930625965.jpg',
      subtotal: b.subtotal ?? b.total_price,
      discount_amount: b.discount_amount ?? 0,
      coupon_code: b.coupon_code ?? '',
    };
  }
  if (btype === 'hotel') {
    return {
      ...b,
      booking_type: 'hotel' as const,
      package_title: b.package_title || `${b.hotel_name || 'Hotel'} — ${b.room_type || 'Room'}`,
      destination_name: b.hotel_city || b.destination_name || '',
      destination_country: b.room_type || '',
      destination_image: b.hotel_image || b.destination_image || '/src/assets/images/dest_santorini_caldera_1797930625965.jpg',
      subtotal: b.subtotal ?? b.total_price,
      discount_amount: b.discount_amount ?? 0,
      coupon_code: b.coupon_code ?? '',
    };
  }
  const pkg = pkgMap.get(b.package_id);
  const dest = destMap.get(b.destination_id);
  return {
    ...b,
    booking_type: 'package' as const,
    package_title: pkg?.title ?? b.package_title,
    destination_name: dest?.name ?? 'Destination',
    destination_country: dest?.country ?? '',
    destination_image: dest?.image ?? '/src/assets/images/dest_santorini_caldera_1797930625965.jpg',
    subtotal: b.subtotal ?? b.total_price,
    discount_amount: b.discount_amount ?? 0,
    coupon_code: b.coupon_code ?? '',
  };
}

function evaluateCoupon(store: DemoStore, rawCode: string, subtotal: number): { coupon?: CouponRecord; discount: number; error?: string } {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { discount: 0 };
  const coupon = store.coupons.find((c) => c.code.toUpperCase() === code);
  if (!coupon) return { discount: 0, error: `Coupon "${code}" was not found.` };
  if (!coupon.active) return { discount: 0, error: `Coupon "${code}" is no longer active.` };
  if (coupon.expiry_date && coupon.expiry_date < todayDateStr()) {
    return { discount: 0, error: `Coupon "${code}" expired on ${coupon.expiry_date}.` };
  }
  if (subtotal < coupon.min_spend) {
    return {
      discount: 0,
      error: `Coupon "${code}" requires a minimum booking subtotal of $${coupon.min_spend.toLocaleString('en-US')}.`,
    };
  }
  const rawDiscount =
    coupon.discount_type === 'percent' ? subtotal * (coupon.discount_value / 100) : coupon.discount_value;
  const capped = coupon.max_discount > 0 ? Math.min(rawDiscount, coupon.max_discount) : rawDiscount;
  const discount = Math.round(Math.min(capped, subtotal) * 100) / 100;
  return { coupon, discount };
}

function isValidDate(value: unknown): string | null {
  const s = String(value ?? '').trim();
  if (!DATE_RE.test(s)) return null;
  const dt = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) ? null : s;
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function buildRuleBasedReply(userMessage: string, store: DemoStore): string {
  const q = userMessage.toLowerCase();

  if (q.includes('coupon') || q.includes('discount') || q.includes('offer') || q.includes('promo') || q.includes('code')) {
    const active = store.coupons.filter((c) => c.active && (!c.expiry_date || c.expiry_date >= todayDateStr()));
    if (active.length === 0) {
      return 'There are currently no active coupon codes in the catalog. Check back on the **Offers** page for seasonal promotions.';
    }
    const list = active
      .map(
        (c) =>
          `- **${c.code}** — ${c.title} (min $${c.min_spend.toLocaleString('en-US')}, expires ${c.expiry_date})`
      )
      .join('\n');
    return `Here are the active TravelGo discount codes you can apply at checkout:\n${list}\n\nVisit the **Offers** tab to copy a code in one click.`;
  }

  if (q.includes('cheap') || q.includes('budget') || q.includes('under') || q.includes('affordable') || q.includes('lowest')) {
    const budgetMatch = q.match(/\$?(\d{3,5})/);
    const maxBudget = budgetMatch ? Number(budgetMatch[1]) : 1500;
    const matches = store.packages
      .filter((p) => p.price <= maxBudget)
      .sort((a, b) => a.price - b.price)
      .slice(0, 4);
    if (matches.length > 0) {
      const list = matches
        .map((p) => `- **${p.title}** — $${p.price}/guest (${p.duration_label}, ${p.availability} seats left)`)
        .join('\n');
      return `TravelGo packages under **$${maxBudget.toLocaleString('en-US')}** (based on our current catalog):\n${list}`;
    }
    const cheapest = [...store.packages].sort((a, b) => a.price - b.price)[0];
    if (cheapest) {
      return `Our most affordable current package is **${cheapest.title}** at **$${cheapest.price}/guest** (${cheapest.duration_label}).`;
    }
  }

  if (q.includes('book') || q.includes('how') || q.includes('cancel') || q.includes('refund') || q.includes('faq') || q.includes('download') || q.includes('receipt')) {
    return [
      'Here is how TravelGo bookings work:',
      '- **How to book:** Open **Packages**, pick a trip, fill in traveller details (including extra guests), optionally apply a coupon code, and click **Confirm Booking**.',
      '- **Download voucher:** After confirming—or anytime in **My Bookings**—click **Download** to save your booking confirmation receipt.',
      '- **Cancellation:** In **My Bookings**, click **Cancel** on any active reservation to update its status to Cancelled and return seats to availability.',
      '- **Notifications:** Confirmations, cancellations, and admin announcements appear under the bell icon (local demo simulation or Amazon SNS when configured).',
    ].join('\n');
  }

  if (q.includes('map') || q.includes('itinerary') || q.includes('wishlist') || q.includes('review') || q.includes('navigate') || q.includes('where')) {
    return [
      'You can explore TravelGo using the top navigation:',
      '- **Destinations & Packages:** Filter by type, budget, duration, popularity, and price.',
      '- **Map:** View all destinations on an interactive world map with external Google Maps directions links.',
      '- **Offers:** Browse and copy active discount coupons.',
      '- **Itinerary:** Build custom day-by-day trip schedules saved to your account.',
      '- **Profile & My Bookings:** Edit your profile, upload an avatar, manage your wishlist, and download vouchers.',
    ].join('\n');
  }

  // Match specific destination mentioned
  const matchedDest = store.destinations.find(
    (d) =>
      q.includes(d.name.toLowerCase().split(' ')[0]) ||
      q.includes(d.country.toLowerCase()) ||
      q.includes((d.destination_type || '').toLowerCase().split(' ')[0])
  );
  if (matchedDest) {
    const pkgs = store.packages.filter((p) => p.destination_id === matchedDest.destination_id);
    const pkgLines = pkgs.map((p) => `- **${p.title}** — $${p.price}/guest (${p.duration_label}, ${p.availability} seats left)`).join('\n');
    return [
      `**${matchedDest.name} (${matchedDest.country})** — *${matchedDest.destination_type || 'Destination'}*`,
      `Estimated budget: **$${matchedDest.estimated_budget}**, best season: **${matchedDest.best_season}**.`,
      `Highlights: ${matchedDest.highlights.join(', ')}.`,
      pkgs.length ? `Available packages:\n${pkgLines}` : 'No packages are currently listed for this destination.',
    ].join('\n');
  }

  // Default helpful summary
  const topDests = store.destinations
    .slice(0, 4)
    .map((d) => `- **${d.name}**, ${d.country} — from $${d.estimated_budget} (${d.best_season})`)
    .join('\n');
  return [
    'I am running in **rule-based catalog mode** right now (no live external flight/weather data is fabricated). Here are some popular TravelGo destinations:',
    topDests,
    '',
    'Try asking about **active coupons**, **packages under $1,200**, **how to book or cancel**, **Santorini / Kyoto / Bali**, or **where to find the map and itinerary planner**.',
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Status & AWS Readiness
  app.get('/api/status', (_req, res) => {
    const store = readStore();
    res.json({
      app: 'TravelGo',
      mode: 'local',
      configured_app_mode: APP_MODE,
      aws_region: AWS_REGION,
      sns_configured: Boolean(SNS_TOPIC_ARN),
      google_maps_configured: Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY),
      payment_gateway_enabled: PAYMENT_GATEWAY_ENABLED,
      admin_claimed: store.users.some((u) => u.role === 'admin'),
      admin_code_configured: Boolean(ADMIN_SETUP_CODE),
      tables: {
        users: process.env.USERS_TABLE || 'TravelGo-Users',
        destinations: process.env.DESTINATIONS_TABLE || 'TravelGo-Destinations',
        packages: process.env.PACKAGES_TABLE || 'TravelGo-TravelPackages',
        bookings: process.env.BOOKINGS_TABLE || 'TravelGo-Bookings',
        drivers: process.env.DRIVERS_TABLE || 'TravelGo-Drivers',
        vehicles: process.env.VEHICLES_TABLE || 'TravelGo-Vehicles',
        vehicle_locations: process.env.VEHICLE_LOCATIONS_TABLE || 'TravelGo-VehicleLocations',
        ride_bookings: process.env.RIDE_BOOKINGS_TABLE || 'TravelGo-RideBookings',
        payments: process.env.PAYMENTS_TABLE || 'TravelGo-Payments',
        saved_places: process.env.SAVED_PLACES_TABLE || 'TravelGo-SavedPlaces',
      },
    });
  });

  // Authentication
  app.post('/api/register', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const phone = String(req.body?.phone ?? '').trim();

    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const store = readStore();
    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user: UserRecord = {
      user_id: `usr-${crypto.randomBytes(6).toString('hex')}`,
      name,
      email,
      password_hash: hashPassword(password),
      phone,
      bio: '',
      home_city: '',
      avatar_url: '',
      role: 'user',
      created_at: utcNowIso(),
    };
    store.users.push(user);
    writeStore(store);

    const token = createSession(user.user_id);
    res.status(201).json({ user: safeUser(user), token });
  });

  app.post('/api/login', (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const store = readStore();
    const user = store.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = createSession(user.user_id);
    res.json({ user: safeUser(user), token });
  });

  app.post('/api/logout', (req, res) => {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      sessions.delete(auth.slice(7).trim());
    }
    res.json({ message: 'Signed out successfully.' });
  });

  app.post('/api/admin/claim', (req, res) => {
    const store = readStore();
    const name = String(req.body?.name ?? '').trim() || 'TravelGo Administrator';
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const setupCode = String(req.body?.setup_code ?? '').trim();

    if (ADMIN_SETUP_CODE) {
      if (!timingSafeMatch(setupCode, ADMIN_SETUP_CODE)) {
        res.status(403).json({ error: 'Invalid admin setup passcode.' });
        return;
      }
    } else if (store.users.some((u) => u.role === 'admin')) {
      res.status(403).json({ error: 'Administrator account has already been configured.' });
      return;
    }

    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please enter a valid admin email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
      return;
    }

    let user = store.users.find((u) => u.email.toLowerCase() === email);
    if (user) {
      user.role = 'admin';
      user.name = name;
      user.password_hash = hashPassword(password);
    } else {
      user = {
        user_id: `adm-${crypto.randomBytes(6).toString('hex')}`,
        name,
        email,
        password_hash: hashPassword(password),
        phone: String(req.body?.phone ?? '').trim(),
        bio: '',
        home_city: '',
        avatar_url: '',
        role: 'admin',
        created_at: utcNowIso(),
      };
      store.users.push(user);
    }
    writeStore(store);

    const token = createSession(user.user_id);
    res.status(201).json({ user: safeUser(user), token });
  });

  app.get('/api/profile', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const bookingCount = store.bookings.filter((b) => b.user_id === user.user_id).length;
    const wishlistCount = store.wishlists.filter((w) => w.user_id === user.user_id).length;
    const itineraryCount = store.itineraries.filter((it) => it.user_id === user.user_id).length;
    res.json({
      user: safeUser(user),
      booking_count: bookingCount,
      wishlist_count: wishlistCount,
      itinerary_count: itineraryCount,
    });
  });

  app.put('/api/profile', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const name = String(req.body?.name ?? user.name).trim();
    const phone = String(req.body?.phone ?? user.phone).trim().slice(0, 40);
    const bio = String(req.body?.bio ?? user.bio ?? '').trim().slice(0, 300);
    const homeCity = String(req.body?.home_city ?? user.home_city ?? '').trim().slice(0, 80);

    if (name.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }

    const store = readStore();
    const target = store.users.find((u) => u.user_id === user.user_id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (req.body?.avatar_url !== undefined) {
      const sanitizedAvatar = sanitizeAvatarUrl(req.body.avatar_url);
      if (sanitizedAvatar === null) {
        res.status(400).json({ error: 'Avatar must be a PNG, JPEG, or WebP image under 550 KB.' });
        return;
      }
      target.avatar_url = sanitizedAvatar;
    }

    target.name = name;
    target.phone = phone;
    target.bio = bio;
    target.home_city = homeCity;
    writeStore(store);
    res.json({ user: safeUser(target) });
  });

  // Wishlist
  app.get('/api/wishlist', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const ids = new Set(store.wishlists.filter((w) => w.user_id === user.user_id).map((w) => w.destination_id));
    const destinations = store.destinations
      .filter((d) => ids.has(d.destination_id))
      .map((d) => enrichDestination(d, store));
    res.json({ destination_ids: Array.from(ids), destinations });
  });

  app.post('/api/wishlist/:destinationId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const destId = req.params.destinationId;
    const store = readStore();
    if (!store.destinations.some((d) => d.destination_id === destId)) {
      res.status(404).json({ error: 'Destination not found.' });
      return;
    }
    if (!store.wishlists.some((w) => w.user_id === user.user_id && w.destination_id === destId)) {
      store.wishlists.push({ user_id: user.user_id, destination_id: destId, created_at: utcNowIso() });
      writeStore(store);
    }
    const ids = store.wishlists.filter((w) => w.user_id === user.user_id).map((w) => w.destination_id);
    res.status(201).json({ destination_ids: ids });
  });

  app.delete('/api/wishlist/:destinationId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const destId = req.params.destinationId;
    const store = readStore();
    store.wishlists = store.wishlists.filter((w) => !(w.user_id === user.user_id && w.destination_id === destId));
    writeStore(store);
    const ids = store.wishlists.filter((w) => w.user_id === user.user_id).map((w) => w.destination_id);
    res.json({ destination_ids: ids });
  });

  // Destinations (Smart Search)
  app.get('/api/destinations', (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const country = String(req.query.country ?? '').trim().toLowerCase();
    const destType = String(req.query.destination_type ?? '').trim().toLowerCase();
    const minBudget = Number(req.query.min_budget);
    const maxBudget = Number(req.query.max_budget);
    const sort = String(req.query.sort ?? 'name').toLowerCase();

    const store = readStore();
    let items = store.destinations.map((d) => enrichDestination(d, store));
    if (q) {
      items = items.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.country.toLowerCase().includes(q) ||
          d.region.toLowerCase().includes(q) ||
          (d.destination_type || '').toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.highlights.some((h) => h.toLowerCase().includes(q))
      );
    }
    if (country && country !== 'all') {
      items = items.filter((d) => d.country.toLowerCase() === country);
    }
    if (destType && destType !== 'all') {
      items = items.filter((d) => (d.destination_type || '').toLowerCase() === destType);
    }
    if (Number.isFinite(minBudget) && minBudget > 0) {
      items = items.filter((d) => d.estimated_budget >= minBudget);
    }
    if (Number.isFinite(maxBudget) && maxBudget > 0) {
      items = items.filter((d) => d.estimated_budget <= maxBudget);
    }

    if (sort === 'price_asc') items.sort((a, b) => a.estimated_budget - b.estimated_budget);
    else if (sort === 'price_desc') items.sort((a, b) => b.estimated_budget - a.estimated_budget);
    else if (sort === 'popularity') {
      items.sort((a, b) => b.booking_count + b.review_count - (a.booking_count + a.review_count) || a.name.localeCompare(b.name));
    } else if (sort === 'rating') {
      items.sort((a, b) => b.average_rating - a.average_rating || b.review_count - a.review_count);
    } else {
      items.sort((a, b) => a.name.localeCompare(b.name));
    }

    res.json({ destinations: items });
  });

  app.get('/api/destinations/:destinationId', (req, res) => {
    const store = readStore();
    const dest = store.destinations.find((d) => d.destination_id === req.params.destinationId);
    if (!dest) {
      res.status(404).json({ error: 'Destination not found.' });
      return;
    }
    const packages = store.packages.filter((p) => p.destination_id === dest.destination_id);
    const reviews = store.reviews
      .filter((r) => r.destination_id === dest.destination_id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ destination: enrichDestination(dest, store), packages, reviews });
  });

  app.post('/api/destinations', requireAdmin, (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const country = String(req.body?.country ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const budget = Number(req.body?.estimated_budget);
    const lat = req.body?.latitude !== undefined && req.body?.latitude !== '' ? Number(req.body.latitude) : undefined;
    const lng = req.body?.longitude !== undefined && req.body?.longitude !== '' ? Number(req.body.longitude) : undefined;

    if (name.length < 2 || country.length < 2 || description.length < 10) {
      res.status(400).json({ error: 'Name, country, and a clear description are required.' });
      return;
    }
    if (!Number.isFinite(budget) || budget < 50 || budget > 100000) {
      res.status(400).json({ error: 'Estimated budget must be between $50 and $100,000.' });
      return;
    }

    const store = readStore();
    const dest: DestinationRecord = {
      destination_id: `dest-${crypto.randomBytes(4).toString('hex')}`,
      name,
      country,
      region: String(req.body?.region ?? '').trim() || 'International',
      destination_type: String(req.body?.destination_type ?? '').trim() || 'Explore',
      latitude: lat !== undefined && Number.isFinite(lat) && lat >= -90 && lat <= 90 ? lat : 20,
      longitude: lng !== undefined && Number.isFinite(lng) && lng >= -180 && lng <= 180 ? lng : 0,
      description,
      image: sanitizeImageUrl(req.body?.image),
      highlights: toStringArray(req.body?.highlights),
      best_season: String(req.body?.best_season ?? '').trim() || 'Year-round',
      estimated_budget: Math.round(budget * 100) / 100,
      created_at: utcNowIso(),
    };
    store.destinations.push(dest);
    writeStore(store);
    res.status(201).json({ destination: enrichDestination(dest, store) });
  });

  app.put('/api/destinations/:destinationId', requireAdmin, (req, res) => {
    const store = readStore();
    const dest = store.destinations.find((d) => d.destination_id === req.params.destinationId);
    if (!dest) {
      res.status(404).json({ error: 'Destination not found.' });
      return;
    }
    if (req.body?.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2) {
        res.status(400).json({ error: 'Name must be at least 2 characters.' });
        return;
      }
      dest.name = name;
    }
    if (req.body?.country !== undefined) dest.country = String(req.body.country).trim() || dest.country;
    if (req.body?.region !== undefined) dest.region = String(req.body.region).trim() || dest.region;
    if (req.body?.destination_type !== undefined) dest.destination_type = String(req.body.destination_type).trim() || dest.destination_type;
    if (req.body?.description !== undefined) dest.description = String(req.body.description).trim() || dest.description;
    if (req.body?.best_season !== undefined) dest.best_season = String(req.body.best_season).trim() || dest.best_season;
    if (req.body?.estimated_budget !== undefined) {
      const budget = Number(req.body.estimated_budget);
      if (!Number.isFinite(budget) || budget < 50 || budget > 100000) {
        res.status(400).json({ error: 'Invalid estimated budget.' });
        return;
      }
      dest.estimated_budget = Math.round(budget * 100) / 100;
    }
    if (req.body?.image !== undefined) dest.image = sanitizeImageUrl(req.body.image, dest.image);
    if (req.body?.highlights !== undefined) dest.highlights = toStringArray(req.body.highlights);
    writeStore(store);
    res.json({ destination: enrichDestination(dest, store) });
  });

  app.delete('/api/destinations/:destinationId', requireAdmin, (req, res) => {
    const store = readStore();
    const before = store.destinations.length;
    store.destinations = store.destinations.filter((d) => d.destination_id !== req.params.destinationId);
    if (store.destinations.length === before) {
      res.status(404).json({ error: 'Destination not found.' });
      return;
    }
    store.reviews = store.reviews.filter((r) => r.destination_id !== req.params.destinationId);
    store.wishlists = store.wishlists.filter((w) => w.destination_id !== req.params.destinationId);
    writeStore(store);
    res.json({ message: 'Destination deleted.' });
  });

  // Reviews
  app.get('/api/destinations/:destinationId/reviews', (req, res) => {
    const store = readStore();
    const reviews = store.reviews
      .filter((r) => r.destination_id === req.params.destinationId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ reviews });
  });

  app.post('/api/reviews', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const destinationId = String(req.body?.destination_id ?? '').trim();
    const rating = Math.trunc(Number(req.body?.rating));
    const comment = String(req.body?.comment ?? '').trim().slice(0, 800);

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
      return;
    }
    if (comment.length < 5) {
      res.status(400).json({ error: 'Please write a short review (at least 5 characters).' });
      return;
    }
    const store = readStore();
    if (!store.destinations.some((d) => d.destination_id === destinationId)) {
      res.status(404).json({ error: 'Destination not found.' });
      return;
    }
    const review: ReviewRecord = {
      review_id: `rev-${crypto.randomBytes(5).toString('hex')}`,
      destination_id: destinationId,
      user_id: user.user_id,
      user_name: user.name,
      rating,
      comment,
      created_at: utcNowIso(),
    };
    store.reviews.unshift(review);
    writeStore(store);
    res.status(201).json({ review });
  });

  app.delete('/api/reviews/:reviewId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const target = store.reviews.find((r) => r.review_id === req.params.reviewId);
    if (!target) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    if (target.user_id !== user.user_id && user.role !== 'admin') {
      res.status(403).json({ error: 'You can only delete your own reviews.' });
      return;
    }
    store.reviews = store.reviews.filter((r) => r.review_id !== req.params.reviewId);
    writeStore(store);
    res.json({ message: 'Review deleted.' });
  });

  // Travel Packages (Smart Search)
  app.get('/api/packages', (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const destinationId = String(req.query.destination_id ?? '').trim();
    const destinationType = String(req.query.destination_type ?? '').trim().toLowerCase();
    const minBudget = Number(req.query.min_budget);
    const maxBudget = Number(req.query.max_budget);
    const minDuration = Number(req.query.min_duration);
    const maxDuration = Number(req.query.max_duration);
    const travellers = Number(req.query.travellers);
    const date = isValidDate(req.query.date);
    const sort = String(req.query.sort ?? 'price_asc').toLowerCase();

    const store = readStore();
    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    const bookingCounts = new Map<string, number>();
    for (const b of store.bookings) {
      if (b.booking_status !== 'Cancelled') {
        bookingCounts.set(b.package_id, (bookingCounts.get(b.package_id) || 0) + 1);
      }
    }

    let items = store.packages.map((p) => enrichPackage(p, destMap, bookingCounts));

    if (destinationId) items = items.filter((p) => p.destination_id === destinationId);
    if (destinationType && destinationType !== 'all') {
      items = items.filter((p) => (p.destination_type || '').toLowerCase() === destinationType);
    }
    if (q) {
      items = items.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.destination_name.toLowerCase().includes(q) ||
          p.destination_country.toLowerCase().includes(q) ||
          (p.destination_type || '').toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }
    if (Number.isFinite(minBudget) && minBudget > 0) {
      items = items.filter((p) => p.price >= minBudget);
    }
    if (Number.isFinite(maxBudget) && maxBudget > 0) {
      items = items.filter((p) => p.price <= maxBudget);
    }
    if (Number.isFinite(minDuration) && minDuration > 0) {
      items = items.filter((p) => p.duration >= minDuration);
    }
    if (Number.isFinite(maxDuration) && maxDuration > 0) {
      items = items.filter((p) => p.duration <= maxDuration);
    }
    if (Number.isFinite(travellers) && travellers >= 1) {
      items = items.filter((p) => p.availability >= travellers);
    }
    if (date) {
      items = items.filter((p) => !p.start_date || p.start_date <= date);
    }

    if (sort === 'price_desc') items.sort((a, b) => b.price - a.price);
    else if (sort === 'duration_asc') items.sort((a, b) => a.duration - b.duration);
    else if (sort === 'duration_desc') items.sort((a, b) => b.duration - a.duration);
    else if (sort === 'popularity') items.sort((a, b) => b.booking_count - a.booking_count || a.price - b.price);
    else if (sort === 'title') items.sort((a, b) => a.title.localeCompare(b.title));
    else items.sort((a, b) => a.price - b.price);

    res.json({ packages: items });
  });

  app.get('/api/packages/:packageId', (req, res) => {
    const store = readStore();
    const pkg = store.packages.find((p) => p.package_id === req.params.packageId);
    if (!pkg) {
      res.status(404).json({ error: 'Travel package not found.' });
      return;
    }
    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    res.json({ package: enrichPackage(pkg, destMap) });
  });

  app.post('/api/packages', requireAdmin, (req, res) => {
    const store = readStore();
    const destinationId = String(req.body?.destination_id ?? '').trim();
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const price = Number(req.body?.price);
    const duration = Math.trunc(Number(req.body?.duration));
    const availability = Math.trunc(Number(req.body?.availability));

    if (!store.destinations.some((d) => d.destination_id === destinationId)) {
      res.status(400).json({ error: 'Please select a valid destination.' });
      return;
    }
    if (title.length < 3 || description.length < 10) {
      res.status(400).json({ error: 'Title and description are required.' });
      return;
    }
    if (!Number.isFinite(price) || price < 20 || price > 500000) {
      res.status(400).json({ error: 'Price must be between $20 and $500,000.' });
      return;
    }
    if (!Number.isFinite(duration) || duration < 1 || duration > 90) {
      res.status(400).json({ error: 'Duration must be between 1 and 90 days.' });
      return;
    }
    if (!Number.isFinite(availability) || availability < 0 || availability > 500) {
      res.status(400).json({ error: 'Availability must be between 0 and 500.' });
      return;
    }

    const pkg: PackageRecord = {
      package_id: `pkg-${crypto.randomBytes(4).toString('hex')}`,
      destination_id: destinationId,
      title,
      description,
      price: Math.round(price * 100) / 100,
      duration,
      duration_label: `${duration} Days / ${Math.max(1, duration - 1)} Nights`,
      availability,
      inclusions: toStringArray(req.body?.inclusions),
      start_date: isValidDate(req.body?.start_date) || utcNowIso().slice(0, 10),
      created_at: utcNowIso(),
    };
    store.packages.push(pkg);
    writeStore(store);
    res.status(201).json({ package: pkg });
  });

  app.put('/api/packages/:packageId', requireAdmin, (req, res) => {
    const store = readStore();
    const pkg = store.packages.find((p) => p.package_id === req.params.packageId);
    if (!pkg) {
      res.status(404).json({ error: 'Travel package not found.' });
      return;
    }
    if (req.body?.title !== undefined) {
      const t = String(req.body.title).trim();
      if (t.length < 3) {
        res.status(400).json({ error: 'Title must be at least 3 characters.' });
        return;
      }
      pkg.title = t;
    }
    if (req.body?.description !== undefined) pkg.description = String(req.body.description).trim() || pkg.description;
    if (req.body?.price !== undefined) {
      const price = Number(req.body.price);
      if (!Number.isFinite(price) || price < 20 || price > 500000) {
        res.status(400).json({ error: 'Invalid package price.' });
        return;
      }
      pkg.price = Math.round(price * 100) / 100;
    }
    if (req.body?.duration !== undefined) {
      const dur = Math.trunc(Number(req.body.duration));
      if (!Number.isFinite(dur) || dur < 1 || dur > 90) {
        res.status(400).json({ error: 'Invalid duration.' });
        return;
      }
      pkg.duration = dur;
      pkg.duration_label = `${dur} Days / ${Math.max(1, dur - 1)} Nights`;
    }
    if (req.body?.availability !== undefined) {
      const avail = Math.trunc(Number(req.body.availability));
      if (!Number.isFinite(avail) || avail < 0 || avail > 500) {
        res.status(400).json({ error: 'Invalid availability.' });
        return;
      }
      pkg.availability = avail;
    }
    if (req.body?.inclusions !== undefined) pkg.inclusions = toStringArray(req.body.inclusions);
    writeStore(store);
    res.json({ package: pkg });
  });

  app.delete('/api/packages/:packageId', requireAdmin, (req, res) => {
    const store = readStore();
    const before = store.packages.length;
    store.packages = store.packages.filter((p) => p.package_id !== req.params.packageId);
    if (store.packages.length === before) {
      res.status(404).json({ error: 'Travel package not found.' });
      return;
    }
    writeStore(store);
    res.json({ message: 'Travel package deleted.' });
  });

  // Coupons & Offers
  app.get('/api/coupons', (_req, res) => {
    const store = readStore();
    const today = todayDateStr();
    const active = store.coupons.filter((c) => c.active && (!c.expiry_date || c.expiry_date >= today));
    res.json({ coupons: active });
  });

  app.post('/api/coupons/validate', (req, res) => {
    const code = String(req.body?.code ?? '').trim();
    const subtotal = Number(req.body?.subtotal);
    if (!code) {
      res.status(400).json({ error: 'Please enter a coupon code.' });
      return;
    }
    if (!Number.isFinite(subtotal) || subtotal <= 0) {
      res.status(400).json({ error: 'Booking subtotal must be greater than zero.' });
      return;
    }
    const store = readStore();
    const result = evaluateCoupon(store, code, subtotal);
    if (result.error || !result.coupon) {
      res.status(400).json({ error: result.error || 'Invalid coupon code.' });
      return;
    }
    res.json({
      coupon: result.coupon,
      discount_amount: result.discount,
      final_total: Math.round((subtotal - result.discount) * 100) / 100,
    });
  });

  app.get('/api/admin/coupons', requireAdmin, (_req, res) => {
    const store = readStore();
    res.json({ coupons: store.coupons });
  });

  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const discountType = req.body?.discount_type === 'fixed' ? 'fixed' : 'percent';
    const discountValue = Number(req.body?.discount_value);
    const minSpend = Math.max(0, Number(req.body?.min_spend) || 0);
    const maxDiscount = Math.max(0, Number(req.body?.max_discount) || 0);
    const expiryDate = isValidDate(req.body?.expiry_date);

    if (!COUPON_CODE_RE.test(code)) {
      res.status(400).json({ error: 'Coupon code must be 3-24 uppercase letters, numbers, dashes, or underscores.' });
      return;
    }
    if (title.length < 3) {
      res.status(400).json({ error: 'Please enter a short offer title.' });
      return;
    }
    if (!Number.isFinite(discountValue) || discountValue <= 0 || (discountType === 'percent' && discountValue > 90)) {
      res.status(400).json({ error: discountType === 'percent' ? 'Percentage must be between 1 and 90.' : 'Discount amount must be positive.' });
      return;
    }
    if (!expiryDate) {
      res.status(400).json({ error: 'Please select a valid expiry date.' });
      return;
    }

    const store = readStore();
    if (store.coupons.some((c) => c.code.toUpperCase() === code)) {
      res.status(409).json({ error: `Coupon code "${code}" already exists.` });
      return;
    }

    const coupon: CouponRecord = {
      coupon_id: `cpn-${crypto.randomBytes(4).toString('hex')}`,
      code,
      title,
      description: description || `${discountType === 'percent' ? `${discountValue}%` : `$${discountValue}`} off eligible bookings.`,
      discount_type: discountType,
      discount_value: Math.round(discountValue * 100) / 100,
      min_spend: Math.round(minSpend * 100) / 100,
      max_discount: Math.round((discountType === 'fixed' ? discountValue : maxDiscount) * 100) / 100,
      expiry_date: expiryDate,
      active: true,
      usage_count: 0,
      created_at: utcNowIso(),
    };
    store.coupons.unshift(coupon);
    writeStore(store);
    res.status(201).json({ coupon });
  });

  app.put('/api/admin/coupons/:couponId', requireAdmin, (req, res) => {
    const store = readStore();
    const coupon = store.coupons.find((c) => c.coupon_id === req.params.couponId);
    if (!coupon) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') coupon.active = req.body.active;
    if (req.body?.expiry_date !== undefined) {
      const valid = isValidDate(req.body.expiry_date);
      if (!valid) {
        res.status(400).json({ error: 'Invalid expiry date.' });
        return;
      }
      coupon.expiry_date = valid;
    }
    writeStore(store);
    res.json({ coupon });
  });

  app.delete('/api/admin/coupons/:couponId', requireAdmin, (req, res) => {
    const store = readStore();
    const before = store.coupons.length;
    store.coupons = store.coupons.filter((c) => c.coupon_id !== req.params.couponId);
    if (store.coupons.length === before) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    writeStore(store);
    res.json({ message: 'Coupon deleted.' });
  });

  // Itineraries
  app.get('/api/itineraries', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d.name]));
    const items = store.itineraries
      .filter((it) => it.user_id === user.user_id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((it) => ({ ...it, destination_name: destMap.get(it.destination_id) || 'Custom Trip' }));
    res.json({ itineraries: items });
  });

  app.post('/api/itineraries', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const destinationId = String(req.body?.destination_id ?? '').trim();
    const title = String(req.body?.title ?? '').trim().slice(0, 120);
    const startDate = isValidDate(req.body?.start_date) || todayDateStr();
    const days = Math.max(1, Math.min(30, Math.trunc(Number(req.body?.days) || 3)));

    if (title.length < 3) {
      res.status(400).json({ error: 'Please enter a trip title (at least 3 characters).' });
      return;
    }

    const store = readStore();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const items: ItineraryItemRecord[] = rawItems.slice(0, 60).map((item: Partial<ItineraryItemRecord>) => ({
      item_id: `itn-i-${crypto.randomBytes(3).toString('hex')}`,
      day: Math.max(1, Math.min(days, Math.trunc(Number(item?.day) || 1))),
      time: String(item?.time ?? '09:00').trim().slice(0, 20),
      activity: String(item?.activity ?? '').trim().slice(0, 160),
      notes: String(item?.notes ?? '').trim().slice(0, 300),
    })).filter((item: ItineraryItemRecord) => item.activity.length > 0);

    const now = utcNowIso();
    const itinerary: ItineraryRecord = {
      itinerary_id: `itn-${crypto.randomBytes(5).toString('hex')}`,
      user_id: user.user_id,
      destination_id: destinationId,
      title,
      start_date: startDate,
      days,
      items,
      created_at: now,
      updated_at: now,
    };
    store.itineraries.unshift(itinerary);
    writeStore(store);

    const destName = store.destinations.find((d) => d.destination_id === destinationId)?.name || 'Custom Trip';
    res.status(201).json({ itinerary: { ...itinerary, destination_name: destName } });
  });

  app.put('/api/itineraries/:itineraryId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const target = store.itineraries.find((it) => it.itinerary_id === req.params.itineraryId);
    if (!target) {
      res.status(404).json({ error: 'Itinerary not found.' });
      return;
    }
    if (target.user_id !== user.user_id && user.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (req.body?.title !== undefined) {
      const t = String(req.body.title).trim().slice(0, 120);
      if (t.length >= 3) target.title = t;
    }
    if (req.body?.start_date !== undefined) {
      const valid = isValidDate(req.body.start_date);
      if (valid) target.start_date = valid;
    }
    if (req.body?.days !== undefined) {
      target.days = Math.max(1, Math.min(30, Math.trunc(Number(req.body.days) || target.days)));
    }
    if (Array.isArray(req.body?.items)) {
      target.items = req.body.items
        .slice(0, 60)
        .map((item: Partial<ItineraryItemRecord>) => ({
          item_id: String(item?.item_id || `itn-i-${crypto.randomBytes(3).toString('hex')}`),
          day: Math.max(1, Math.min(target.days, Math.trunc(Number(item?.day) || 1))),
          time: String(item?.time ?? '09:00').trim().slice(0, 20),
          activity: String(item?.activity ?? '').trim().slice(0, 160),
          notes: String(item?.notes ?? '').trim().slice(0, 300),
        }))
        .filter((item: ItineraryItemRecord) => item.activity.length > 0);
    }
    target.updated_at = utcNowIso();
    writeStore(store);

    const destName = store.destinations.find((d) => d.destination_id === target.destination_id)?.name || 'Custom Trip';
    res.json({ itinerary: { ...target, destination_name: destName } });
  });

  app.delete('/api/itineraries/:itineraryId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const target = store.itineraries.find((it) => it.itinerary_id === req.params.itineraryId);
    if (!target) {
      res.status(404).json({ error: 'Itinerary not found.' });
      return;
    }
    if (target.user_id !== user.user_id && user.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    store.itineraries = store.itineraries.filter((it) => it.itinerary_id !== req.params.itineraryId);
    writeStore(store);
    res.json({ message: 'Itinerary deleted.' });
  });

  // Bookings (Multi-traveller + Coupons)
  app.post('/api/bookings', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const packageId = String(req.body?.package_id ?? '').trim();
    const travelDate = isValidDate(req.body?.travel_date);
    const travellersCount = Math.trunc(Number(req.body?.number_of_travellers));
    const travellerName = String(req.body?.traveller_name ?? user.name).trim();
    const travellerEmail = String(req.body?.traveller_email ?? user.email).trim().toLowerCase();
    const travellerPhone = String(req.body?.traveller_phone ?? user.phone).trim();
    const specialRequests = String(req.body?.special_requests ?? '').trim().slice(0, 500);
    const rawCouponCode = String(req.body?.coupon_code ?? '').trim().toUpperCase();

    const pkg = store.packages.find((p) => p.package_id === packageId);
    if (!pkg) {
      res.status(404).json({ error: 'Selected travel package was not found.' });
      return;
    }
    if (!travelDate) {
      res.status(400).json({ error: 'Please select a valid travel date.' });
      return;
    }
    if (!Number.isFinite(travellersCount) || travellersCount < 1 || travellersCount > 20) {
      res.status(400).json({ error: 'Number of travellers must be between 1 and 20.' });
      return;
    }
    if (travellersCount > pkg.availability) {
      res.status(409).json({ error: `Only ${pkg.availability} seat(s) remain for this package.` });
      return;
    }
    if (travellerName.length < 2 || !EMAIL_RE.test(travellerEmail)) {
      res.status(400).json({ error: 'Valid traveller name and email are required.' });
      return;
    }

    const rawTravellers = Array.isArray(req.body?.travellers) ? req.body.travellers : [];
    const travellersList: TravellerDetail[] = rawTravellers.slice(0, travellersCount).map((t: Partial<TravellerDetail>) => ({
      name: String(t?.name ?? '').trim().slice(0, 80),
      age: t?.age !== undefined && Number.isFinite(Number(t.age)) ? Math.max(0, Math.min(120, Math.trunc(Number(t.age)))) : undefined,
      email: t?.email ? String(t.email).trim().slice(0, 120) : undefined,
    })).filter((t: TravellerDetail) => t.name.length > 0);

    // Authoritative server-side subtotal + coupon verification
    const subtotal = Math.round(pkg.price * travellersCount * 100) / 100;
    let discountAmount = 0;
    let appliedCode = '';
    if (rawCouponCode) {
      const couponEval = evaluateCoupon(store, rawCouponCode, subtotal);
      if (couponEval.error || !couponEval.coupon) {
        res.status(400).json({ error: couponEval.error || 'Invalid coupon code.' });
        return;
      }
      discountAmount = couponEval.discount;
      appliedCode = couponEval.coupon.code;
      couponEval.coupon.usage_count += 1;
    }
    const totalPrice = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);

    const booking: BookingRecord = {
      booking_id: `TRV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      user_id: user.user_id,
      package_id: pkg.package_id,
      destination_id: pkg.destination_id,
      package_title: pkg.title,
      traveller_name: travellerName,
      traveller_email: travellerEmail,
      traveller_phone: travellerPhone,
      travellers: travellersList.length > 0 ? travellersList : [{ name: travellerName, email: travellerEmail }],
      travel_date: travelDate,
      number_of_travellers: travellersCount,
      unit_price: pkg.price,
      subtotal,
      discount_amount: discountAmount,
      coupon_code: appliedCode,
      total_price: totalPrice,
      special_requests: specialRequests,
      booking_status: 'Confirmed',
      created_at: utcNowIso(),
    };

    pkg.availability -= travellersCount;
    store.bookings.unshift(booking);
    const discountNote = appliedCode ? ` (Coupon ${appliedCode} saved $${discountAmount.toFixed(2)})` : '';
    const notification = recordNotification(
      store,
      'booking_confirmed',
      `TravelGo Booking Confirmed: ${booking.booking_id}`,
      `Confirmed for ${travellerName} — ${pkg.title} departing ${travelDate} (${travellersCount} guest(s)). Total: $${totalPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}${discountNote}.`,
      booking.booking_id,
      user.user_id
    );
    writeStore(store);

    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    const pkgMap = new Map(store.packages.map((p) => [p.package_id, p]));
    res.status(201).json({ booking: enrichBooking(booking, pkgMap, destMap), notification });
  });

  app.get('/api/bookings', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    const pkgMap = new Map(store.packages.map((p) => [p.package_id, p]));
    const raw =
      user.role === 'admin' && req.query.all === '1'
        ? store.bookings
        : store.bookings.filter((b) => b.user_id === user.user_id);
    const sorted = [...raw].sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ bookings: sorted.map((b) => enrichBooking(b, pkgMap, destMap)) });
  });

  app.get('/api/bookings/:bookingId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const booking = store.bookings.find((b) => b.booking_id === req.params.bookingId);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.user_id !== user.user_id && user.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    const pkgMap = new Map(store.packages.map((p) => [p.package_id, p]));
    res.json({ booking: enrichBooking(booking, pkgMap, destMap) });
  });

  app.put('/api/bookings/:bookingId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const booking = store.bookings.find((b) => b.booking_id === req.params.bookingId);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.user_id !== user.user_id && user.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (booking.booking_status === 'Cancelled') {
      res.status(400).json({ error: 'Cancelled bookings cannot be modified.' });
      return;
    }
    if (req.body?.travel_date !== undefined) {
      const valid = isValidDate(req.body.travel_date);
      if (!valid) {
        res.status(400).json({ error: 'Invalid travel date.' });
        return;
      }
      booking.travel_date = valid;
    }
    if (req.body?.special_requests !== undefined) {
      booking.special_requests = String(req.body.special_requests).trim().slice(0, 500);
    }
    writeStore(store);
    res.json({ booking });
  });

  app.delete('/api/bookings/:bookingId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const booking = store.bookings.find((b) => b.booking_id === req.params.bookingId);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.user_id !== user.user_id && user.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (booking.booking_status === 'Cancelled') {
      res.json({ booking, message: 'Booking is already cancelled.' });
      return;
    }
    booking.booking_status = 'Cancelled';
    releaseBookingInventory(store, booking);
    const notification = recordNotification(
      store,
      'booking_cancelled',
      `TravelGo Booking Cancelled: ${booking.booking_id}`,
      `Reservation ${booking.booking_id} for ${booking.package_title} has been cancelled and seats/rooms released.`,
      booking.booking_id,
      booking.user_id
    );
    writeStore(store);
    res.json({ booking, notification, message: 'Booking cancelled.' });
  });

  // Notifications for logged-in users (their booking alerts + global announcements/reminders)
  app.get('/api/notifications', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const items = store.notifications.filter(
      (n) => !n.user_id || n.user_id === user.user_id || n.event_type === 'announcement' || n.event_type === 'travel_reminder'
    );
    res.json({ notifications: items.slice(0, 30) });
  });

  // Admin Analytics & Management
  app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
    const store = readStore();
    const activeBookings = store.bookings.filter((b) => b.booking_status !== 'Cancelled');
    const activeRevenue = activeBookings.reduce((sum, b) => sum + b.total_price, 0);

    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d.name]));
    const revenueByDest = new Map<string, number>();
    const destBookingCount = new Map<string, number>();
    const pkgStats = new Map<string, { title: string; bookings: number; revenue: number }>();
    const monthlyStats = new Map<string, { bookings: number; revenue: number }>();

    for (const b of activeBookings) {
      const destName = destMap.get(b.destination_id) || 'Other';
      revenueByDest.set(destName, (revenueByDest.get(destName) || 0) + b.total_price);
      destBookingCount.set(b.destination_id, (destBookingCount.get(b.destination_id) || 0) + 1);

      const curPkg = pkgStats.get(b.package_id) || { title: b.package_title, bookings: 0, revenue: 0 };
      curPkg.bookings += 1;
      curPkg.revenue += b.total_price;
      pkgStats.set(b.package_id, curPkg);

      const monthKey = (b.created_at || b.travel_date || utcNowIso()).slice(0, 7);
      const curMonth = monthlyStats.get(monthKey) || { bookings: 0, revenue: 0 };
      curMonth.bookings += 1;
      curMonth.revenue += b.total_price;
      monthlyStats.set(monthKey, curMonth);
    }

    const popularDestinations = store.destinations
      .map((d) => {
        const revs = store.reviews.filter((r) => r.destination_id === d.destination_id);
        const avg = revs.length > 0 ? Math.round((revs.reduce((s, r) => s + r.rating, 0) / revs.length) * 10) / 10 : 0;
        return {
          destination_id: d.destination_id,
          name: d.name,
          bookings: destBookingCount.get(d.destination_id) || 0,
          reviews: revs.length,
          avg_rating: avg,
        };
      })
      .sort((a, b) => b.bookings + b.reviews - (a.bookings + a.reviews));

    const mostBookedPackages = Array.from(pkgStats.entries())
      .map(([package_id, info]) => ({ package_id, ...info, revenue: Math.round(info.revenue * 100) / 100 }))
      .sort((a, b) => b.bookings - a.bookings || b.revenue - a.revenue)
      .slice(0, 6);

    const monthlyBookings = Array.from(monthlyStats.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, info]) => ({ month, bookings: info.bookings, revenue: Math.round(info.revenue * 100) / 100 }));

    const avgRatingAll =
      store.reviews.length > 0
        ? Math.round((store.reviews.reduce((s, r) => s + r.rating, 0) / store.reviews.length) * 10) / 10
        : 0;

    const activeRides = store.ride_bookings.filter((r) => !['Completed', 'Cancelled'].includes(r.status));
    const completedRides = store.ride_bookings.filter((r) => r.status === 'Completed');
    const cancelledRides = store.ride_bookings.filter((r) => r.status === 'Cancelled');
    const rideRevenue = store.ride_bookings
      .filter((r) => r.status !== 'Cancelled')
      .reduce((sum, r) => sum + r.total_fare, 0);

    const routeMap = new Map<string, { rides: number; revenue: number }>();
    for (const r of store.ride_bookings) {
      if (r.status === 'Cancelled') continue;
      const key = `${r.pickup_address.slice(0, 24)} → ${r.drop_address.slice(0, 24)}`;
      const cur = routeMap.get(key) || { rides: 0, revenue: 0 };
      cur.rides += 1;
      cur.revenue += r.total_fare;
      routeMap.set(key, cur);
    }

    const locMap = new Map(store.vehicle_locations.map((l) => [l.vehicle_id, l]));
    const driverByVehicle = new Map(store.drivers.map((d) => [d.vehicle_id, d]));
    const enrichedVehicles = store.vehicles.map((v) => {
      const drv = driverByVehicle.get(v.vehicle_id);
      const loc = locMap.get(v.vehicle_id);
      return {
        ...v,
        driver_name: drv?.name || '',
        driver_phone: drv?.phone || '',
        lat: loc?.lat,
        lng: loc?.lng,
        heading: loc?.heading,
        location_updated_at: loc?.updated_at,
      };
    });

    res.json({
      stats: {
        total_users: store.users.length,
        total_drivers: store.drivers.length,
        total_vehicles: store.vehicles.length,
        available_vehicles: store.vehicles.filter((v) => v.available).length,
        total_destinations: store.destinations.length,
        total_packages: store.packages.length,
        total_bookings: store.bookings.length,
        confirmed_bookings: store.bookings.filter((b) => b.booking_status === 'Confirmed').length,
        cancelled_bookings: store.bookings.filter((b) => b.booking_status === 'Cancelled').length,
        total_rides: store.ride_bookings.length,
        active_rides: activeRides.length,
        completed_rides: completedRides.length,
        cancelled_rides: cancelledRides.length,
        ride_revenue: Math.round(rideRevenue * 100) / 100,
        total_revenue: Math.round((activeRevenue + rideRevenue) * 100) / 100,
        active_coupons: store.coupons.filter((c) => c.active && (!c.expiry_date || c.expiry_date >= todayDateStr())).length,
        total_reviews: store.reviews.length,
        average_rating: avgRatingAll,
      },
      revenue_by_destination: Array.from(revenueByDest.entries()).map(([name, revenue]) => ({ name, revenue })),
      monthly_bookings: monthlyBookings,
      popular_destinations: popularDestinations,
      most_booked_packages: mostBookedPackages,
      popular_routes: Array.from(routeMap.entries())
        .map(([route, info]) => ({ route, rides: info.rides, revenue: Math.round(info.revenue * 100) / 100 }))
        .sort((a, b) => b.rides - a.rides)
        .slice(0, 6),
      users: store.users.map(safeUser),
      drivers: store.drivers,
      vehicles: enrichedVehicles,
      rides: [...store.ride_bookings]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((r) => enrichRide(r, store)),
      notifications: store.notifications.slice(0, 30),
      mode: 'local',
      sns_configured: Boolean(SNS_TOPIC_ARN),
    });
  });

  app.get('/api/admin/bookings', requireAdmin, (_req, res) => {
    const store = readStore();
    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    const pkgMap = new Map(store.packages.map((p) => [p.package_id, p]));
    const sorted = [...store.bookings].sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ bookings: sorted.map((b) => enrichBooking(b, pkgMap, destMap)) });
  });

  app.put('/api/admin/bookings/:bookingId', requireAdmin, (req, res) => {
    const store = readStore();
    const booking = store.bookings.find((b) => b.booking_id === req.params.bookingId);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const nextStatus = String(req.body?.booking_status ?? '').trim() as BookingRecord['booking_status'];
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid booking status.' });
      return;
    }
    const prevStatus = booking.booking_status;
    booking.booking_status = nextStatus;

    if (prevStatus !== 'Cancelled' && nextStatus === 'Cancelled') {
      releaseBookingInventory(store, booking);
    } else if (prevStatus === 'Cancelled' && nextStatus !== 'Cancelled') {
      const btype = booking.booking_type || 'package';
      if (btype === 'package') {
        const pkg = store.packages.find((p) => p.package_id === booking.package_id);
        if (pkg && pkg.availability >= booking.number_of_travellers) {
          pkg.availability -= booking.number_of_travellers;
        }
      }
    }

    const notification = recordNotification(
      store,
      'booking_status_updated',
      `TravelGo Status Update: ${booking.booking_id}`,
      `Reservation ${booking.booking_id} updated from ${prevStatus} to ${nextStatus}.`,
      booking.booking_id,
      booking.user_id
    );
    writeStore(store);

    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    const pkgMap = new Map(store.packages.map((p) => [p.package_id, p]));
    res.json({ booking: enrichBooking(booking, pkgMap, destMap), notification });
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const store = readStore();
    res.json({ users: store.users.map(safeUser) });
  });

  app.put('/api/admin/users/:userId/role', requireAdmin, (req, res) => {
    const admin = (req as Request & { user: UserRecord }).user;
    const role = req.body?.role === 'admin' ? 'admin' : 'user';
    if (req.params.userId === admin.user_id && role !== 'admin') {
      res.status(400).json({ error: 'You cannot remove your own administrator role.' });
      return;
    }
    const store = readStore();
    const target = store.users.find((u) => u.user_id === req.params.userId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    target.role = role;
    writeStore(store);
    res.json({ user: safeUser(target) });
  });

  app.get('/api/admin/reviews', requireAdmin, (_req, res) => {
    const store = readStore();
    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d.name]));
    const reviews = [...store.reviews]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((r) => ({ ...r, destination_name: destMap.get(r.destination_id) || 'Unknown' }));
    res.json({ reviews });
  });

  app.post('/api/admin/notifications', requireAdmin, (req, res) => {
    const eventType = req.body?.event_type === 'travel_reminder' ? 'travel_reminder' : 'announcement';
    const subject = String(req.body?.subject ?? '').trim().slice(0, 120);
    const message = String(req.body?.message ?? '').trim().slice(0, 600);
    if (subject.length < 3 || message.length < 5) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }
    const store = readStore();
    const notification = recordNotification(store, eventType, subject, message, 'BROADCAST');
    writeStore(store);
    res.status(201).json({ notification });
  });

  // =========================================================================
  // SMART MOBILITY: Vehicles, Live Locations, Rides, Fare, Saved Places, Food
  // =========================================================================

  // Saved Places (user-owned pickup/drop-off favorites)
  app.get('/api/saved-places', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const places = store.saved_places.filter((p) => p.user_id === user.user_id);
    res.json({ places });
  });

  app.post('/api/saved-places', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const label = String(req.body?.label ?? '').trim().slice(0, 60);
    const address = String(req.body?.address ?? '').trim().slice(0, 180);
    const coord = parseCoord(req.body?.lat, req.body?.lng);
    const rawCat = String(req.body?.category ?? 'favorite');
    const category = (['home', 'work', 'hotel', 'airport', 'favorite'].includes(rawCat)
      ? rawCat
      : 'favorite') as SavedPlaceRecord['category'];
    if (label.length < 2 || !coord) {
      res.status(400).json({ error: 'Place label and valid coordinates are required.' });
      return;
    }
    const store = readStore();
    const place: SavedPlaceRecord = {
      place_id: `plc-${crypto.randomBytes(5).toString('hex')}`,
      user_id: user.user_id,
      label,
      address: address || `${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)}`,
      lat: coord.lat,
      lng: coord.lng,
      category,
      created_at: utcNowIso(),
    };
    store.saved_places.unshift(place);
    writeStore(store);
    res.status(201).json({ place });
  });

  app.delete('/api/saved-places/:placeId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const target = store.saved_places.find((p) => p.place_id === req.params.placeId);
    if (!target) {
      res.status(404).json({ error: 'Saved place not found.' });
      return;
    }
    if (target.user_id !== user.user_id && user.role !== 'admin') {
      res.status(403).json({ error: 'You can only delete your own saved places.' });
      return;
    }
    store.saved_places = store.saved_places.filter((p) => p.place_id !== req.params.placeId);
    writeStore(store);
    res.json({ message: 'Saved place removed.' });
  });

  // Nearby Food Zones (honest server-side proxy — never fabricates restaurants)
  app.get('/api/food/nearby', (req, res) => {
    const coord = parseCoord(req.query.lat, req.query.lng);
    const category = String(req.query.category ?? 'restaurant').trim().slice(0, 40);
    if (!coord) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }
    if (!process.env.GOOGLE_MAPS_SERVER_API_KEY) {
      res.json({
        configured: false,
        places: [],
        category,
        center: coord,
        message:
          'Live nearby restaurants, cafes, hotels, food courts, and bakeries require Google Places API (GOOGLE_MAPS_SERVER_API_KEY) to be configured. No simulated places are shown.',
      });
      return;
    }
    res.json({
      configured: true,
      places: [],
      category,
      center: coord,
      message: 'Google Places API key detected; connect Places API (New) searchNearby billing to stream live results.',
    });
  });

  // Nearby Vehicles Discovery (strictly database-backed; demo vehicles clearly flagged is_demo: true)
  app.get('/api/vehicles', (req, res) => {
    const store = readStore();
    const pickupCoord = parseCoord(req.query.lat, req.query.lng);
    const dropCoord = parseCoord(req.query.drop_lat, req.query.drop_lng);
    const category = String(req.query.category ?? 'all').trim().toLowerCase();
    const availableOnly = String(req.query.available_only ?? 'false') === 'true';
    const sort = String(req.query.sort ?? 'price').toLowerCase();

    const locMap = new Map(store.vehicle_locations.map((l) => [l.vehicle_id, l]));
    const driverMap = new Map(store.drivers.map((d) => [d.vehicle_id, d]));

    const tripDistKm =
      pickupCoord && dropCoord ? Math.max(0.4, Math.round(serverHaversineKm(pickupCoord.lat, pickupCoord.lng, dropCoord.lat, dropCoord.lng) * 1.28 * 100) / 100) : 5;
    const tripDurMin = Math.max(4, Math.round((tripDistKm / 32) * 60));

    let items = store.vehicles.map((v) => {
      const loc = locMap.get(v.vehicle_id);
      const drv = driverMap.get(v.vehicle_id);
      const hasLiveLoc = Boolean(loc);
      const distFromUser =
        pickupCoord && loc ? serverHaversineKm(pickupCoord.lat, pickupCoord.lng, loc.lat, loc.lng) : undefined;
      const etaMin = distFromUser !== undefined ? Math.max(2, Math.round((distFromUser / 28) * 60)) : undefined;
      const fare = computeRideFare(v, tripDistKm, tripDurMin, store).breakdown.total_fare;
      return {
        ...v,
        driver_id: drv?.driver_id || v.driver_id || '',
        driver_name: drv?.name || (v.is_demo ? 'Demo Fleet (Unassigned)' : 'Driver Offline'),
        driver_phone: drv?.phone || '',
        lat: loc?.lat,
        lng: loc?.lng,
        heading: loc?.heading,
        location_updated_at: hasLiveLoc ? loc?.updated_at : undefined,
        distance_km: distFromUser,
        eta_min: etaMin,
        estimated_fare: fare,
      };
    });

    if (category && category !== 'all') {
      items = items.filter((v) => v.category === category);
    }
    if (availableOnly) {
      items = items.filter((v) => v.available);
    }

    if (sort === 'nearest') {
      items.sort((a, b) => (a.distance_km ?? 99999) - (b.distance_km ?? 99999));
    } else if (sort === 'fastest') {
      items.sort((a, b) => (a.eta_min ?? 9999) - (b.eta_min ?? 9999));
    } else {
      items.sort((a, b) => (a.estimated_fare ?? 0) - (b.estimated_fare ?? 0));
    }

    res.json({
      vehicles: items,
      trip_distance_km: tripDistKm,
      trip_duration_min: tripDurMin,
      live_locations_count: store.vehicle_locations.length,
    });
  });

  // Server-verified ride fare quote
  app.post('/api/rides/quote', (req, res) => {
    const store = readStore();
    const vehicleId = String(req.body?.vehicle_id ?? '').trim();
    const pickup = parseCoord(req.body?.pickup_lat, req.body?.pickup_lng);
    const drop = parseCoord(req.body?.drop_lat, req.body?.drop_lng);
    const couponCode = String(req.body?.coupon_code ?? '').trim();
    if (!pickup || !drop) {
      res.status(400).json({ error: 'Valid pickup and destination coordinates are required.' });
      return;
    }
    const vehicle = store.vehicles.find((v) => v.vehicle_id === vehicleId);
    if (!vehicle) {
      res.status(404).json({ error: 'Selected vehicle not found.' });
      return;
    }
    const straightKm = serverHaversineKm(pickup.lat, pickup.lng, drop.lat, drop.lng);
    const distKm = Math.max(0.4, Math.round(straightKm * 1.28 * 100) / 100);
    const durMin = Math.max(3, Math.round((distKm / (vehicle.category === 'bike' ? 36 : 30)) * 60));
    const fareRes = computeRideFare(vehicle, distKm, durMin, store, couponCode);
    if (fareRes.error) {
      res.status(400).json({ error: fareRes.error });
      return;
    }
    res.json({ distance_km: distKm, estimated_duration_min: durMin, fare_breakdown: fareRes.breakdown });
  });

  // Create Ride Booking (with duplicate protection & honest payment status)
  app.post('/api/rides', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const vehicleId = String(req.body?.vehicle_id ?? '').trim();
    const pickup = parseCoord(req.body?.pickup_lat, req.body?.pickup_lng);
    const drop = parseCoord(req.body?.drop_lat, req.body?.drop_lng);
    const pickupAddress = String(req.body?.pickup_address ?? '').trim().slice(0, 200);
    const dropAddress = String(req.body?.drop_address ?? '').trim().slice(0, 200);
    const couponCode = String(req.body?.coupon_code ?? '').trim().toUpperCase();
    const travelMode = (['driving', 'two_wheeler', 'cycling', 'walking', 'transit'].includes(String(req.body?.travel_mode))
      ? String(req.body.travel_mode)
      : 'driving') as RideBookingRecord['travel_mode'];

    if (!pickup || !drop) {
      res.status(400).json({ error: 'Valid pickup and drop-off coordinates are required.' });
      return;
    }
    if (serverHaversineKm(pickup.lat, pickup.lng, drop.lat, drop.lng) < 0.05) {
      res.status(400).json({ error: 'Pickup and drop-off locations must be at least 50 meters apart.' });
      return;
    }

    const store = readStore();
    const vehicle = store.vehicles.find((v) => v.vehicle_id === vehicleId);
    if (!vehicle) {
      res.status(404).json({ error: 'Selected vehicle not found.' });
      return;
    }
    if (!vehicle.available) {
      res.status(409).json({ error: 'This vehicle is currently unavailable. Please choose another.' });
      return;
    }

    // Duplicate booking guard (within 60s for same user + vehicle + pickup/drop)
    const nowMs = Date.now();
    const dup = store.ride_bookings.find((r) => {
      if (r.user_id !== user.user_id || r.status === 'Cancelled' || r.status === 'Completed') return false;
      if (r.vehicle_id !== vehicle.vehicle_id) return false;
      const ageMs = nowMs - new Date(r.created_at).getTime();
      return ageMs < 60_000 && serverHaversineKm(r.pickup_lat, r.pickup_lng, pickup.lat, pickup.lng) < 0.1;
    });
    if (dup) {
      res.status(409).json({ error: `Duplicate booking blocked. Active ride ${dup.ride_id} already exists.` });
      return;
    }

    const straightKm = serverHaversineKm(pickup.lat, pickup.lng, drop.lat, drop.lng);
    const distKm = Math.max(0.4, Math.round(straightKm * 1.28 * 100) / 100);
    const durMin = Math.max(3, Math.round((distKm / (vehicle.category === 'bike' ? 36 : 30)) * 60));
    const fareRes = computeRideFare(vehicle, distKm, durMin, store, couponCode);
    if (fareRes.error) {
      res.status(400).json({ error: fareRes.error });
      return;
    }
    if (fareRes.coupon) {
      fareRes.coupon.usage_count += 1;
    }

    const assignedDriver = store.drivers.find((d) => d.vehicle_id === vehicle.vehicle_id && d.available);
    const rideId = `RID-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const paymentId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const nowIso = utcNowIso();

    const payment: PaymentRecord = {
      payment_id: paymentId,
      ride_id: rideId,
      user_id: user.user_id,
      amount: fareRes.breakdown.total_fare,
      currency: 'USD',
      method: 'pay_later_or_cash',
      status: PAYMENT_GATEWAY_ENABLED ? 'Pending Verification' : 'Unpaid',
      gateway: PAYMENT_GATEWAY_ENABLED ? 'external_provider' : 'unconfigured_demo',
      created_at: nowIso,
      updated_at: nowIso,
    };

    const ride: RideBookingRecord = {
      ride_id: rideId,
      user_id: user.user_id,
      user_name: user.name,
      driver_id: assignedDriver?.driver_id || '',
      vehicle_id: vehicle.vehicle_id,
      vehicle_name: vehicle.name,
      vehicle_category: vehicle.category,
      vehicle_registration: vehicle.registration_number,
      pickup_lat: pickup.lat,
      pickup_lng: pickup.lng,
      pickup_address: pickupAddress || `${pickup.lat.toFixed(4)}, ${pickup.lng.toFixed(4)}`,
      drop_lat: drop.lat,
      drop_lng: drop.lng,
      drop_address: dropAddress || `${drop.lat.toFixed(4)}, ${drop.lng.toFixed(4)}`,
      distance_km: distKm,
      estimated_duration_min: durMin,
      travel_mode: travelMode,
      fare_breakdown: fareRes.breakdown,
      total_fare: fareRes.breakdown.total_fare,
      status: assignedDriver ? 'Driver Assigned' : 'Confirmed',
      payment_status: payment.status,
      payment_id: paymentId,
      is_demo_vehicle: vehicle.is_demo,
      created_at: nowIso,
      updated_at: nowIso,
    };

    if (!vehicle.is_demo) {
      vehicle.available = false;
    }

    store.payments.unshift(payment);
    store.ride_bookings.unshift(ride);
    const notification = recordNotification(
      store,
      assignedDriver ? 'driver_assigned' : 'ride_confirmed',
      `Ride ${rideId} ${ride.status}`,
      `${vehicle.name} booked from ${ride.pickup_address} to ${ride.drop_address} ($${ride.total_fare}). Payment status: ${payment.status}.`,
      rideId,
      user.user_id
    );
    writeStore(store);

    res.status(201).json({ ride: enrichRide(ride, store), payment, notification });
  });

  app.get('/api/rides', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const list =
      user.role === 'admin'
        ? store.ride_bookings
        : store.ride_bookings.filter((r) => r.user_id === user.user_id);
    const sorted = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ rides: sorted.map((r) => enrichRide(r, store)) });
  });

  app.get('/api/rides/:rideId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const ride = store.ride_bookings.find((r) => r.ride_id === req.params.rideId);
    if (!ride) {
      res.status(404).json({ error: 'Ride booking not found.' });
      return;
    }
    const driver = store.drivers.find((d) => d.user_id === user.user_id);
    const authorized =
      user.role === 'admin' || ride.user_id === user.user_id || (driver && ride.driver_id === driver.driver_id);
    if (!authorized) {
      res.status(403).json({ error: 'You are not authorized to view this ride.' });
      return;
    }
    res.json({ ride: enrichRide(ride, store) });
  });

  // Cancel eligible ride booking
  app.delete('/api/rides/:rideId', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const ride = store.ride_bookings.find((r) => r.ride_id === req.params.rideId);
    if (!ride) {
      res.status(404).json({ error: 'Ride booking not found.' });
      return;
    }
    if (ride.user_id !== user.user_id && user.role !== 'admin') {
      res.status(403).json({ error: 'You can only cancel your own rides.' });
      return;
    }
    if (ride.status === 'Completed' || ride.status === 'Cancelled') {
      res.status(400).json({ error: `Ride cannot be cancelled once ${ride.status}.` });
      return;
    }
    ride.status = 'Cancelled';
    ride.updated_at = utcNowIso();
    const veh = store.vehicles.find((v) => v.vehicle_id === ride.vehicle_id);
    if (veh) veh.available = true;
    const pay = store.payments.find((p) => p.payment_id === ride.payment_id);
    if (pay && pay.status === 'Authorized') pay.status = 'Refunded';
    recordNotification(
      store,
      'ride_cancelled',
      `Ride ${ride.ride_id} Cancelled`,
      `Ride booking ${ride.ride_id} has been cancelled and the vehicle released.`,
      ride.ride_id,
      ride.user_id
    );
    writeStore(store);
    const enriched = enrichRide(ride, store);
    broadcastRideEvent(ride.ride_id, { type: 'status', ride: enriched });
    res.json({ ride: enriched });
  });

  // Authenticated SSE stream for live driver tracking (strictly customer, assigned driver, or admin)
  app.get('/api/rides/:rideId/stream', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const ride = store.ride_bookings.find((r) => r.ride_id === req.params.rideId);
    if (!ride) {
      res.status(404).json({ error: 'Ride booking not found.' });
      return;
    }
    const driver = store.drivers.find((d) => d.user_id === user.user_id);
    const authorized =
      user.role === 'admin' || ride.user_id === user.user_id || (driver && ride.driver_id === driver.driver_id);
    if (!authorized) {
      res.status(403).json({ error: 'Not authorized to track this ride.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const set = rideListeners.get(ride.ride_id) || new Set<Response>();
    set.add(res);
    rideListeners.set(ride.ride_id, set);

    // Send initial authoritative snapshot
    res.write(`data: ${JSON.stringify({ type: 'snapshot', ride: enrichRide(ride, store) })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      const listeners = rideListeners.get(ride.ride_id);
      if (listeners) {
        listeners.delete(res);
        if (listeners.size === 0) rideListeners.delete(ride.ride_id);
      }
    });
  });

  // Driver Registration & Portal APIs
  app.post('/api/driver/register', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const phone = String(req.body?.phone ?? '').trim();
    const password = String(req.body?.password ?? '');
    const licenseNumber = String(req.body?.license_number ?? '').trim().toUpperCase().slice(0, 40);
    const vehicleName = String(req.body?.vehicle_name ?? '').trim().slice(0, 80);
    const registrationNumber = String(req.body?.registration_number ?? '').trim().toUpperCase().slice(0, 30);
    const rawCat = String(req.body?.category ?? 'car').toLowerCase() as VehicleCategory;
    const category = ALLOWED_VEHICLE_CATEGORIES.has(rawCat) ? rawCat : 'car';
    const capacity = Math.max(1, Math.min(12, Math.trunc(Number(req.body?.capacity) || 4)));

    if (name.length < 2 || !EMAIL_RE.test(email) || password.length < 8) {
      res.status(400).json({ error: 'Name, valid email, and password (min 8 chars) are required.' });
      return;
    }
    if (licenseNumber.length < 4 || vehicleName.length < 2 || registrationNumber.length < 3) {
      res.status(400).json({ error: 'Driver license, vehicle name, and registration number are required.' });
      return;
    }

    const store = readStore();
    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const nowIso = utcNowIso();
    const userId = `drv-u-${crypto.randomBytes(5).toString('hex')}`;
    const driverId = `drv-${crypto.randomBytes(5).toString('hex')}`;
    const vehicleId = `veh-${crypto.randomBytes(5).toString('hex')}`;

    const rateDefaults: Record<VehicleCategory, { base: number; km: number; min: number }> = {
      bike: { base: 1.8, km: 0.65, min: 0.12 },
      auto: { base: 2.2, km: 0.85, min: 0.15 },
      car: { base: 4.5, km: 1.4, min: 0.25 },
      taxi: { base: 4.0, km: 1.55, min: 0.28 },
      cab: { base: 6.5, km: 1.95, min: 0.35 },
      suv: { base: 8.0, km: 2.2, min: 0.4 },
    };

    const user: UserRecord = {
      user_id: userId,
      name,
      email,
      password_hash: hashPassword(password),
      phone,
      bio: '',
      home_city: '',
      avatar_url: '',
      role: 'driver',
      created_at: nowIso,
    };

    const vehicle: VehicleRecord = {
      vehicle_id: vehicleId,
      driver_id: driverId,
      category,
      name: vehicleName,
      registration_number: registrationNumber,
      capacity,
      base_fare: rateDefaults[category].base,
      per_km_rate: rateDefaults[category].km,
      per_min_rate: rateDefaults[category].min,
      available: true,
      is_demo: false,
      created_at: nowIso,
    };

    const driver: DriverRecord = {
      driver_id: driverId,
      user_id: userId,
      name,
      email,
      phone,
      license_number: licenseNumber,
      vehicle_id: vehicleId,
      available: true,
      verified: false,
      rating: 5.0,
      total_trips: 0,
      created_at: nowIso,
    };

    store.users.push(user);
    store.vehicles.push(vehicle);
    store.drivers.push(driver);
    writeStore(store);

    const token = createSession(user.user_id);
    res.status(201).json({ user: safeUser(user), driver: { ...driver, vehicle }, token });
  });

  app.get('/api/driver/me', requireDriver, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const driver = store.drivers.find((d) => d.user_id === user.user_id) || null;
    const vehicle = driver ? store.vehicles.find((v) => v.vehicle_id === driver.vehicle_id) || null : null;
    const location = vehicle ? store.vehicle_locations.find((l) => l.vehicle_id === vehicle.vehicle_id) || null : null;
    const assignedRides = driver
      ? store.ride_bookings
          .filter((r) => r.driver_id === driver.driver_id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((r) => enrichRide(r, store))
      : [];
    const openRequests = driver
      ? store.ride_bookings
          .filter(
            (r) =>
              !r.driver_id &&
              (r.status === 'Pending' || r.status === 'Confirmed') &&
              (r.vehicle_category === vehicle?.category || r.is_demo_vehicle)
          )
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((r) => enrichRide(r, store))
      : [];

    res.json({ driver: driver ? { ...driver, vehicle } : null, location, assigned_rides: assignedRides, open_requests: openRequests });
  });

  app.put('/api/driver/availability', requireDriver, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const driver = store.drivers.find((d) => d.user_id === user.user_id);
    if (!driver) {
      res.status(404).json({ error: 'Driver profile not found.' });
      return;
    }
    const available = Boolean(req.body?.available);
    driver.available = available;
    const vehicle = store.vehicles.find((v) => v.vehicle_id === driver.vehicle_id);
    if (vehicle) vehicle.available = available;
    writeStore(store);
    res.json({ driver: { ...driver, vehicle } });
  });

  // Efficient latest-location GPS upsert (never grows booking records unboundedly)
  app.put('/api/driver/location', requireDriver, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const coord = parseCoord(req.body?.lat, req.body?.lng);
    if (!coord) {
      res.status(400).json({ error: 'Valid GPS coordinates (lat, lng) are required.' });
      return;
    }
    const store = readStore();
    const driver = store.drivers.find((d) => d.user_id === user.user_id);
    if (!driver) {
      res.status(404).json({ error: 'Driver profile not found.' });
      return;
    }
    const heading = Number.isFinite(Number(req.body?.heading)) ? Number(req.body.heading) : undefined;
    const accuracy = Number.isFinite(Number(req.body?.accuracy_m)) ? Number(req.body.accuracy_m) : undefined;
    const speed = Number.isFinite(Number(req.body?.speed_kmh)) ? Number(req.body.speed_kmh) : undefined;

    const record: VehicleLocationRecord = {
      vehicle_id: driver.vehicle_id,
      driver_id: driver.driver_id,
      lat: coord.lat,
      lng: coord.lng,
      heading,
      accuracy_m: accuracy,
      speed_kmh: speed,
      source: 'driver_gps',
      updated_at: utcNowIso(),
    };

    const existingIdx = store.vehicle_locations.findIndex((l) => l.vehicle_id === driver.vehicle_id);
    if (existingIdx >= 0) store.vehicle_locations[existingIdx] = record;
    else store.vehicle_locations.push(record);
    writeStore(store);

    // Push live coordinates to authorized listeners on this driver's active rides
    for (const r of store.ride_bookings) {
      if (r.driver_id === driver.driver_id && !['Completed', 'Cancelled'].includes(r.status)) {
        broadcastRideEvent(r.ride_id, { type: 'location', ride_id: r.ride_id, location: record });
      }
    }

    res.json({ location: record });
  });

  app.post('/api/driver/rides/:rideId/action', requireDriver, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const action = String(req.body?.action ?? '').trim().toLowerCase();
    const store = readStore();
    const driver = store.drivers.find((d) => d.user_id === user.user_id);
    if (!driver) {
      res.status(404).json({ error: 'Driver profile not found.' });
      return;
    }
    const ride = store.ride_bookings.find((r) => r.ride_id === req.params.rideId);
    if (!ride) {
      res.status(404).json({ error: 'Ride booking not found.' });
      return;
    }

    if (action === 'accept') {
      if (ride.driver_id && ride.driver_id !== driver.driver_id) {
        res.status(409).json({ error: 'Another driver has already accepted this ride.' });
        return;
      }
      ride.driver_id = driver.driver_id;
      ride.vehicle_id = driver.vehicle_id;
      const veh = store.vehicles.find((v) => v.vehicle_id === driver.vehicle_id);
      if (veh) {
        ride.vehicle_name = veh.name;
        ride.vehicle_registration = veh.registration_number;
        ride.is_demo_vehicle = false;
        veh.available = false;
      }
      ride.status = 'Driver Assigned';
    } else if (action === 'reject') {
      if (ride.driver_id === driver.driver_id) {
        ride.driver_id = '';
        ride.status = 'Confirmed';
      }
    } else {
      if (ride.driver_id !== driver.driver_id) {
        res.status(403).json({ error: 'You are not the assigned driver for this ride.' });
        return;
      }
      if (action === 'arriving') ride.status = 'Driver Arriving';
      else if (action === 'start') ride.status = 'Trip Started';
      else if (action === 'complete') {
        ride.status = 'Completed';
        driver.total_trips += 1;
        const veh = store.vehicles.find((v) => v.vehicle_id === driver.vehicle_id);
        if (veh) veh.available = true;
      } else {
        res.status(400).json({ error: 'Invalid driver action.' });
        return;
      }
    }

    ride.updated_at = utcNowIso();
    recordNotification(
      store,
      `ride_${action}`,
      `Ride ${ride.ride_id}: ${ride.status}`,
      `Driver ${driver.name} updated ride ${ride.ride_id} to ${ride.status}.`,
      ride.ride_id,
      ride.user_id
    );
    writeStore(store);

    const enriched = enrichRide(ride, store);
    broadcastRideEvent(ride.ride_id, { type: 'status', ride: enriched });
    res.json({ ride: enriched });
  });

  // Admin Fleet & Ride Management APIs
  app.post('/api/admin/vehicles', requireAdmin, (req, res) => {
    const name = String(req.body?.name ?? '').trim().slice(0, 80);
    const registrationNumber = String(req.body?.registration_number ?? '').trim().toUpperCase().slice(0, 30);
    const rawCat = String(req.body?.category ?? 'car').toLowerCase() as VehicleCategory;
    const category = ALLOWED_VEHICLE_CATEGORIES.has(rawCat) ? rawCat : 'car';
    const capacity = Math.max(1, Math.min(16, Math.trunc(Number(req.body?.capacity) || 4)));
    const baseFare = Math.max(0.5, Number(req.body?.base_fare) || 4.5);
    const perKmRate = Math.max(0.1, Number(req.body?.per_km_rate) || 1.4);
    const perMinRate = Math.max(0, Number(req.body?.per_min_rate) || 0.25);
    const isDemo = Boolean(req.body?.is_demo);

    if (name.length < 2 || registrationNumber.length < 3) {
      res.status(400).json({ error: 'Vehicle name and registration number are required.' });
      return;
    }

    const store = readStore();
    const vehicle: VehicleRecord = {
      vehicle_id: `veh-${crypto.randomBytes(5).toString('hex')}`,
      category,
      name,
      registration_number: registrationNumber,
      capacity,
      base_fare: Math.round(baseFare * 100) / 100,
      per_km_rate: Math.round(perKmRate * 100) / 100,
      per_min_rate: Math.round(perMinRate * 100) / 100,
      available: true,
      is_demo: isDemo,
      created_at: utcNowIso(),
    };
    store.vehicles.push(vehicle);
    writeStore(store);
    res.status(201).json({ vehicle });
  });

  app.put('/api/admin/vehicles/:vehicleId', requireAdmin, (req, res) => {
    const store = readStore();
    const veh = store.vehicles.find((v) => v.vehicle_id === req.params.vehicleId);
    if (!veh) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    if (req.body?.available !== undefined) veh.available = Boolean(req.body.available);
    if (req.body?.base_fare !== undefined && Number.isFinite(Number(req.body.base_fare))) {
      veh.base_fare = Math.max(0.5, Number(req.body.base_fare));
    }
    if (req.body?.per_km_rate !== undefined && Number.isFinite(Number(req.body.per_km_rate))) {
      veh.per_km_rate = Math.max(0.1, Number(req.body.per_km_rate));
    }
    writeStore(store);
    res.json({ vehicle: veh });
  });

  app.delete('/api/admin/vehicles/:vehicleId', requireAdmin, (req, res) => {
    const store = readStore();
    const before = store.vehicles.length;
    store.vehicles = store.vehicles.filter((v) => v.vehicle_id !== req.params.vehicleId);
    if (store.vehicles.length === before) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    store.vehicle_locations = store.vehicle_locations.filter((l) => l.vehicle_id !== req.params.vehicleId);
    writeStore(store);
    res.json({ message: 'Vehicle deleted.' });
  });

  app.put('/api/admin/drivers/:driverId', requireAdmin, (req, res) => {
    const store = readStore();
    const drv = store.drivers.find((d) => d.driver_id === req.params.driverId);
    if (!drv) {
      res.status(404).json({ error: 'Driver not found.' });
      return;
    }
    if (req.body?.verified !== undefined) drv.verified = Boolean(req.body.verified);
    if (req.body?.available !== undefined) drv.available = Boolean(req.body.available);
    writeStore(store);
    res.json({ driver: drv });
  });

  app.put('/api/admin/rides/:rideId', requireAdmin, (req, res) => {
    const store = readStore();
    const ride = store.ride_bookings.find((r) => r.ride_id === req.params.rideId);
    if (!ride) {
      res.status(404).json({ error: 'Ride not found.' });
      return;
    }
    if (req.body?.status && ALLOWED_RIDE_STATUSES.has(req.body.status)) {
      ride.status = req.body.status;
    }
    if (req.body?.payment_status && ALLOWED_PAYMENT_STATUSES.has(req.body.payment_status)) {
      ride.payment_status = req.body.payment_status;
      const pay = store.payments.find((p) => p.payment_id === ride.payment_id);
      if (pay) {
        pay.status = req.body.payment_status;
        pay.updated_at = utcNowIso();
      }
    }
    if (req.body?.driver_id !== undefined) {
      const drvId = String(req.body.driver_id).trim();
      if (!drvId) {
        ride.driver_id = '';
      } else {
        const drv = store.drivers.find((d) => d.driver_id === drvId);
        if (drv) {
          ride.driver_id = drv.driver_id;
          if (ride.status === 'Pending' || ride.status === 'Confirmed') ride.status = 'Driver Assigned';
        }
      }
    }
    ride.updated_at = utcNowIso();
    writeStore(store);
    const enriched = enrichRide(ride, store);
    broadcastRideEvent(ride.ride_id, { type: 'status', ride: enriched });
    res.json({ ride: enriched });
  });

  // AI Travel Concierge Chatbot (Gemini Interactions API with grounded rule-based fallback)
  app.post('/api/chat', async (req, res) => {
    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'Please provide at least one chat message.' });
      return;
    }

    const sanitized = rawMessages
      .slice(-12)
      .map((m) => ({
        role: m?.role === 'assistant' ? 'assistant' : 'user',
        text: String(m?.text ?? '').trim().slice(0, 2000),
      }))
      .filter((m) => m.text.length > 0);

    if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
      res.status(400).json({ error: 'The latest message must be a non-empty user prompt.' });
      return;
    }

    const store = readStore();
    const latestText = sanitized[sanitized.length - 1].text;

    if (!process.env.GEMINI_API_KEY) {
      res.json({ reply: buildRuleBasedReply(latestText, store), mode: 'rule-based' });
      return;
    }

    const destSummary = store.destinations
      .map((d) => `- ${d.name} (${d.country}, ${d.destination_type || 'Explore'}): est. $${d.estimated_budget}, best season ${d.best_season}. Highlights: ${d.highlights.join(', ')}`)
      .join('\n');
    const pkgSummary = store.packages
      .map((p) => `- ${p.title}: $${p.price}/guest, ${p.duration_label}, ${p.availability} seats left. Inclusions: ${p.inclusions.join(', ')}`)
      .join('\n');
    const couponSummary = store.coupons
      .filter((c) => c.active && (!c.expiry_date || c.expiry_date >= todayDateStr()))
      .map((c) => `- ${c.code}: ${c.title} (min $${c.min_spend}, expires ${c.expiry_date})`)
      .join('\n');

    const systemInstruction = [
      'You are the friendly, knowledgeable TravelGo AI travel assistant.',
      'Help travellers compare destinations, suggest itineraries, estimate budgets, explain booking/cancellation procedures, share active coupon codes, and help navigate the TravelGo website (Home, Destinations, Packages, Map, Offers, Itinerary, My Bookings, Profile).',
      'Never fabricate real-time flight schedules, live weather, or prices not in the catalog below.',
      'Be concise, warm, and well-structured using short paragraphs or bullet points.',
      'Destinations:',
      destSummary,
      'Travel Packages:',
      pkgSummary,
      'Active Coupons:',
      couponSummary || '- None currently active',
    ].join('\n');

    const interactionInput =
      sanitized.length === 1
        ? latestText
        : sanitized.map((m) =>
            m.role === 'user'
              ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.text }] }
              : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.text }] }
          );

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    try {
      const stream = await geminiClient.interactions.create({
        model: 'gemini-helium',
        input: interactionInput,
        system_instruction: systemInstruction,
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
        }
      }
      res.write('data: [DONE]\n\n');
      res.end();
    } catch (err) {
      console.error('Gemini chat error (falling back to rule-based catalog reply):', err);
      const fallback = buildRuleBasedReply(latestText, store);
      res.write(`data: ${JSON.stringify({ delta: fallback, mode: 'rule-based' })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    }
  });

  // ---------------------------------------------------------------------------
  // Unified Transport (Flights, Trains, Buses), Seat Selection & Hotels APIs
  // ---------------------------------------------------------------------------
  app.get('/api/transport', (req, res) => {
    const store = readStore();
    const mode = String(req.query.mode ?? '').trim().toLowerCase();
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const origin = String(req.query.origin ?? '').trim().toLowerCase();
    const destination = String(req.query.destination ?? '').trim().toLowerCase();
    const travelClass = String(req.query.travel_class ?? '').trim().toLowerCase();
    const maxPrice = Number(req.query.max_price ?? 0);
    const sortBy = String(req.query.sort ?? 'price_asc').trim().toLowerCase();

    if (mode && mode !== 'all' && !['flight', 'train', 'bus'].includes(mode)) {
      res.status(400).json({ error: 'Mode must be all, flight, train, or bus.' });
      return;
    }

    let items = store.transport.map(enrichTransport);
    if (mode && mode !== 'all') items = items.filter((t) => t.mode === mode);
    if (q) {
      items = items.filter(
        (t) =>
          t.origin.toLowerCase().includes(q) ||
          t.destination.toLowerCase().includes(q) ||
          t.provider.toLowerCase().includes(q) ||
          t.service_code.toLowerCase().includes(q) ||
          t.travel_class.toLowerCase().includes(q)
      );
    }
    if (origin) {
      items = items.filter((t) => t.origin.toLowerCase().includes(origin) || t.provider.toLowerCase().includes(origin));
    }
    if (destination) {
      items = items.filter(
        (t) => t.destination.toLowerCase().includes(destination) || t.provider.toLowerCase().includes(destination)
      );
    }
    if (travelClass && travelClass !== 'all') {
      items = items.filter((t) => t.travel_class.toLowerCase().includes(travelClass));
    }
    if (Number.isFinite(maxPrice) && maxPrice > 0) {
      items = items.filter((t) => t.price <= maxPrice);
    }

    if (sortBy === 'price_desc') items.sort((a, b) => b.price - a.price);
    else if (sortBy === 'departure_asc') items.sort((a, b) => a.departure_time.localeCompare(b.departure_time));
    else if (sortBy === 'duration_asc') items.sort((a, b) => a.duration_minutes - b.duration_minutes);
    else if (sortBy === 'rating_desc') items.sort((a, b) => b.rating - a.rating);
    else items.sort((a, b) => a.price - b.price);

    res.json({ listings: items });
  });

  app.get('/api/transport/:listingId', (req, res) => {
    const store = readStore();
    const found = store.transport.find((t) => t.listing_id === req.params.listingId);
    if (!found) {
      res.status(404).json({ error: 'Transport service not found.' });
      return;
    }
    res.json({ listing: enrichTransport(found) });
  });

  app.post('/api/transport/bookings', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const listingId = String(req.body?.listing_id ?? '').trim();
    const travelDate = isValidDate(req.body?.travel_date);
    const rawSeats = Array.isArray(req.body?.seats) ? req.body.seats : [];
    const travellerName = String(req.body?.traveller_name ?? user.name).trim();
    const travellerEmail = String(req.body?.traveller_email ?? user.email).trim().toLowerCase();
    const travellerPhone = String(req.body?.traveller_phone ?? user.phone).trim();
    const couponCode = String(req.body?.coupon_code ?? '').trim().toUpperCase();
    const specialRequests = String(req.body?.special_requests ?? '').trim().slice(0, 500);

    const listing = store.transport.find((t) => t.listing_id === listingId);
    if (!listing) {
      res.status(404).json({ error: 'Selected transport service was not found.' });
      return;
    }
    if (!travelDate) {
      res.status(400).json({ error: 'Please select a valid departure date (YYYY-MM-DD).' });
      return;
    }
    if (rawSeats.length < 1 || rawSeats.length > 8) {
      res.status(400).json({ error: 'Please select between 1 and 8 seats.' });
      return;
    }
    if (!travellerName || !EMAIL_RE.test(travellerEmail)) {
      res.status(400).json({ error: 'Valid lead traveller name and email are required.' });
      return;
    }

    const validCodes = new Set(computeSeatCodes(listing));
    const seats: string[] = Array.from(
      new Set<string>(rawSeats.map((s: unknown) => String(s ?? '').trim().toUpperCase()).filter(Boolean))
    ).sort();
    const invalid = seats.filter((s) => !validCodes.has(s));
    if (invalid.length > 0) {
      res.status(400).json({ error: `Invalid seat selection: ${invalid.join(', ')}.` });
      return;
    }
    const alreadyBooked = new Set(listing.booked_seats || []);
    const conflicts = seats.filter((s) => alreadyBooked.has(s));
    if (conflicts.length > 0) {
      res.status(409).json({ error: `Seat(s) already booked: ${conflicts.join(', ')}. Please choose different seats.` });
      return;
    }

    const subtotal = Number((listing.price * seats.length).toFixed(2));
    let discount = 0;
    let appliedCoupon = '';
    if (couponCode) {
      const check = evaluateCoupon(store, couponCode, subtotal);
      if (check.error || !check.coupon) {
        res.status(400).json({ error: check.error || 'Invalid coupon code.' });
        return;
      }
      discount = check.discount;
      appliedCoupon = check.coupon.code;
      check.coupon.usage_count = (check.coupon.usage_count || 0) + 1;
    }

    const totalPrice = Number(Math.max(0, subtotal - discount).toFixed(2));
    const routeLabel = `${listing.origin} → ${listing.destination}`;
    const booking: BookingRecord = {
      booking_id: `TRV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      user_id: user.user_id,
      booking_type: listing.mode,
      package_id: '',
      destination_id: '',
      listing_id: listing.listing_id,
      provider: listing.provider,
      service_code: listing.service_code,
      origin: listing.origin,
      destination: listing.destination,
      route_label: routeLabel,
      departure_time: listing.departure_time,
      arrival_time: listing.arrival_time,
      duration_label: listing.duration_label,
      travel_class: listing.travel_class,
      selected_seats: seats,
      package_title: `${listing.provider} ${listing.service_code} (${routeLabel})`,
      destination_name: routeLabel,
      traveller_name: travellerName,
      traveller_email: travellerEmail,
      traveller_phone: travellerPhone,
      travel_date: travelDate,
      number_of_travellers: seats.length,
      unit_price: listing.price,
      subtotal,
      discount_amount: discount,
      coupon_code: appliedCoupon,
      total_price: totalPrice,
      special_requests: specialRequests,
      booking_status: 'Confirmed',
      created_at: utcNowIso(),
    };

    listing.booked_seats = Array.from(new Set([...alreadyBooked, ...seats])).sort();
    store.bookings.unshift(booking);
    const notification = recordNotification(
      store,
      'booking_confirmed',
      `TravelGo ${listing.mode.charAt(0).toUpperCase() + listing.mode.slice(1)} Confirmed: ${booking.booking_id}`,
      `${listing.provider} (${routeLabel}) on ${travelDate}. Seats: ${seats.join(', ')}. Total: $${totalPrice.toFixed(2)}.`,
      booking.booking_id,
      user.user_id
    );
    writeStore(store);

    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    const pkgMap = new Map(store.packages.map((p) => [p.package_id, p]));
    res.status(201).json({ booking: enrichBooking(booking, pkgMap, destMap), notification });
  });

  app.get('/api/hotels', (req, res) => {
    const store = readStore();
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const city = String(req.query.city ?? '').trim().toLowerCase();
    const roomType = String(req.query.room_type ?? '').trim().toLowerCase();
    const minStars = Number(req.query.min_stars ?? 0);
    const minRating = Number(req.query.min_rating ?? 0);
    const maxPrice = Number(req.query.max_price ?? 0);
    const sortBy = String(req.query.sort ?? 'rating_desc').trim().toLowerCase();
    const rawAmenities = String(req.query.amenities ?? '').trim();
    const reqAmenities = rawAmenities
      ? rawAmenities
          .split(',')
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean)
      : [];

    let items = [...store.hotels];
    if (q) {
      items = items.filter(
        (h) =>
          h.name.toLowerCase().includes(q) ||
          h.city.toLowerCase().includes(q) ||
          h.country.toLowerCase().includes(q) ||
          h.description.toLowerCase().includes(q)
      );
    }
    if (city && city !== 'all') items = items.filter((h) => h.city.toLowerCase() === city);
    if (Number.isFinite(minStars) && minStars > 0) items = items.filter((h) => h.stars >= minStars);
    if (Number.isFinite(minRating) && minRating > 0) items = items.filter((h) => h.rating >= minRating);
    if (Number.isFinite(maxPrice) && maxPrice > 0) items = items.filter((h) => h.price_per_night <= maxPrice);
    if (roomType && roomType !== 'all') {
      items = items.filter((h) => h.room_types.some((r) => r.name.toLowerCase().includes(roomType)));
    }
    if (reqAmenities.length > 0) {
      items = items.filter((h) => {
        const lower = h.amenities.map((a) => a.toLowerCase());
        return reqAmenities.every((reqAm) => lower.includes(reqAm));
      });
    }

    if (sortBy === 'price_asc') items.sort((a, b) => a.price_per_night - b.price_per_night);
    else if (sortBy === 'price_desc') items.sort((a, b) => b.price_per_night - a.price_per_night);
    else if (sortBy === 'stars_desc') items.sort((a, b) => b.stars - a.stars || b.rating - a.rating);
    else items.sort((a, b) => b.rating - a.rating);

    const cities = Array.from(new Set(store.hotels.map((h) => h.city))).sort();
    const amenities = Array.from(new Set(store.hotels.flatMap((h) => h.amenities))).sort();
    const roomTypes = Array.from(new Set(store.hotels.flatMap((h) => h.room_types.map((r) => r.name)))).sort();
    res.json({ hotels: items, cities, amenities, room_types: roomTypes });
  });

  app.get('/api/hotels/:hotelId', (req, res) => {
    const store = readStore();
    const found = store.hotels.find((h) => h.hotel_id === req.params.hotelId);
    if (!found) {
      res.status(404).json({ error: 'Hotel not found.' });
      return;
    }
    res.json({ hotel: found });
  });

  app.post('/api/hotels/bookings', requireAuth, (req, res) => {
    const user = (req as Request & { user: UserRecord }).user;
    const store = readStore();
    const hotelId = String(req.body?.hotel_id ?? '').trim();
    const checkIn = isValidDate(req.body?.check_in);
    const checkOut = isValidDate(req.body?.check_out);
    const roomTypeName = String(req.body?.room_type ?? '').trim();
    const rooms = Number(req.body?.rooms ?? 1);
    const guests = Number(req.body?.guests ?? 2);
    const travellerName = String(req.body?.traveller_name ?? user.name).trim();
    const travellerEmail = String(req.body?.traveller_email ?? user.email).trim().toLowerCase();
    const travellerPhone = String(req.body?.traveller_phone ?? user.phone).trim();
    const couponCode = String(req.body?.coupon_code ?? '').trim().toUpperCase();
    const specialRequests = String(req.body?.special_requests ?? '').trim().slice(0, 500);

    const hotel = store.hotels.find((h) => h.hotel_id === hotelId);
    if (!hotel) {
      res.status(404).json({ error: 'Selected hotel was not found.' });
      return;
    }
    if (!checkIn || !checkOut) {
      res.status(400).json({ error: 'Valid check-in and check-out dates (YYYY-MM-DD) are required.' });
      return;
    }
    const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / (1000 * 60 * 60 * 24));
    if (nights < 1 || nights > 60) {
      res.status(400).json({ error: 'Check-out must be after check-in (1 to 60 nights).' });
      return;
    }
    if (!Number.isInteger(rooms) || rooms < 1 || rooms > 10) {
      res.status(400).json({ error: 'Rooms must be between 1 and 10.' });
      return;
    }
    if (!Number.isInteger(guests) || guests < 1 || guests > 20) {
      res.status(400).json({ error: 'Guests must be between 1 and 20.' });
      return;
    }
    if (rooms > hotel.available_rooms) {
      res.status(409).json({ error: `Only ${hotel.available_rooms} room(s) available.` });
      return;
    }
    if (!travellerName || !EMAIL_RE.test(travellerEmail)) {
      res.status(400).json({ error: 'Valid lead guest name and email are required.' });
      return;
    }

    const roomMatch = hotel.room_types.find((r) => r.name.toLowerCase() === roomTypeName.toLowerCase());
    if (!roomMatch) {
      res.status(400).json({ error: 'Please select a valid room type.' });
      return;
    }

    const subtotal = Number((roomMatch.price * nights * rooms).toFixed(2));
    let discount = 0;
    let appliedCoupon = '';
    if (couponCode) {
      const check = evaluateCoupon(store, couponCode, subtotal);
      if (check.error || !check.coupon) {
        res.status(400).json({ error: check.error || 'Invalid coupon code.' });
        return;
      }
      discount = check.discount;
      appliedCoupon = check.coupon.code;
      check.coupon.usage_count = (check.coupon.usage_count || 0) + 1;
    }

    const totalPrice = Number(Math.max(0, subtotal - discount).toFixed(2));
    const booking: BookingRecord = {
      booking_id: `TRV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      user_id: user.user_id,
      booking_type: 'hotel',
      package_id: '',
      destination_id: '',
      hotel_id: hotel.hotel_id,
      hotel_name: hotel.name,
      hotel_city: `${hotel.city}, ${hotel.country}`,
      hotel_image: hotel.image,
      room_type: roomMatch.name,
      check_in: checkIn,
      check_out: checkOut,
      nights,
      rooms,
      package_title: `${hotel.name} — ${roomMatch.name}`,
      destination_name: `${hotel.city}, ${hotel.country}`,
      traveller_name: travellerName,
      traveller_email: travellerEmail,
      traveller_phone: travellerPhone,
      travel_date: checkIn,
      number_of_travellers: guests,
      unit_price: roomMatch.price,
      subtotal,
      discount_amount: discount,
      coupon_code: appliedCoupon,
      total_price: totalPrice,
      special_requests: specialRequests,
      booking_status: 'Confirmed',
      created_at: utcNowIso(),
    };

    hotel.available_rooms -= rooms;
    store.bookings.unshift(booking);
    const notification = recordNotification(
      store,
      'booking_confirmed',
      `TravelGo Hotel Confirmed: ${booking.booking_id}`,
      `${hotel.name} (${roomMatch.name}) from ${checkIn} to ${checkOut} (${nights} nights, ${rooms} room(s)). Total: $${totalPrice.toFixed(2)}.`,
      booking.booking_id,
      user.user_id
    );
    writeStore(store);

    const destMap = new Map(store.destinations.map((d) => [d.destination_id, d]));
    const pkgMap = new Map(store.packages.map((p) => [p.package_id, p]));
    res.status(201).json({ booking: enrichBooking(booking, pkgMap, destMap), notification });
  });

  // Vite dev / static production serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TravelGo preview server running on http://localhost:${PORT} (JSON store: ${DEMO_DATA_PATH})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TravelGo server:', err);
  process.exit(1);
});
