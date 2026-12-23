export interface User {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  bio?: string;
  home_city?: string;
  avatar_url?: string;
  role: 'user' | 'driver' | 'admin';
  created_at: string;
}

export type VehicleCategory = 'car' | 'bike' | 'auto' | 'taxi' | 'cab' | 'suv';

export interface Vehicle {
  vehicle_id: string;
  driver_id?: string;
  driver_name?: string;
  driver_phone?: string;
  category: VehicleCategory;
  name: string;
  registration_number: string;
  capacity: number;
  base_fare: number;
  per_km_rate: number;
  per_min_rate: number;
  available: boolean;
  is_demo: boolean;
  lat?: number;
  lng?: number;
  heading?: number;
  location_updated_at?: string;
  distance_km?: number;
  eta_min?: number;
  estimated_fare?: number;
  created_at: string;
}

export interface VehicleLocation {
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

export interface DriverProfile {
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
  vehicle?: Vehicle | null;
}

export type RideStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Driver Assigned'
  | 'Driver Arriving'
  | 'Trip Started'
  | 'Completed'
  | 'Cancelled';

export type PaymentStatus = 'Unpaid' | 'Pending Verification' | 'Authorized' | 'Refunded';

export interface FareBreakdown {
  base_fare: number;
  distance_fare: number;
  time_fare: number;
  taxes_fees: number;
  discount_amount: number;
  total_fare: number;
  coupon_code?: string;
}

export interface RideBooking {
  ride_id: string;
  user_id: string;
  user_name: string;
  driver_id?: string;
  driver_name?: string;
  driver_phone?: string;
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
  driver_location?: VehicleLocation | null;
}

export interface PaymentRecord {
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

export interface SavedPlace {
  place_id: string;
  user_id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  category: 'home' | 'work' | 'hotel' | 'airport' | 'favorite';
  created_at: string;
}

export interface FoodPlace {
  place_id: string;
  name: string;
  category: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  open_now?: boolean;
  opening_hours?: string;
  phone?: string;
  photo_url?: string;
  distance_km?: number;
}

export interface RouteOption {
  mode: 'driving' | 'two_wheeler' | 'cycling' | 'walking' | 'transit';
  label: string;
  supported: boolean;
  distance_km?: number;
  duration_min?: number;
  estimated_fare?: number;
  recommended?: boolean;
  traffic_note: string;
  reason?: string;
}

export interface Destination {
  destination_id: string;
  name: string;
  country: string;
  region: string;
  destination_type?: string;
  latitude?: number;
  longitude?: number;
  description: string;
  image: string;
  highlights: string[];
  best_season: string;
  estimated_budget: number;
  average_rating?: number;
  review_count?: number;
  booking_count?: number;
  created_at: string;
}

export interface TravelPackage {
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
  destination_name?: string;
  destination_country?: string;
  destination_type?: string;
  destination_image?: string;
  booking_count?: number;
}

export interface TravellerDetail {
  name: string;
  age?: number;
  email?: string;
}

export type BookingStatus = 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled';

export type TransportMode = 'flight' | 'train' | 'bus';

export interface SeatLayout {
  rows: number;
  columns: string[];
  aisle_after: number;
}

export interface TransportListing {
  listing_id: string;
  mode: TransportMode;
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
  seat_layout: SeatLayout;
  booked_seats: string[];
  total_seats: number;
  available_seats: number;
}

export interface HotelRoomType {
  name: string;
  price: number;
  capacity: number;
}

export interface HotelListing {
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
  room_types: HotelRoomType[];
}

export interface Booking {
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
  booking_status: BookingStatus;
  created_at: string;
}

export interface Coupon {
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

export interface Review {
  review_id: string;
  destination_id: string;
  destination_name?: string;
  user_id: string;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface ItineraryItem {
  item_id: string;
  day: number;
  time: string;
  activity: string;
  notes: string;
}

export interface Itinerary {
  itinerary_id: string;
  user_id: string;
  destination_id: string;
  destination_name?: string;
  title: string;
  start_date: string;
  days: number;
  items: ItineraryItem[];
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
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

export interface AppStatus {
  app: string;
  mode: 'local' | 'aws';
  configured_app_mode: 'local' | 'aws';
  aws_region: string;
  sns_configured: boolean;
  google_maps_configured?: boolean;
  payment_gateway_enabled?: boolean;
  admin_claimed: boolean;
  admin_code_configured: boolean;
  tables: {
    users: string;
    destinations: string;
    packages: string;
    bookings: string;
    drivers?: string;
    vehicles?: string;
    vehicle_locations?: string;
    ride_bookings?: string;
    payments?: string;
    saved_places?: string;
  };
}

export interface AdminDashboardData {
  stats: {
    total_users: number;
    total_drivers: number;
    total_vehicles: number;
    available_vehicles: number;
    total_destinations: number;
    total_packages: number;
    total_bookings: number;
    confirmed_bookings: number;
    cancelled_bookings: number;
    total_rides: number;
    active_rides: number;
    completed_rides: number;
    cancelled_rides: number;
    ride_revenue: number;
    total_revenue: number;
    active_coupons: number;
    total_reviews: number;
    average_rating: number;
  };
  revenue_by_destination: { name: string; revenue: number }[];
  monthly_bookings: { month: string; bookings: number; revenue: number }[];
  popular_destinations: { destination_id: string; name: string; bookings: number; reviews: number; avg_rating: number }[];
  most_booked_packages: { package_id: string; title: string; bookings: number; revenue: number }[];
  popular_routes: { route: string; rides: number; revenue: number }[];
  users: User[];
  drivers: DriverProfile[];
  vehicles: Vehicle[];
  rides: RideBooking[];
  notifications: NotificationItem[];
  mode: 'local' | 'aws';
  sns_configured: boolean;
}

export type PageRoute =
  | 'home'
  | 'hub'
  | 'destinations'
  | 'destination_details'
  | 'packages'
  | 'map'
  | 'offers'
  | 'itinerary'
  | 'booking'
  | 'my_bookings'
  | 'driver'
  | 'profile'
  | 'admin'
  | 'auth';
