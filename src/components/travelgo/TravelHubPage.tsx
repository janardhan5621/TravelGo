import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Bus, Compass, Plane, Search, Train, X } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import type { Booking, HotelListing, TransportListing, TransportMode, User } from '../../types.ts';
import { SafeImage } from './SafeImage.tsx';
import { BookingSummaryModal } from './BookingSummaryModal.tsx';

export type HubTab = 'all' | TransportMode | 'hotel';

interface TravelHubPageProps {
  initialTab?: HubTab;
  initialQuery?: string;
  initialMaxPrice?: string;
  user: User | null;
  onRequireAuth: () => void;
  onOpenMyBookings: () => void;
  onBookingCreated?: () => void;
}

export function TravelHubPage({
  initialTab = 'all',
  initialQuery = '',
  initialMaxPrice = '',
  user,
  onRequireAuth,
  onOpenMyBookings,
  onBookingCreated,
}: TravelHubPageProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);

  // Unified All-in-One filters
  const [allQuery, setAllQuery] = useState(initialQuery);
  const [allMaxPrice, setAllMaxPrice] = useState(initialMaxPrice);
  const [allTransport, setAllTransport] = useState<TransportListing[]>([]);
  const [allHotels, setAllHotels] = useState<HotelListing[]>([]);
  const [allLoading, setAllLoading] = useState(false);

  // Transport filters
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState(initialQuery);
  const [travelClass, setTravelClass] = useState('');
  const [tMaxPrice, setTMaxPrice] = useState(initialMaxPrice);
  const [tSort, setTSort] = useState('price_asc');
  const [listings, setListings] = useState<TransportListing[]>([]);
  const [tLoading, setTLoading] = useState(false);

  // Hotel filters
  const [hQuery, setHQuery] = useState(initialQuery);
  const [hCity, setHCity] = useState('all');
  const [hMaxPrice, setHMaxPrice] = useState(initialMaxPrice ? Number(initialMaxPrice) : 500);
  const [hMinStars, setHMinStars] = useState('');
  const [hRoomType, setHRoomType] = useState('all');
  const [hAmenities, setHAmenities] = useState<string[]>([]);
  const [hSort, setHSort] = useState('rating_desc');
  const [hotels, setHotels] = useState<HotelListing[]>([]);
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [amenityOptions, setAmenityOptions] = useState<string[]>([]);
  const [roomTypeOptions, setRoomTypeOptions] = useState<string[]>([]);
  const [hLoading, setHLoading] = useState(false);

  // Sync incoming navigation props when user searches again from HomePage or Header
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setAllQuery(initialQuery);
    setDestination(initialQuery);
    setHQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setAllMaxPrice(initialMaxPrice);
    setTMaxPrice(initialMaxPrice);
    setHMaxPrice(initialMaxPrice ? Math.min(500, Math.max(80, Number(initialMaxPrice) || 500)) : 500);
  }, [initialMaxPrice]);

  const [error, setError] = useState('');
  const [activeSeatListing, setActiveSeatListing] = useState<TransportListing | null>(null);
  const [activeHotel, setActiveHotel] = useState<HotelListing | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const fetchTransport = useCallback(async (mode: TransportMode) => {
    setTLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ mode, sort: tSort });
      if (origin.trim()) params.set('origin', origin.trim());
      if (destination.trim()) params.set('destination', destination.trim());
      if (travelClass.trim()) params.set('travel_class', travelClass.trim());
      if (tMaxPrice.trim()) params.set('max_price', tMaxPrice.trim());
      const res = await apiRequest<{ listings: TransportListing[] }>(`/api/transport?${params.toString()}`);
      setListings(res.listings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load transport schedules.');
    } finally {
      setTLoading(false);
    }
  }, [origin, destination, travelClass, tMaxPrice, tSort]);

  const fetchHotels = useCallback(async () => {
    setHLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ sort: hSort, max_price: String(hMaxPrice) });
      if (hQuery.trim()) params.set('q', hQuery.trim());
      if (hCity !== 'all') params.set('city', hCity);
      if (hMinStars) params.set('min_stars', hMinStars);
      if (hRoomType !== 'all') params.set('room_type', hRoomType);
      if (hAmenities.length > 0) params.set('amenities', hAmenities.join(','));
      const res = await apiRequest<{
        hotels: HotelListing[];
        cities: string[];
        amenities: string[];
        room_types: string[];
      }>(`/api/hotels?${params.toString()}`);
      setHotels(res.hotels);
      setCityOptions(res.cities || []);
      setAmenityOptions(res.amenities || []);
      setRoomTypeOptions(res.room_types || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load hotels.');
    } finally {
      setHLoading(false);
    }
  }, [hQuery, hCity, hMaxPrice, hMinStars, hRoomType, hAmenities, hSort]);

  const fetchAll = useCallback(async () => {
    setAllLoading(true);
    setError('');
    try {
      const tParams = new URLSearchParams({ mode: 'all', sort: 'price_asc' });
      const hParams = new URLSearchParams({ sort: 'rating_desc' });
      if (allQuery.trim()) {
        tParams.set('q', allQuery.trim());
        hParams.set('q', allQuery.trim());
      }
      if (allMaxPrice.trim()) {
        tParams.set('max_price', allMaxPrice.trim());
        hParams.set('max_price', allMaxPrice.trim());
      }
      const [tRes, hRes] = await Promise.all([
        apiRequest<{ listings: TransportListing[] }>(`/api/transport?${tParams.toString()}`),
        apiRequest<{
          hotels: HotelListing[];
          cities: string[];
          amenities: string[];
          room_types: string[];
        }>(`/api/hotels?${hParams.toString()}`),
      ]);
      setAllTransport(tRes.listings);
      setAllHotels(hRes.hotels);
      setCityOptions(hRes.cities || []);
      setAmenityOptions(hRes.amenities || []);
      setRoomTypeOptions(hRes.room_types || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load TravelGo listings.');
    } finally {
      setAllLoading(false);
    }
  }, [allQuery, allMaxPrice]);

  useEffect(() => {
    if (tab === 'all') void fetchAll();
    else if (tab === 'hotel') void fetchHotels();
    else void fetchTransport(tab);
  }, [tab, fetchAll, fetchHotels, fetchTransport]);

  const toggleAmenity = (am: string) => {
    setHAmenities((prev) => (prev.includes(am) ? prev.filter((item) => item !== am) : [...prev, am]));
  };

  const resetTransportFilters = () => {
    setOrigin('');
    setDestination('');
    setTravelClass('');
    setTMaxPrice('');
    setTSort('price_asc');
  };

  const resetHotelFilters = () => {
    setHQuery('');
    setHCity('all');
    setHMaxPrice(500);
    setHMinStars('');
    setHRoomType('all');
    setHAmenities([]);
    setHSort('rating_desc');
  };

  const tabs: { id: HubTab; label: string; icon: typeof Plane }[] = [
    { id: 'all', label: 'All-in-One', icon: Compass },
    { id: 'flight', label: 'Flights', icon: Plane },
    { id: 'train', label: 'Trains', icon: Train },
    { id: 'bus', label: 'Buses', icon: Bus },
    { id: 'hotel', label: 'Hotels', icon: Building2 },
  ];

  const groupedFlights = allTransport.filter((t) => t.mode === 'flight');
  const groupedTrains = allTransport.filter((t) => t.mode === 'train');
  const groupedBuses = allTransport.filter((t) => t.mode === 'bus');

  return (
    <section className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mb-1">
            All-in-One Travel Booking
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            Search and book flights, trains, buses, and hotels in one place — with seat selection, filters, and instant summaries.
          </p>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Booking categories"
        className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-[#122238] border border-[#A5E8F5]/20 mb-7"
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active ? 'bg-[#39A9DB] text-[#07192f]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mb-6 p-3.5 rounded-lg border border-rose-800 bg-rose-950/60 text-rose-200 text-sm">{error}</div>
      )}

      {/* ---------------- ALL-IN-ONE UNIFIED VIEW ---------------- */}
      {tab === 'all' && (
        <div className="space-y-8">
          <div className="tg-glass rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-end">
            <div className="sm:col-span-6">
              <label htmlFor="all-q" className="block text-xs font-medium text-[#A5E8F5]/80 mb-1">
                Search across Flights, Trains, Buses &amp; Hotels
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  id="all-q"
                  type="text"
                  value={allQuery}
                  onChange={(e) => setAllQuery(e.target.value)}
                  placeholder="Kyoto, Santorini, Zurich, Alleppey, Ubud..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                />
              </div>
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="all-max" className="block text-xs font-medium text-[#A5E8F5]/80 mb-1">
                Max price ($)
              </label>
              <input
                id="all-max"
                type="number"
                min="10"
                value={allMaxPrice}
                onChange={(e) => setAllMaxPrice(e.target.value)}
                placeholder="Any budget"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white tabular-nums"
              />
            </div>
            <div className="sm:col-span-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setAllQuery('');
                  setAllMaxPrice('');
                }}
                className="btn-3d-outline flex-1 px-3 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Reset
              </button>
              {user && (
                <button
                  type="button"
                  onClick={onOpenMyBookings}
                  className="btn-3d flex-1 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  My Bookings
                </button>
              )}
            </div>
          </div>

          {allLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 rounded-xl bg-slate-900/70 border border-slate-800" />
              ))}
            </div>
          ) : groupedFlights.length === 0 && groupedTrains.length === 0 && groupedBuses.length === 0 && allHotels.length === 0 ? (
            <div className="tg-glass rounded-xl p-12 text-center">
              <p className="text-slate-300 mb-4">No flights, trains, buses, or hotels match "{allQuery}".</p>
              <button
                type="button"
                onClick={() => {
                  setAllQuery('');
                  setAllMaxPrice('');
                }}
                className="btn-3d px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
              >
                Show Everything
              </button>
            </div>
          ) : (
            <>
              {(
                [
                  { mode: 'flight' as TransportMode, title: 'Flights', items: groupedFlights, Icon: Plane },
                  { mode: 'train' as TransportMode, title: 'Trains', items: groupedTrains, Icon: Train },
                  { mode: 'bus' as TransportMode, title: 'Buses', items: groupedBuses, Icon: Bus },
                ] as const
              )
                .filter((g) => g.items.length > 0)
                .map(({ mode, title, items, Icon }) => (
                  <div key={mode} className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="font-display text-xl font-bold text-white inline-flex items-center gap-2">
                        <Icon className="w-5 h-5 text-[#FF9F43]" />
                        <span>{title}</span>
                        <span className="text-sm font-mono font-normal text-[#A5E8F5]/75">({items.length})</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab(mode)}
                        className="text-xs font-semibold text-[#39A9DB] hover:text-[#A5E8F5] cursor-pointer"
                      >
                        Filter {title}
                      </button>
                    </div>
                    <div className="space-y-3">
                      {items.map((item) => (
                        <article
                          key={item.listing_id}
                          className="tg-glass rounded-xl p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center hover:border-[#A5E8F5]/45 transition-colors"
                        >
                          <div className="lg:col-span-4">
                            <div className="flex items-center gap-2 text-xs text-[#A5E8F5]/80 mb-0.5">
                              <span className="font-mono">{item.service_code}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.travel_class}</span>
                            </div>
                            <h3 className="text-base font-semibold text-white">{item.provider}</h3>
                          </div>
                          <div className="lg:col-span-4 flex items-center gap-3">
                            <div>
                              <div className="font-mono tabular-nums text-lg font-bold text-white">{item.departure_time}</div>
                              <div className="text-xs text-slate-400">{item.origin}</div>
                            </div>
                            <div className="flex-1 text-center">
                              <div className="text-[11px] text-[#A5E8F5] mb-1">{item.duration_label}</div>
                              <div className="h-px bg-gradient-to-r from-[#39A9DB]/40 via-[#FF9F43] to-[#39A9DB]/40" />
                            </div>
                            <div className="text-right">
                              <div className="font-mono tabular-nums text-lg font-bold text-white">{item.arrival_time}</div>
                              <div className="text-xs text-slate-400">{item.destination}</div>
                            </div>
                          </div>
                          <div className="lg:col-span-2 lg:text-right">
                            <div className="font-mono tabular-nums text-xl font-bold text-white">{formatCurrency(item.price)}</div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-400">
                              {item.available_seats} open
                            </div>
                          </div>
                          <div className="lg:col-span-2 flex lg:justify-end">
                            <button
                              type="button"
                              disabled={item.available_seats === 0}
                              onClick={() => setActiveSeatListing(item)}
                              className="btn-3d-sunset w-full lg:w-auto px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-40"
                            >
                              {item.available_seats > 0 ? 'Select Seats' : 'Sold Out'}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                ))}

              {allHotels.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-display text-xl font-bold text-white inline-flex items-center gap-2">
                      <Building2 className="w-5 h-5 text-[#FF9F43]" />
                      <span>Hotels</span>
                      <span className="text-sm font-mono font-normal text-[#A5E8F5]/75">({allHotels.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('hotel')}
                      className="text-xs font-semibold text-[#39A9DB] hover:text-[#A5E8F5] cursor-pointer"
                    >
                      Open Hotel Filters
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {allHotels.map((hotel) => (
                      <article
                        key={hotel.hotel_id}
                        className="tg-glass rounded-xl overflow-hidden flex flex-col hover:border-[#A5E8F5]/45 transition-colors"
                      >
                        <div className="h-40 bg-slate-900">
                          <SafeImage src={hotel.image} alt={hotel.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="p-4 flex flex-col flex-1">
                          <div className="text-xs text-[#A5E8F5]/80 mb-1">
                            {hotel.city}, {hotel.country} · {hotel.stars}-star · {hotel.rating.toFixed(1)}
                          </div>
                          <h3 className="text-base font-semibold text-white mb-1">{hotel.name}</h3>
                          <p className="text-xs text-slate-400 line-clamp-2 mb-3 flex-1">{hotel.amenities.join(' · ')}</p>
                          <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                            <div>
                              <span className="font-mono tabular-nums text-lg font-bold text-white">
                                {formatCurrency(hotel.price_per_night)}
                              </span>
                              <span className="text-[11px] text-slate-400"> / night</span>
                            </div>
                            <button
                              type="button"
                              disabled={hotel.available_rooms === 0}
                              onClick={() => setActiveHotel(hotel)}
                              className="btn-3d-sunset px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40"
                            >
                              {hotel.available_rooms > 0 ? 'Choose Room' : 'Full'}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ---------------- FLIGHTS, TRAINS & BUSES ---------------- */}
      {tab !== 'hotel' && tab !== 'all' && (
        <div>
          <div className="tg-glass rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 items-end mb-7">
            <div>
              <label htmlFor="hub-origin" className="block text-xs font-medium text-slate-400 mb-1">
                From
              </label>
              <input
                id="hub-origin"
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="Athens, Tokyo, Kochi..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              />
            </div>
            <div>
              <label htmlFor="hub-dest" className="block text-xs font-medium text-slate-400 mb-1">
                To
              </label>
              <input
                id="hub-dest"
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Santorini, Kyoto, Ubud..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              />
            </div>
            <div>
              <label htmlFor="hub-class" className="block text-xs font-medium text-slate-400 mb-1">
                Class
              </label>
              <input
                id="hub-class"
                type="text"
                value={travelClass}
                onChange={(e) => setTravelClass(e.target.value)}
                placeholder="Economy, First, AC..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              />
            </div>
            <div>
              <label htmlFor="hub-max-price" className="block text-xs font-medium text-slate-400 mb-1">
                Max price ($)
              </label>
              <input
                id="hub-max-price"
                type="number"
                min="10"
                value={tMaxPrice}
                onChange={(e) => setTMaxPrice(e.target.value)}
                placeholder="400"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="hub-sort" className="block text-xs font-medium text-slate-400 mb-1">
                Sort by
              </label>
              <select
                id="hub-sort"
                value={tSort}
                onChange={(e) => setTSort(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              >
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="departure_asc">Earliest Departure</option>
                <option value="duration_asc">Shortest Duration</option>
                <option value="rating_desc">Top Rated</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={resetTransportFilters}
                className="btn-3d-outline w-full px-3 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>

          {tLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-xl bg-slate-900/70 border border-slate-800" />
              ))}
            </div>
          ) : listings.length === 0 ? (
            <div className="tg-glass rounded-xl p-12 text-center">
              <p className="text-slate-300 mb-4">No {tab} routes match your current filters.</p>
              <button
                type="button"
                onClick={resetTransportFilters}
                className="btn-3d px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
              >
                Show All {tab.charAt(0).toUpperCase() + tab.slice(1)}s
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {listings.map((item) => (
                <article
                  key={item.listing_id}
                  className="tg-glass rounded-xl p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center hover:border-[#A5E8F5]/45 transition-colors"
                >
                  <div className="lg:col-span-4">
                    <div className="flex items-center gap-2 text-xs text-[#A5E8F5]/80 mb-1">
                      <span className="capitalize">{item.mode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.service_code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.travel_class}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-white">{item.provider}</h2>
                    <p className="text-xs text-slate-400 mt-1">{item.amenities.join(' · ')}</p>
                  </div>

                  <div className="lg:col-span-4 flex items-center gap-4">
                    <div>
                      <div className="font-mono tabular-nums text-xl font-bold text-white">{item.departure_time}</div>
                      <div className="text-xs text-slate-400">{item.origin}</div>
                    </div>
                    <div className="flex-1 text-center">
                      <div className="text-[11px] text-[#A5E8F5] mb-1">{item.duration_label}</div>
                      <div className="h-px bg-gradient-to-r from-[#39A9DB]/40 via-[#FF9F43] to-[#39A9DB]/40" />
                    </div>
                    <div className="text-right">
                      <div className="font-mono tabular-nums text-xl font-bold text-white">{item.arrival_time}</div>
                      <div className="text-xs text-slate-400">{item.destination}</div>
                    </div>
                  </div>

                  <div className="lg:col-span-2 lg:text-right">
                    <div className="font-mono tabular-nums text-2xl font-bold text-white">{formatCurrency(item.price)}</div>
                    <div className="text-xs font-mono tabular-nums text-slate-400">
                      {item.available_seats} / {item.total_seats} seats open
                    </div>
                  </div>

                  <div className="lg:col-span-2 flex lg:justify-end">
                    <button
                      type="button"
                      disabled={item.available_seats === 0}
                      onClick={() => setActiveSeatListing(item)}
                      className="btn-3d-sunset w-full lg:w-auto px-4 py-2.5 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
                    >
                      {item.available_seats > 0 ? 'Select Seats' : 'Sold Out'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------------- HOTELS WITH FULL FILTER SIDEBAR ---------------- */}
      {tab === 'hotel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <aside className="lg:col-span-3 tg-glass rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Filter Hotels</h2>
              <button
                type="button"
                onClick={resetHotelFilters}
                className="text-xs text-[#39A9DB] hover:underline cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div>
              <label htmlFor="htl-q" className="block text-xs font-medium text-slate-400 mb-1">
                Search hotel or city
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  id="htl-q"
                  type="text"
                  value={hQuery}
                  onChange={(e) => setHQuery(e.target.value)}
                  placeholder="Ryokan, villa, Kyoto..."
                  className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="htl-city" className="block text-xs font-medium text-slate-400 mb-1">
                City
              </label>
              <select
                id="htl-city"
                value={hCity}
                onChange={(e) => setHCity(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              >
                <option value="all">All cities</option>
                {cityOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="htl-price" className="text-slate-400">Max per night</label>
                <span className="font-mono tabular-nums text-[#A5E8F5] font-semibold">{formatCurrency(hMaxPrice)}</span>
              </div>
              <input
                id="htl-price"
                type="range"
                min={80}
                max={500}
                step={10}
                value={hMaxPrice}
                onChange={(e) => setHMaxPrice(Number(e.target.value))}
                className="w-full accent-[#39A9DB]"
              />
            </div>

            <div>
              <label htmlFor="htl-stars" className="block text-xs font-medium text-slate-400 mb-1">
                Minimum stars
              </label>
              <select
                id="htl-stars"
                value={hMinStars}
                onChange={(e) => setHMinStars(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              >
                <option value="">Any rating</option>
                <option value="3">3 stars &amp; up</option>
                <option value="4">4 stars &amp; up</option>
                <option value="5">5 stars only</option>
              </select>
            </div>

            <div>
              <label htmlFor="htl-room" className="block text-xs font-medium text-slate-400 mb-1">
                Room type
              </label>
              <select
                id="htl-room"
                value={hRoomType}
                onChange={(e) => setHRoomType(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              >
                <option value="all">All room types</option>
                {roomTypeOptions.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="htl-sort" className="block text-xs font-medium text-slate-400 mb-1">
                Sort by
              </label>
              <select
                id="htl-sort"
                value={hSort}
                onChange={(e) => setHSort(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              >
                <option value="rating_desc">Guest Rating: High to Low</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="stars_desc">Star Rating</option>
              </select>
            </div>

            <div className="pt-2 border-t border-slate-800">
              <span className="block text-xs font-medium text-slate-400 mb-2">Amenities</span>
              <div className="space-y-2">
                {amenityOptions.map((am) => (
                  <label key={am} className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hAmenities.includes(am)}
                      onChange={() => toggleAmenity(am)}
                      className="rounded accent-[#39A9DB]"
                    />
                    <span>{am}</span>
                  </label>
                ))}
              </div>
            </div>
          </aside>

          <div className="lg:col-span-9 space-y-5">
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              Showing {hotels.length} propert{hotels.length === 1 ? 'y' : 'ies'}
            </div>

            {hLoading ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div key={i} className="h-48 rounded-xl bg-slate-900/70 border border-slate-800" />
                ))}
              </div>
            ) : hotels.length === 0 ? (
              <div className="tg-glass rounded-xl p-12 text-center">
                <p className="text-slate-300 mb-4">No hotels match those filters.</p>
                <button
                  type="button"
                  onClick={resetHotelFilters}
                  className="btn-3d px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Reset Hotel Filters
                </button>
              </div>
            ) : (
              hotels.map((hotel) => (
                <article
                  key={hotel.hotel_id}
                  className="tg-glass rounded-xl overflow-hidden flex flex-col sm:flex-row hover:border-[#A5E8F5]/45 transition-colors"
                >
                  <div className="sm:w-64 h-48 sm:h-auto shrink-0 bg-slate-900">
                    <SafeImage src={hotel.image} alt={hotel.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-5 sm:p-6 flex flex-col flex-1">
                    <div className="flex items-center gap-2 text-xs text-[#A5E8F5]/80 mb-1">
                      <span>{hotel.city}, {hotel.country}</span>
                      <span aria-hidden="true">·</span>
                      <span>{hotel.stars}-star hotel</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{hotel.rating.toFixed(1)} / 5.0</span>
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-1.5">{hotel.name}</h3>
                    <p className="text-sm text-slate-300 mb-3">{hotel.description}</p>
                    <p className="text-xs text-slate-400 mb-4">{hotel.amenities.join(' · ')}</p>

                    <div className="mt-auto pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-mono tabular-nums text-2xl font-bold text-white">
                          {formatCurrency(hotel.price_per_night)}
                        </span>
                        <span className="text-xs text-slate-400 ml-1.5">
                          / night · {hotel.available_rooms} rooms left
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={hotel.available_rooms === 0}
                        onClick={() => setActiveHotel(hotel)}
                        className="btn-3d-sunset px-4 py-2 rounded-lg text-sm font-bold cursor-pointer disabled:opacity-40"
                      >
                        {hotel.available_rooms > 0 ? 'Choose Room' : 'Full'}
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {/* ---------------- SEAT SELECTION MODAL ---------------- */}
      {activeSeatListing && (
        <SeatSelectionModal
          listing={activeSeatListing}
          user={user}
          onClose={() => setActiveSeatListing(null)}
          onRequireAuth={onRequireAuth}
          onBooked={(booking) => {
            setActiveSeatListing(null);
            setConfirmedBooking(booking);
            void fetchTransport(activeSeatListing.mode);
            onBookingCreated?.();
          }}
        />
      )}

      {/* ---------------- HOTEL BOOKING MODAL ---------------- */}
      {activeHotel && (
        <HotelBookingModal
          hotel={activeHotel}
          user={user}
          onClose={() => setActiveHotel(null)}
          onRequireAuth={onRequireAuth}
          onBooked={(booking) => {
            setActiveHotel(null);
            setConfirmedBooking(booking);
            void fetchHotels();
            onBookingCreated?.();
          }}
        />
      )}

      {/* ---------------- INSTANT BOOKING SUMMARY MODAL ---------------- */}
      {confirmedBooking && (
        <BookingSummaryModal
          booking={confirmedBooking}
          onClose={() => setConfirmedBooking(null)}
          onOpenMyBookings={() => {
            setConfirmedBooking(null);
            onOpenMyBookings();
          }}
          onCancelled={() => {
            if (tab === 'all') void fetchAll();
            else if (tab === 'hotel') void fetchHotels();
            else void fetchTransport(tab);
          }}
        />
      )}
    </section>
  );
}

/* --------------------- Interactive Seat Selection Modal --------------------- */

function SeatSelectionModal({
  listing,
  user,
  onClose,
  onRequireAuth,
  onBooked,
}: {
  listing: TransportListing;
  user: User | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onBooked: (booking: Booking) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [travelDate, setTravelDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [couponInput, setCouponInput] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [requests, setRequests] = useState('');
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const subtotal = listing.price * selected.length;
  const total = Math.max(0, subtotal - discount);

  const toggleSeat = (code: string) => {
    setErr('');
    setNotice('');
    setCouponCode('');
    setDiscount(0);
    setSelected((prev) => {
      if (prev.includes(code)) return prev.filter((s) => s !== code);
      if (prev.length >= 8) {
        setErr('You can select up to 8 seats per reservation.');
        return prev;
      }
      return [...prev, code].sort();
    });
  };

  const applyCoupon = async () => {
    setErr('');
    setNotice('');
    if (subtotal <= 0) {
      setErr('Select at least one seat before applying a coupon.');
      return;
    }
    try {
      const res = await apiRequest<{ coupon: { code: string }; discount_amount: number }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput.trim().toUpperCase(), subtotal }),
      });
      setCouponCode(res.coupon.code);
      setDiscount(Number(res.discount_amount || 0));
      setNotice(`Applied ${res.coupon.code} — saved ${formatCurrency(res.discount_amount)}.`);
    } catch (e) {
      setCouponCode('');
      setDiscount(0);
      setErr(e instanceof Error ? e.message : 'Invalid coupon code.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (selected.length === 0) {
      setErr('Please select at least one available seat.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await apiRequest<{ booking: Booking }>('/api/transport/bookings', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: listing.listing_id,
          travel_date: travelDate,
          seats: selected,
          traveller_name: name,
          traveller_email: email,
          traveller_phone: phone,
          coupon_code: couponCode,
          special_requests: requests,
        }),
      });
      onBooked(res.booking);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to confirm booking.');
    } finally {
      setBusy(false);
    }
  };

  const rows = listing.seat_layout?.rows || 8;
  const cols = listing.seat_layout?.columns || ['A', 'B', 'C', 'D'];
  const aisleAfter = listing.seat_layout?.aisle_after ?? 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Select seats for ${listing.provider}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#A5E8F5]/25 bg-[#0e1f33] text-white shadow-2xl p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800 mb-5">
          <div>
            <div className="text-xs text-[#A5E8F5]/80 mb-0.5">
              {listing.mode.toUpperCase()} · {listing.service_code} · {listing.travel_class}
            </div>
            <h2 className="font-display text-2xl font-bold">
              Select Seats — {listing.provider}
            </h2>
            <p className="text-xs text-slate-400">
              {listing.origin} → {listing.destination} · {listing.departure_time} – {listing.arrival_time}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close seat map"
            className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Seat Map */}
          <div className="md:col-span-7 rounded-xl border border-slate-800 bg-[#081524] p-5">
            <div className="text-center text-xs text-[#A5E8F5] pb-3 mb-4 border-b border-slate-800">
              {listing.mode === 'flight'
                ? 'Front of Aircraft Cabin ↑'
                : listing.mode === 'train'
                ? 'Front of Coach — Locomotive Direction ↑'
                : 'Front of Bus — Boarding Door ↑'}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-slate-300 mb-5">
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded border border-[#39A9DB]/50 bg-[#122a45]" />
                Available
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-[#FF9F43]" />
                Selected
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-slate-800 border border-slate-700 opacity-60" />
                Booked
              </span>
            </div>

            <div className="space-y-2.5 flex flex-col items-center">
              {Array.from({ length: rows }, (_, rIdx) => {
                const rowNum = rIdx + 1;
                return (
                  <div key={rowNum} className="flex items-center gap-1.5">
                    <span className="w-5 text-right text-[11px] font-mono text-slate-500 mr-1">{rowNum}</span>
                    {cols.map((col, cIdx) => {
                      const code = `${rowNum}${col}`;
                      const isBooked = listing.booked_seats.includes(code);
                      const isSelected = selected.includes(code);
                      return (
                        <div key={code} className="flex items-center">
                          <button
                            type="button"
                            disabled={isBooked}
                            aria-pressed={isSelected}
                            onClick={() => toggleSeat(code)}
                            className={`w-10 h-9 rounded-md font-mono text-[11px] font-semibold transition-all cursor-pointer ${
                              isBooked
                                ? 'bg-slate-800 border border-slate-700 text-slate-500 opacity-50 cursor-not-allowed'
                                : isSelected
                                ? 'bg-[#FF9F43] text-[#172B3A] border border-[#FF9F43] scale-105'
                                : 'bg-[#122a45] border border-[#39A9DB]/40 text-white hover:border-[#A5E8F5]'
                            }`}
                          >
                            {code}
                          </button>
                          {cIdx === aisleAfter && <span className="w-5 sm:w-7 inline-block" aria-hidden="true" />}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Summary & Form */}
          <div className="md:col-span-5 space-y-4">
            {err && <div className="p-3 rounded-lg border border-rose-800 bg-rose-950/60 text-rose-200 text-xs">{err}</div>}
            {notice && <div className="p-3 rounded-lg border border-sky-800 bg-sky-950/50 text-sky-200 text-xs">{notice}</div>}

            <div className="rounded-xl border border-slate-800 bg-[#081524] p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Seats</span>
                <span className="font-mono text-[#FF9F43] font-semibold">
                  {selected.length ? selected.join(', ') : 'None selected'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Fare per seat</span>
                <span className="font-mono tabular-nums">{formatCurrency(listing.price)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-300">
                  <span>Discount ({couponCode})</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-800">
                <span>Total due</span>
                <span className="font-mono tabular-nums">{formatCurrency(total)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon (OCEAN15 / WELCOME100)"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              />
              <button
                type="button"
                onClick={() => void applyCoupon()}
                className="px-3 py-2 rounded-lg border border-slate-600 text-xs font-semibold text-[#A5E8F5] hover:border-[#A5E8F5] cursor-pointer"
              >
                Apply
              </button>
            </div>

            {user ? (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Travel date</label>
                  <input
                    type="date"
                    required
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Lead traveller name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Special requests</label>
                  <textarea
                    rows={2}
                    value={requests}
                    onChange={(e) => setRequests(e.target.value)}
                    placeholder="Window seat note, assistance..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || selected.length === 0}
                  className="btn-3d-sunset w-full py-2.5 rounded-lg text-sm font-bold cursor-pointer disabled:opacity-45"
                >
                  {busy ? 'Confirming...' : `Confirm Booking (${formatCurrency(total)})`}
                </button>
              </form>
            ) : (
              <div className="p-4 rounded-xl border border-[#A5E8F5]/20 bg-[#081524] space-y-3">
                <p className="text-xs text-slate-300">Sign in to confirm your selected seats and view your booking summary.</p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Sign In to Continue
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------ Hotel Booking Modal ------------------------ */

function HotelBookingModal({
  hotel,
  user,
  onClose,
  onRequireAuth,
  onBooked,
}: {
  hotel: HotelListing;
  user: User | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onBooked: (booking: Booking) => void;
}) {
  const defaultIn = new Date();
  defaultIn.setDate(defaultIn.getDate() + 4);
  const defaultOut = new Date();
  defaultOut.setDate(defaultOut.getDate() + 6);

  const [roomType, setRoomType] = useState(hotel.room_types[0]?.name || '');
  const [checkIn, setCheckIn] = useState(defaultIn.toISOString().slice(0, 10));
  const [checkOut, setCheckOut] = useState(defaultOut.toISOString().slice(0, 10));
  const [rooms, setRooms] = useState(1);
  const [guests, setGuests] = useState(2);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [couponInput, setCouponInput] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [requests, setRequests] = useState('');
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const roomObj = hotel.room_types.find((r) => r.name === roomType) || hotel.room_types[0];
  const nightly = roomObj?.price ?? hotel.price_per_night;
  const nights = Math.max(0, Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / (1000 * 60 * 60 * 24)));
  const subtotal = nightly * nights * rooms;
  const total = Math.max(0, subtotal - discount);

  const applyCoupon = async () => {
    setErr('');
    setNotice('');
    if (subtotal <= 0) {
      setErr('Choose valid check-in and check-out dates first.');
      return;
    }
    try {
      const res = await apiRequest<{ coupon: { code: string }; discount_amount: number }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput.trim().toUpperCase(), subtotal }),
      });
      setCouponCode(res.coupon.code);
      setDiscount(Number(res.discount_amount || 0));
      setNotice(`Applied ${res.coupon.code} — saved ${formatCurrency(res.discount_amount)}.`);
    } catch (e) {
      setCouponCode('');
      setDiscount(0);
      setErr(e instanceof Error ? e.message : 'Invalid coupon code.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (nights < 1) {
      setErr('Check-out date must be after check-in.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await apiRequest<{ booking: Booking }>('/api/hotels/bookings', {
        method: 'POST',
        body: JSON.stringify({
          hotel_id: hotel.hotel_id,
          room_type: roomType,
          check_in: checkIn,
          check_out: checkOut,
          rooms,
          guests,
          traveller_name: name,
          traveller_email: email,
          traveller_phone: phone,
          coupon_code: couponCode,
          special_requests: requests,
        }),
      });
      onBooked(res.booking);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to book hotel.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Book ${hotel.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#A5E8F5]/25 bg-[#0e1f33] text-white shadow-2xl p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800 mb-5">
          <div>
            <div className="text-xs text-[#A5E8F5]/80 mb-0.5">
              {hotel.city}, {hotel.country} · {hotel.stars}-star hotel
            </div>
            <h2 className="font-display text-2xl font-bold">{hotel.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hotel booking"
            className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {err && <div className="mb-4 p-3 rounded-lg border border-rose-800 bg-rose-950/60 text-rose-200 text-xs">{err}</div>}
        {notice && <div className="mb-4 p-3 rounded-lg border border-sky-800 bg-sky-950/50 text-sky-200 text-xs">{notice}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Room type</label>
            <select
              value={roomType}
              onChange={(e) => {
                setRoomType(e.target.value);
                setCouponCode('');
                setDiscount(0);
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
            >
              {hotel.room_types.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name} — {formatCurrency(r.price)}/night (up to {r.capacity} guests)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Check-in</label>
              <input
                type="date"
                required
                value={checkIn}
                onChange={(e) => {
                  setCheckIn(e.target.value);
                  setCouponCode('');
                  setDiscount(0);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Check-out</label>
              <input
                type="date"
                required
                value={checkOut}
                onChange={(e) => {
                  setCheckOut(e.target.value);
                  setCouponCode('');
                  setDiscount(0);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Rooms ({hotel.available_rooms} available)</label>
              <input
                type="number"
                min={1}
                max={hotel.available_rooms}
                value={rooms}
                onChange={(e) => {
                  setRooms(Math.max(1, Number(e.target.value) || 1));
                  setCouponCode('');
                  setDiscount(0);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Guests</label>
              <input
                type="number"
                min={1}
                max={20}
                value={guests}
                onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white tabular-nums"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Coupon (OCEAN15 / WELCOME100)"
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#0b1826] text-white"
            />
            <button
              type="button"
              onClick={() => void applyCoupon()}
              className="px-3 py-2 rounded-lg border border-slate-600 text-xs font-semibold text-[#A5E8F5] cursor-pointer"
            >
              Apply
            </button>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#081524] p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">
                {formatCurrency(nightly)} × {nights} night(s) × {rooms} room(s)
              </span>
              <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Discount ({couponCode})</span>
                <span className="font-mono tabular-nums">-{formatCurrency(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-800">
              <span>Total due</span>
              <span className="font-mono tabular-nums">{formatCurrency(total)}</span>
            </div>
          </div>

          {user ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Lead guest name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Special requests</label>
                  <input
                    type="text"
                    value={requests}
                    onChange={(e) => setRequests(e.target.value)}
                    placeholder="Late check-in, high floor..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#0b1826] text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy || nights < 1}
                className="btn-3d-sunset w-full py-2.5 rounded-lg text-sm font-bold cursor-pointer disabled:opacity-45"
              >
                {busy ? 'Reserving...' : `Confirm Hotel Stay (${formatCurrency(total)})`}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onRequireAuth}
              className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              Sign In to Reserve
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
