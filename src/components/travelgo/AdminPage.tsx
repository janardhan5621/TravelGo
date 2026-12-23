import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Send, Star, Trash2 } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import type {
  AdminDashboardData,
  AppStatus,
  Booking,
  BookingStatus,
  Coupon,
  Destination,
  PaymentStatus,
  Review,
  RideStatus,
  TravelPackage,
  User,
  VehicleCategory,
} from '../../types.ts';
import { Reveal3D } from './Reveal3D.tsx';

interface AdminPageProps {
  appStatus: AppStatus | null;
  destinations: Destination[];
  packages: TravelPackage[];
  currentUser: User;
  onDataChanged: () => void;
}

type AdminTab = 'bookings' | 'rides' | 'fleet' | 'destinations' | 'packages' | 'coupons' | 'reviews' | 'users' | 'notifications' | 'aws';

export function AdminPage({ appStatus, destinations, packages, currentUser, onDataChanged }: AdminPageProps) {
  const [tab, setTab] = useState<AdminTab>('bookings');
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Add Destination
  const [destName, setDestName] = useState('');
  const [destCountry, setDestCountry] = useState('');
  const [destRegion, setDestRegion] = useState('');
  const [destType, setDestType] = useState('Island & Beach');
  const [destLat, setDestLat] = useState('25');
  const [destLng, setDestLng] = useState('55');
  const [destBudget, setDestBudget] = useState('1200');
  const [destSeason, setDestSeason] = useState('April – October');
  const [destHighlights, setDestHighlights] = useState('');
  const [destDesc, setDestDesc] = useState('');

  // Add Package
  const [pkgDestId, setPkgDestId] = useState(destinations[0]?.destination_id || '');
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgPrice, setPkgPrice] = useState('1190');
  const [pkgDuration, setPkgDuration] = useState('5');
  const [pkgAvail, setPkgAvail] = useState('10');
  const [pkgInclusions, setPkgInclusions] = useState('');
  const [pkgDesc, setPkgDesc] = useState('');

  // Add Coupon
  const [cpnCode, setCpnCode] = useState('');
  const [cpnTitle, setCpnTitle] = useState('');
  const [cpnType, setCpnType] = useState<'percent' | 'fixed'>('percent');
  const [cpnValue, setCpnValue] = useState('15');
  const [cpnMin, setCpnMin] = useState('500');
  const [cpnMax, setCpnMax] = useState('500');
  const [cpnExpiry, setCpnExpiry] = useState('2027-12-31');

  // Broadcast Notification
  const [notifType, setNotifType] = useState<'announcement' | 'travel_reminder'>('announcement');
  const [notifSubject, setNotifSubject] = useState('');
  const [notifMsg, setNotifMsg] = useState('');

  // Add Fleet Vehicle
  const [vehCategory, setVehCategory] = useState<VehicleCategory>('cab');
  const [vehName, setVehName] = useState('');
  const [vehReg, setVehReg] = useState('');
  const [vehCap, setVehCap] = useState('4');
  const [vehBase, setVehBase] = useState('5');
  const [vehPerKm, setVehPerKm] = useState('1.5');
  const [vehPerMin, setVehPerMin] = useState('0.25');
  const [vehIsDemo, setVehIsDemo] = useState(true);

  const handleAddVehicle = async (e: FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    try {
      await apiRequest('/api/admin/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          category: vehCategory,
          name: vehName,
          registration_number: vehReg,
          capacity: Number(vehCap),
          base_fare: Number(vehBase),
          per_km_rate: Number(vehPerKm),
          per_min_rate: Number(vehPerMin),
          available: true,
          is_demo: vehIsDemo,
        }),
      });
      setVehName('');
      setVehReg('');
      setNotice('Vehicle added to fleet.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add vehicle.');
    }
  };

  const handleToggleVehicle = async (vehicleId: string, nextAvail: boolean) => {
    setError('');
    try {
      await apiRequest(`/api/admin/vehicles/${vehicleId}`, {
        method: 'PUT',
        body: JSON.stringify({ available: nextAvail }),
      });
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update vehicle.');
    }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    setError('');
    try {
      await apiRequest(`/api/admin/vehicles/${vehicleId}`, { method: 'DELETE' });
      setNotice('Vehicle removed.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete vehicle.');
    }
  };

  const handleToggleDriverVerified = async (driverId: string, nextVerified: boolean) => {
    setError('');
    try {
      await apiRequest(`/api/admin/drivers/${driverId}`, {
        method: 'PUT',
        body: JSON.stringify({ verified: nextVerified }),
      });
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update driver.');
    }
  };

  const handleUpdateRide = async (rideId: string, patch: { status?: RideStatus; payment_status?: PaymentStatus; driver_id?: string }) => {
    setError('');
    try {
      await apiRequest(`/api/admin/rides/${rideId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setNotice('Ride record updated.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ride.');
    }
  };

  const exportRidesCsv = () => {
    const rows = dashboard?.rides || [];
    const header = ['ride_id', 'user_name', 'vehicle_name', 'category', 'pickup', 'drop', 'distance_km', 'total_fare', 'status', 'payment_status', 'created_at'];
    const csvLines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.ride_id,
          r.user_name,
          r.vehicle_name,
          r.vehicle_category,
          r.pickup_address,
          r.drop_address,
          r.distance_km,
          r.total_fare,
          r.status,
          r.payment_status,
          r.created_at,
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `travelgo-rides-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadAdmin = () => {
    Promise.all([
      apiRequest<AdminDashboardData>('/api/admin/dashboard'),
      apiRequest<{ bookings: Booking[] }>('/api/admin/bookings'),
      apiRequest<{ coupons: Coupon[] }>('/api/admin/coupons'),
      apiRequest<{ reviews: Review[] }>('/api/admin/reviews'),
    ])
      .then(([dash, bk, cp, rv]) => {
        setDashboard(dash);
        setBookings(bk.bookings);
        setCoupons(cp.coupons);
        setReviews(rv.reviews);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load admin console.'));
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  useEffect(() => {
    if (!pkgDestId && destinations[0]) setPkgDestId(destinations[0].destination_id);
  }, [destinations, pkgDestId]);

  const filteredBookings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'All' && b.booking_status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.booking_id.toLowerCase().includes(q) ||
        b.traveller_name.toLowerCase().includes(q) ||
        b.traveller_email.toLowerCase().includes(q) ||
        b.package_title.toLowerCase().includes(q)
      );
    });
  }, [bookings, searchTerm, statusFilter]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = dashboard?.users || [];
    if (!q) return list;
    return list.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [dashboard, searchTerm]);

  const filteredReviews = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return reviews;
    return reviews.filter(
      (r) =>
        (r.destination_name || '').toLowerCase().includes(q) ||
        r.user_name.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
    );
  }, [reviews, searchTerm]);

  const handleBookingStatus = async (bookingId: string, booking_status: BookingStatus) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/bookings/${bookingId}`, {
        method: 'PUT',
        body: JSON.stringify({ booking_status }),
      });
      setNotice(`Updated booking ${bookingId} to ${booking_status}.`);
      loadAdmin();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleAddDestination = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/destinations', {
        method: 'POST',
        body: JSON.stringify({
          name: destName,
          country: destCountry,
          region: destRegion || 'International',
          destination_type: destType,
          latitude: Number(destLat),
          longitude: Number(destLng),
          estimated_budget: Number(destBudget),
          best_season: destSeason,
          highlights: destHighlights,
          description: destDesc,
        }),
      });
      setDestName('');
      setDestCountry('');
      setDestRegion('');
      setDestHighlights('');
      setDestDesc('');
      setNotice('Destination added.');
      onDataChanged();
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create destination.');
    }
  };

  const handleDeleteDestination = async (id: string) => {
    try {
      await apiRequest(`/api/destinations/${id}`, { method: 'DELETE' });
      setNotice('Destination removed.');
      onDataChanged();
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete destination.');
    }
  };

  const handleAddPackage = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/packages', {
        method: 'POST',
        body: JSON.stringify({
          destination_id: pkgDestId,
          title: pkgTitle,
          price: Number(pkgPrice),
          duration: Number(pkgDuration),
          availability: Number(pkgAvail),
          inclusions: pkgInclusions,
          description: pkgDesc,
        }),
      });
      setPkgTitle('');
      setPkgInclusions('');
      setPkgDesc('');
      setNotice('Travel package created.');
      onDataChanged();
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create package.');
    }
  };

  const handleQuickPackageAdjust = async (pkg: TravelPackage, field: 'price' | 'availability', delta: number) => {
    const nextValue = Math.max(field === 'price' ? 50 : 0, pkg[field] + delta);
    try {
      await apiRequest(`/api/packages/${pkg.package_id}`, {
        method: 'PUT',
        body: JSON.stringify({ [field]: nextValue }),
      });
      setNotice(`Updated ${pkg.title} ${field}.`);
      onDataChanged();
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update package.');
    }
  };

  const handleDeletePackage = async (id: string) => {
    try {
      await apiRequest(`/api/packages/${id}`, { method: 'DELETE' });
      setNotice('Travel package deleted.');
      onDataChanged();
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete package.');
    }
  };

  const handleAddCoupon = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: cpnCode,
          title: cpnTitle,
          discount_type: cpnType,
          discount_value: Number(cpnValue),
          min_spend: Number(cpnMin),
          max_discount: Number(cpnMax),
          expiry_date: cpnExpiry,
        }),
      });
      setCpnCode('');
      setCpnTitle('');
      setNotice('Discount coupon created.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create coupon.');
    }
  };

  const handleToggleCoupon = async (c: Coupon) => {
    try {
      await apiRequest(`/api/admin/coupons/${c.coupon_id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !c.active }),
      });
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update coupon.');
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    try {
      await apiRequest(`/api/admin/coupons/${id}`, { method: 'DELETE' });
      setNotice('Coupon removed.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete coupon.');
    }
  };

  const handleDeleteReview = async (id: string) => {
    try {
      await apiRequest(`/api/reviews/${id}`, { method: 'DELETE' });
      setNotice('Review deleted.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete review.');
    }
  };

  const handleToggleRole = async (u: User) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    try {
      await apiRequest(`/api/admin/users/${u.user_id}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole }),
      });
      setNotice(`Updated ${u.name} role to ${nextRole}.`);
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change role.');
    }
  };

  const handleBroadcastNotification = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          event_type: notifType,
          subject: notifSubject,
          message: notifMsg,
        }),
      });
      setNotifSubject('');
      setNotifMsg('');
      setNotice('Notification published to travellers.');
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send notification.');
    }
  };

  const stats = dashboard?.stats;

  return (
    <section className="max-w-6xl mx-auto px-6 py-12">
      <div className="mb-8">
        <h1 className="font-display text-4xl font-bold text-white mb-1">Admin Console</h1>
        <p className="text-slate-400">
          Analytics, bookings, destinations, packages, coupons, reviews, users, and AWS notifications.
        </p>
      </div>

      {notice && <div className="mb-5 p-3.5 rounded-lg border border-sky-800 bg-sky-950/50 text-sky-200 text-sm">{notice}</div>}
      {error && <div className="mb-5 p-3.5 rounded-lg border border-rose-900 bg-rose-950/50 text-rose-200 text-sm">{error}</div>}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <Reveal3D delay={0}>
          <div className="tg-glass rounded-xl p-5 h-full transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-400/45">
            <div className="text-xs font-medium text-slate-400">Registered Users</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-white mt-1">{stats?.total_users ?? '—'}</div>
          </div>
        </Reveal3D>
        <Reveal3D delay={60}>
          <div className="tg-glass rounded-xl p-5 h-full transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-400/45">
            <div className="text-xs font-medium text-slate-400">Total Bookings</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-white mt-1">{stats?.total_bookings ?? '—'}</div>
          </div>
        </Reveal3D>
        <Reveal3D delay={120}>
          <div className="tg-glass rounded-xl p-5 h-full transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-400/45">
            <div className="text-xs font-medium text-slate-400">Active Revenue</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-sky-300 mt-1">
              {stats ? formatCurrency(stats.total_revenue) : '—'}
            </div>
          </div>
        </Reveal3D>
        <Reveal3D delay={180}>
          <div className="tg-glass rounded-xl p-5 h-full transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-400/45">
            <div className="text-xs font-medium text-slate-400">Active Coupons</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-white mt-1">{stats?.active_coupons ?? '—'}</div>
          </div>
        </Reveal3D>
        <Reveal3D delay={240}>
          <div className="tg-glass rounded-xl p-5 h-full transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-400/45">
            <div className="text-xs font-medium text-slate-400">Reviews &amp; Rating</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-amber-300 mt-1">
              {stats ? `${stats.total_reviews}${stats.average_rating > 0 ? ` · ${stats.average_rating}★` : ''}` : '—'}
            </div>
          </div>
        </Reveal3D>
      </div>

      {/* Mobility & Fleet KPI Row */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="tg-glass rounded-xl p-4">
            <div className="text-xs font-medium text-slate-400">Drivers</div>
            <div className="font-mono tabular-nums text-xl font-bold text-white mt-0.5">{stats.total_drivers}</div>
          </div>
          <div className="tg-glass rounded-xl p-4">
            <div className="text-xs font-medium text-slate-400">Vehicles Available</div>
            <div className="font-mono tabular-nums text-xl font-bold text-sky-300 mt-0.5">
              {stats.available_vehicles} / {stats.total_vehicles}
            </div>
          </div>
          <div className="tg-glass rounded-xl p-4">
            <div className="text-xs font-medium text-slate-400">Rides (Active / Done)</div>
            <div className="font-mono tabular-nums text-xl font-bold text-white mt-0.5">
              {stats.active_rides} / {stats.completed_rides}
            </div>
          </div>
          <div className="tg-glass rounded-xl p-4">
            <div className="text-xs font-medium text-slate-400">Ride Revenue</div>
            <div className="font-mono tabular-nums text-xl font-bold text-[#FF9F43] mt-0.5">
              {formatCurrency(stats.ride_revenue)}
            </div>
          </div>
        </div>
      )}

      {/* Charts Row */}
      {dashboard && (dashboard.revenue_by_destination.length > 0 || dashboard.monthly_bookings.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <Reveal3D delay={60}>
            <div className="tg-glass rounded-xl p-6 h-full">
              <h2 className="text-sm font-semibold text-white mb-4">Revenue by Destination</h2>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboard.revenue_by_destination}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} stroke="#334155" />
                    <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} stroke="#334155" />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#060D1A', borderColor: '#334155', color: '#F1F5F9', borderRadius: 8 }}
                      formatter={(value) => formatCurrency(Number(value))}
                    />
                    <Bar dataKey="revenue" fill="#38BDF8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </Reveal3D>

          <Reveal3D delay={120}>
            <div className="tg-glass rounded-xl p-6 h-full">
              <h2 className="text-sm font-semibold text-white mb-4">Monthly Booking Statistics</h2>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dashboard.monthly_bookings}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94A3B8' }} stroke="#334155" />
                    <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} stroke="#334155" allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#060D1A', borderColor: '#334155', color: '#F1F5F9', borderRadius: 8 }} />
                    <Line type="monotone" dataKey="bookings" stroke="#38BDF8" strokeWidth={2.5} dot={{ fill: '#38BDF8' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </Reveal3D>
        </div>
      )}

      {/* Leaderboards */}
      {dashboard && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <Reveal3D delay={60}>
            <div className="tg-glass rounded-xl p-5 h-full">
              <h2 className="text-sm font-semibold text-white mb-3">Popular Destinations</h2>
              <div className="space-y-2 text-xs">
                {dashboard.popular_destinations.slice(0, 5).map((d) => (
                  <div key={d.destination_id} className="flex items-center justify-between py-1.5 border-b border-slate-800/70 last:border-0">
                    <span className="text-slate-200 font-medium">{d.name}</span>
                    <span className="text-slate-400 font-mono">
                      {d.bookings} bookings · {d.reviews} reviews{d.avg_rating > 0 ? ` · ${d.avg_rating}★` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Reveal3D>
          <Reveal3D delay={120}>
            <div className="tg-glass rounded-xl p-5 h-full">
              <h2 className="text-sm font-semibold text-white mb-3">Most-Booked Packages</h2>
              {dashboard.most_booked_packages.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">No active package bookings recorded yet.</div>
              ) : (
                <div className="space-y-2 text-xs">
                  {dashboard.most_booked_packages.map((p) => (
                    <div key={p.package_id} className="flex items-center justify-between py-1.5 border-b border-slate-800/70 last:border-0">
                      <span className="text-slate-200 font-medium">{p.title}</span>
                      <span className="text-slate-400 font-mono">{p.bookings} booked · {formatCurrency(p.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Reveal3D>
          <Reveal3D delay={180}>
            <div className="tg-glass rounded-xl p-5 h-full">
              <h2 className="text-sm font-semibold text-white mb-3">Popular Routes</h2>
              {!dashboard.popular_routes || dashboard.popular_routes.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">No completed or active rides yet.</div>
              ) : (
                <div className="space-y-2 text-xs">
                  {dashboard.popular_routes.slice(0, 5).map((r) => (
                    <div key={r.route} className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-800/70 last:border-0">
                      <span className="text-slate-200 font-medium truncate">{r.route}</span>
                      <span className="text-slate-400 font-mono shrink-0">{r.rides} rides · {formatCurrency(r.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Reveal3D>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 bg-[#0C172B] p-1 rounded-lg border border-[#1E3250] mb-6 w-fit">
        {([
          ['bookings', 'Bookings'],
          ['rides', 'Rides'],
          ['fleet', 'Fleet'],
          ['destinations', 'Destinations'],
          ['packages', 'Packages'],
          ['coupons', 'Coupons'],
          ['reviews', 'Reviews'],
          ['users', 'Users'],
          ['notifications', 'Notifications'],
          ['aws', 'AWS Setup'],
        ] as [AdminTab, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => { setTab(key); setSearchTerm(''); }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === key ? 'bg-[#39A9DB] text-white shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Shared search bar for list tabs */}
      {(tab === 'bookings' || tab === 'users' || tab === 'reviews') && (
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Search ${tab}...`}
            className="w-full sm:w-72 px-3.5 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
          />
          {tab === 'bookings' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
            >
              <option value="All">All statuses</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          )}
        </div>
      )}

      {tab === 'bookings' && (
        <div className="bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-800/60 text-xs font-semibold text-slate-400">
              <tr>
                <th className="px-4 py-3">Ref</th>
                <th className="px-4 py-3">Traveller</th>
                <th className="px-4 py-3">Package</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Guests</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredBookings.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-slate-500">No bookings matched.</td></tr>
              ) : (
                filteredBookings.map((b) => (
                  <tr key={b.booking_id}>
                    <td className="px-4 py-3 font-mono whitespace-nowrap text-sky-300">{b.booking_id}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{b.traveller_name}</div>
                      <div className="text-xs text-slate-400">{b.traveller_email}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-200">{b.package_title}</td>
                    <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap text-slate-300">{b.travel_date}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-200">{b.number_of_travellers}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-white">
                      {formatCurrency(b.total_price)}
                      {b.coupon_code && <div className="text-[10px] text-emerald-400">{b.coupon_code}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={b.booking_status}
                        onChange={(e) => handleBookingStatus(b.booking_id, e.target.value as BookingStatus)}
                        className="px-2.5 py-1.5 text-xs rounded-md border border-slate-700 bg-[#060D1A] text-slate-100"
                      >
                        <option value="Confirmed">Confirmed</option>
                        <option value="Pending">Pending</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'destinations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-800/60 text-xs font-semibold text-slate-400">
                <tr>
                  <th className="px-4 py-3">Destination</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Budget</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {destinations.map((d) => (
                  <tr key={d.destination_id}>
                    <td className="px-4 py-3"><div className="font-medium text-white">{d.name}</div><div className="text-xs text-slate-400">{d.country}</div></td>
                    <td className="px-4 py-3 text-xs text-slate-300">{d.destination_type || d.region}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-white">{formatCurrency(d.estimated_budget)}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => void handleDeleteDestination(d.destination_id)} className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer" aria-label={`Delete ${d.name}`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleAddDestination} className="lg:col-span-5 bg-[#0C172B] border border-[#1E3250] rounded-xl p-6 space-y-3">
            <h3 className="font-semibold text-white">Add Destination</h3>
            <input required placeholder="Destination name" value={destName} onChange={(e) => setDestName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="Country" value={destCountry} onChange={(e) => setDestCountry(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input placeholder="Region" value={destRegion} onChange={(e) => setDestRegion(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select value={destType} onChange={(e) => setDestType(e.target.value)} className="w-full px-2 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100">
                <option>Island &amp; Beach</option>
                <option>Culture &amp; Heritage</option>
                <option>Mountain &amp; Alps</option>
                <option>Nature &amp; Wellness</option>
                <option>Coastal</option>
              </select>
              <input type="number" step="0.01" placeholder="Lat" value={destLat} onChange={(e) => setDestLat(e.target.value)} className="w-full px-2 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
              <input type="number" step="0.01" placeholder="Lng" value={destLng} onChange={(e) => setDestLng(e.target.value)} className="w-full px-2 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input required type="number" min="50" placeholder="Est. budget" value={destBudget} onChange={(e) => setDestBudget(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
              <input placeholder="Best season" value={destSeason} onChange={(e) => setDestSeason(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            </div>
            <input placeholder="Highlights (comma-separated)" value={destHighlights} onChange={(e) => setDestHighlights(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <textarea required rows={3} placeholder="Description" value={destDesc} onChange={(e) => setDestDesc(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <button type="submit" className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer">Save Destination</button>
          </form>
        </div>
      )}

      {tab === 'packages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-800/60 text-xs font-semibold text-slate-400">
                <tr>
                  <th className="px-4 py-3">Package</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Seats</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {packages.map((p) => (
                  <tr key={p.package_id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{p.title}</div>
                      <div className="text-xs text-slate-400">{p.destination_name} · {p.duration_label}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-200">
                      {formatCurrency(p.price)}
                      <button type="button" onClick={() => void handleQuickPackageAdjust(p, 'price', 50)} className="ml-2 text-xs text-sky-400 hover:underline cursor-pointer">+$50</button>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-200">
                      {p.availability}
                      <button type="button" onClick={() => void handleQuickPackageAdjust(p, 'availability', 2)} className="ml-2 text-xs text-sky-400 hover:underline cursor-pointer">+2</button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => void handleDeletePackage(p.package_id)} className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer" aria-label={`Delete ${p.title}`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleAddPackage} className="lg:col-span-5 bg-[#0C172B] border border-[#1E3250] rounded-xl p-6 space-y-3">
            <h3 className="font-semibold text-white">Add Travel Package</h3>
            <select required value={pkgDestId} onChange={(e) => setPkgDestId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100">
              {destinations.map((d) => <option key={d.destination_id} value={d.destination_id}>{d.name} ({d.country})</option>)}
            </select>
            <input required placeholder="Package title" value={pkgTitle} onChange={(e) => setPkgTitle(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <div className="grid grid-cols-3 gap-2">
              <input required type="number" min="20" placeholder="Price" value={pkgPrice} onChange={(e) => setPkgPrice(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
              <input required type="number" min="1" placeholder="Days" value={pkgDuration} onChange={(e) => setPkgDuration(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
              <input required type="number" min="0" placeholder="Seats" value={pkgAvail} onChange={(e) => setPkgAvail(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
            </div>
            <input placeholder="Inclusions (comma-separated)" value={pkgInclusions} onChange={(e) => setPkgInclusions(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <textarea required rows={3} placeholder="Package description" value={pkgDesc} onChange={(e) => setPkgDesc(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <button type="submit" className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer">Save Package</button>
          </form>
        </div>
      )}

      {tab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-800/60 text-xs font-semibold text-slate-400">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3 text-right">Uses</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {coupons.map((c) => (
                  <tr key={c.coupon_id}>
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-sky-300">{c.code}</div>
                      <div className="text-xs text-slate-400">{c.title}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-200">
                      {c.discount_type === 'percent' ? `${c.discount_value}%` : formatCurrency(c.discount_value)}
                      <div className="text-[11px] text-slate-500">Min {formatCurrency(c.min_spend)}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">{c.expiry_date}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">{c.usage_count}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleToggleCoupon(c)}
                        className={`mr-2 text-xs font-semibold cursor-pointer ${c.active ? 'text-emerald-400' : 'text-slate-500'}`}
                      >
                        {c.active ? 'Active' : 'Paused'}
                      </button>
                      <button type="button" onClick={() => void handleDeleteCoupon(c.coupon_id)} className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer" aria-label={`Delete ${c.code}`}>
                        <Trash2 className="w-4 h-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleAddCoupon} className="lg:col-span-5 bg-[#0C172B] border border-[#1E3250] rounded-xl p-6 space-y-3">
            <h3 className="font-semibold text-white">Create Coupon</h3>
            <input required placeholder="Code (e.g. WINTER25)" value={cpnCode} onChange={(e) => setCpnCode(e.target.value.toUpperCase())} className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <input required placeholder="Offer title" value={cpnTitle} onChange={(e) => setCpnTitle(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <div className="grid grid-cols-2 gap-3">
              <select value={cpnType} onChange={(e) => setCpnType(e.target.value === 'fixed' ? 'fixed' : 'percent')} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100">
                <option value="percent">Percent (%)</option>
                <option value="fixed">Fixed ($)</option>
              </select>
              <input required type="number" min="1" placeholder="Value" value={cpnValue} onChange={(e) => setCpnValue(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min="0" placeholder="Min spend ($)" value={cpnMin} onChange={(e) => setCpnMin(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
              <input type="number" min="0" placeholder="Max discount ($)" value={cpnMax} onChange={(e) => setCpnMax(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
            </div>
            <input required type="date" value={cpnExpiry} onChange={(e) => setCpnExpiry(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <button type="submit" className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer">Create Coupon</button>
          </form>
        </div>
      )}

      {tab === 'reviews' && (
        <div className="bg-[#0C172B] border border-[#1E3250] rounded-xl divide-y divide-slate-800">
          {filteredReviews.length === 0 ? (
            <div className="p-8 text-sm text-slate-500">No traveller reviews found.</div>
          ) : (
            filteredReviews.map((r) => (
              <div key={r.review_id} className="p-5 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                    <span className="font-semibold text-white">{r.user_name}</span>
                    <span>·</span>
                    <span className="text-sky-300">{r.destination_name}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-0.5 text-amber-400">
                      <Star className="w-3 h-3 fill-amber-400" /> {r.rating}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300">{r.comment}</p>
                </div>
                <button type="button" onClick={() => void handleDeleteReview(r.review_id)} aria-label="Delete review" className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-800/60 text-xs font-semibold text-slate-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredUsers.map((u) => (
                <tr key={u.user_id}>
                  <td className="px-4 py-3 font-medium text-white">{u.name}</td>
                  <td className="px-4 py-3 text-slate-300">{u.email}</td>
                  <td className="px-4 py-3 text-slate-400">{u.home_city || '—'}</td>
                  <td className="px-4 py-3 capitalize text-sky-300">{u.role}</td>
                  <td className="px-4 py-3 text-right">
                    {u.user_id !== currentUser.user_id && (
                      <button
                        type="button"
                        onClick={() => void handleToggleRole(u)}
                        className="text-xs font-semibold text-slate-300 hover:text-sky-300 cursor-pointer"
                      >
                        Make {u.role === 'admin' ? 'User' : 'Admin'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#0C172B] border border-[#1E3250] rounded-xl divide-y divide-slate-800">
            {!dashboard || dashboard.notifications.length === 0 ? (
              <div className="p-8 text-sm text-slate-500">No notifications recorded yet.</div>
            ) : (
              dashboard.notifications.map((n) => (
                <div key={n.notification_id} className="p-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-1">
                    <span className="capitalize text-sky-400">{n.event_type.replace('_', ' ')}</span>
                    <span>·</span>
                    <span>{n.channel === 'aws-sns' ? 'Amazon SNS' : 'Local Simulation'}</span>
                    <span>·</span>
                    <span className="font-mono">{n.created_at}</span>
                  </div>
                  <div className="font-semibold text-sm text-white">{n.subject}</div>
                  <p className="text-sm text-slate-300 mt-1">{n.message}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleBroadcastNotification} className="lg:col-span-5 bg-[#0C172B] border border-[#1E3250] rounded-xl p-6 space-y-3.5">
            <h3 className="font-semibold text-white">Send Reminder / Announcement</h3>
            <select value={notifType} onChange={(e) => setNotifType(e.target.value === 'travel_reminder' ? 'travel_reminder' : 'announcement')} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100">
              <option value="announcement">Important Announcement</option>
              <option value="travel_reminder">Travel Reminder</option>
            </select>
            <input required minLength={3} placeholder="Subject line" value={notifSubject} onChange={(e) => setNotifSubject(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <textarea required minLength={5} rows={4} placeholder="Write message for travellers..." value={notifMsg} onChange={(e) => setNotifMsg(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <button type="submit" className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-2">
              <Send className="w-4 h-4" />
              Publish Notification
            </button>
          </form>
        </div>
      )}

      {tab === 'rides' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white text-sm">Vehicle &amp; Ride Bookings ({dashboard?.rides.length ?? 0})</h3>
            <button
              type="button"
              onClick={exportRidesCsv}
              className="btn-3d-outline inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-semibold text-sky-300 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
          <div className="bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-x-auto">
            {!dashboard || dashboard.rides.length === 0 ? (
              <div className="p-8 text-sm text-slate-500">No ride bookings recorded yet.</div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-3 px-4">Ride / Traveller</th>
                    <th className="py-3 px-4">Route</th>
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-4">Fare</th>
                    <th className="py-3 px-4">Driver</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {dashboard.rides.map((r) => (
                    <tr key={r.ride_id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{r.user_name}</div>
                        <div className="font-mono text-[11px] text-slate-400">{r.ride_id}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-300 max-w-[200px] truncate">{r.pickup_address} → {r.drop_address}</td>
                      <td className="py-3 px-4 text-slate-200">{r.vehicle_name}{r.is_demo_vehicle ? ' · DEMO' : ''}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-white">{formatCurrency(r.total_fare)}</td>
                      <td className="py-3 px-4">
                        <select
                          value={r.driver_id || ''}
                          onChange={(e) => handleUpdateRide(r.ride_id, { driver_id: e.target.value })}
                          className="px-2 py-1 rounded border border-slate-700 bg-[#060D1A] text-slate-100 text-[11px]"
                        >
                          <option value="">Unassigned</option>
                          {dashboard.drivers.map((d) => (
                            <option key={d.driver_id} value={d.driver_id}>{d.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={r.status}
                          onChange={(e) => handleUpdateRide(r.ride_id, { status: e.target.value as RideStatus })}
                          className="px-2 py-1 rounded border border-slate-700 bg-[#060D1A] text-slate-100 text-[11px]"
                        >
                          {(['Pending', 'Confirmed', 'Driver Assigned', 'Driver Arriving', 'Trip Started', 'Completed', 'Cancelled'] as RideStatus[]).map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={r.payment_status}
                          onChange={(e) => handleUpdateRide(r.ride_id, { payment_status: e.target.value as PaymentStatus })}
                          className="px-2 py-1 rounded border border-slate-700 bg-[#060D1A] text-slate-100 text-[11px]"
                        >
                          {(['Unpaid', 'Pending Verification', 'Authorized', 'Refunded'] as PaymentStatus[]).map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'fleet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-slate-800 text-sm font-semibold text-white">Vehicles ({dashboard?.vehicles.length ?? 0})</div>
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4">Vehicle</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Pricing</th>
                    <th className="py-2.5 px-4">Flag</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {(dashboard?.vehicles || []).map((v) => (
                    <tr key={v.vehicle_id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{v.name}</div>
                        <div className="font-mono text-[11px] text-slate-400">{v.registration_number}</div>
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-300">{v.category}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-300">${v.base_fare} + ${v.per_km_rate}/km</td>
                      <td className="py-3 px-4 text-[11px] font-semibold text-amber-300">{v.is_demo ? 'DEMO DATA' : 'LIVE'}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleVehicle(v.vehicle_id, !v.available)}
                          className="px-2.5 py-1 rounded border border-slate-700 text-[11px] font-semibold text-slate-200 hover:border-sky-400 cursor-pointer"
                        >
                          {v.available ? 'Available' : 'Unavailable'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button type="button" onClick={() => handleDeleteVehicle(v.vehicle_id)} aria-label={`Delete ${v.name}`} className="text-rose-400 hover:text-rose-300 cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-[#0C172B] border border-[#1E3250] rounded-xl overflow-x-auto">
              <div className="px-5 py-3.5 border-b border-slate-800 text-sm font-semibold text-white">Registered Drivers ({dashboard?.drivers.length ?? 0})</div>
              {!dashboard || dashboard.drivers.length === 0 ? (
                <div className="p-6 text-xs text-slate-500">No drivers registered yet.</div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-2.5 px-4">Driver</th>
                      <th className="py-2.5 px-4">License</th>
                      <th className="py-2.5 px-4">Trips</th>
                      <th className="py-2.5 px-4">Verification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {dashboard.drivers.map((d) => (
                      <tr key={d.driver_id}>
                        <td className="py-3 px-4"><div className="font-semibold text-white">{d.name}</div><div className="text-slate-400">{d.email}</div></td>
                        <td className="py-3 px-4 font-mono text-slate-300">{d.license_number}</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-300">{d.total_trips}</td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleDriverVerified(d.driver_id, !d.verified)}
                            className="px-2.5 py-1 rounded border border-slate-700 text-[11px] font-semibold text-sky-300 hover:border-sky-400 cursor-pointer"
                          >
                            {d.verified ? 'Verified' : 'Verify Driver'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <form onSubmit={handleAddVehicle} className="lg:col-span-4 bg-[#0C172B] border border-[#1E3250] rounded-xl p-6 space-y-3 text-sm">
            <h3 className="font-semibold text-white">Add Fleet Vehicle</h3>
            <select value={vehCategory} onChange={(e) => setVehCategory(e.target.value as VehicleCategory)} className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100">
              {(['car', 'bike', 'auto', 'taxi', 'cab', 'suv'] as VehicleCategory[]).map((c) => (
                <option key={c} value={c}>{c.toUpperCase()}</option>
              ))}
            </select>
            <input required placeholder="Vehicle name (e.g. Executive Sedan)" value={vehName} onChange={(e) => setVehName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <input required placeholder="Registration number" value={vehReg} onChange={(e) => setVehReg(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            <div className="grid grid-cols-2 gap-2.5">
              <input type="number" min="1" max="12" value={vehCap} onChange={(e) => setVehCap(e.target.value)} placeholder="Seats" className="px-3 py-2 rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input type="number" min="0" step="0.5" value={vehBase} onChange={(e) => setVehBase(e.target.value)} placeholder="Base $" className="px-3 py-2 rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input type="number" min="0" step="0.1" value={vehPerKm} onChange={(e) => setVehPerKm(e.target.value)} placeholder="$/km" className="px-3 py-2 rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input type="number" min="0" step="0.05" value={vehPerMin} onChange={(e) => setVehPerMin(e.target.value)} placeholder="$/min" className="px-3 py-2 rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={vehIsDemo} onChange={(e) => setVehIsDemo(e.target.checked)} className="accent-[#FF9F43]" />
              <span>Label as DEMO DATA</span>
            </label>
            <button type="submit" className="btn-3d w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer">Add Vehicle</button>
          </form>
        </div>
      )}

      {tab === 'aws' && (
        <div className="bg-[#0C172B] border border-[#1E3250] rounded-xl p-6 space-y-5 text-sm">
          <div>
            <h3 className="font-semibold text-base text-white mb-1">Operating Mode &amp; Cloud Readiness</h3>
            <p className="text-slate-300">
              This live preview runs in <strong>Local Demo Mode</strong> backed by <code className="font-mono text-sky-300">instance/demo_data.json</code>. The workspace also includes the complete Python Flask + Boto3 backend (<code className="font-mono text-sky-300">app.py</code>), HTML templates (<code className="font-mono text-sky-300">templates/</code>), IAM policy (<code className="font-mono text-sky-300">deployment/iam_policy.json</code>), and EC2 deployment guide (<code className="font-mono text-sky-300">deployment/ec2_deployment.md</code>).
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 border-t border-slate-800 text-slate-300">
            <div><div className="text-xs text-slate-500">Users Table</div><div className="font-mono mt-0.5">{appStatus?.tables.users || 'TravelGo-Users'}</div></div>
            <div><div className="text-xs text-slate-500">Destinations Table</div><div className="font-mono mt-0.5">{appStatus?.tables.destinations || 'TravelGo-Destinations'}</div></div>
            <div><div className="text-xs text-slate-500">Packages Table</div><div className="font-mono mt-0.5">{appStatus?.tables.packages || 'TravelGo-TravelPackages'}</div></div>
            <div><div className="text-xs text-slate-500">Bookings Table</div><div className="font-mono mt-0.5">{appStatus?.tables.bookings || 'TravelGo-Bookings'}</div></div>
            <div><div className="text-xs text-slate-500">Drivers Table</div><div className="font-mono mt-0.5">{appStatus?.tables.drivers || 'TravelGo-Drivers'}</div></div>
            <div><div className="text-xs text-slate-500">Vehicles Table</div><div className="font-mono mt-0.5">{appStatus?.tables.vehicles || 'TravelGo-Vehicles'}</div></div>
            <div><div className="text-xs text-slate-500">Vehicle Locations Table</div><div className="font-mono mt-0.5">{appStatus?.tables.vehicle_locations || 'TravelGo-VehicleLocations'}</div></div>
            <div><div className="text-xs text-slate-500">Ride Bookings Table</div><div className="font-mono mt-0.5">{appStatus?.tables.ride_bookings || 'TravelGo-RideBookings'}</div></div>
            <div><div className="text-xs text-slate-500">Payments Table</div><div className="font-mono mt-0.5">{appStatus?.tables.payments || 'TravelGo-Payments'}</div></div>
            <div><div className="text-xs text-slate-500">Saved Places Table</div><div className="font-mono mt-0.5">{appStatus?.tables.saved_places || 'TravelGo-SavedPlaces'}</div></div>
          </div>
          <div className="pt-4 border-t border-slate-800 text-slate-400">
            AWS credentials are never hardcoded or requested in the UI. When deployed on Amazon EC2 with <code className="font-mono">APP_MODE=aws</code>, Boto3 automatically uses the attached IAM instance profile role.
          </div>
        </div>
      )}
    </section>
  );
}
