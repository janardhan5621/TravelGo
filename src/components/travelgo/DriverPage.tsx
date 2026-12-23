import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Car, CheckCircle2, Navigation, Power, Radio, ShieldCheck } from 'lucide-react';
import { apiRequest, formatCurrency, setAuthToken } from '../../lib/api.ts';
import type { DriverProfile, RideBooking, User, VehicleCategory, VehicleLocation } from '../../types.ts';
import { Reveal3D } from './Reveal3D.tsx';

interface DriverPageProps {
  user: User | null;
  onAuthenticated: (user: User) => void;
}

export function DriverPage({ user, onAuthenticated }: DriverPageProps) {
  const watchIdRef = useRef<number | null>(null);
  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [location, setLocation] = useState<VehicleLocation | null>(null);
  const [assignedRides, setAssignedRides] = useState<RideBooking[]>([]);
  const [openRequests, setOpenRequests] = useState<RideBooking[]>([]);
  const [sharingGps, setSharingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Driver Registration fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [vehicleName, setVehicleName] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [category, setCategory] = useState<VehicleCategory>('car');
  const [capacity, setCapacity] = useState('4');
  const [submitting, setSubmitting] = useState(false);

  const loadDriver = useCallback(async () => {
    if (!user || (user.role !== 'driver' && user.role !== 'admin')) return;
    try {
      const res = await apiRequest<{
        driver: DriverProfile | null;
        location: VehicleLocation | null;
        assigned_rides: RideBooking[];
        open_requests: RideBooking[];
      }>('/api/driver/me');
      setDriver(res.driver);
      setLocation(res.location);
      setAssignedRides(res.assigned_rides || []);
      setOpenRequests(res.open_requests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load driver dashboard.');
    }
  }, [user]);

  useEffect(() => {
    void loadDriver();
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [loadDriver]);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<{ user: User; token: string }>('/api/driver/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          phone,
          password,
          license_number: licenseNumber,
          vehicle_name: vehicleName,
          registration_number: regNumber,
          category,
          capacity: Number(capacity) || 4,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Driver registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAvailability = async () => {
    if (!driver) return;
    setError('');
    try {
      await apiRequest('/api/driver/availability', {
        method: 'PUT',
        body: JSON.stringify({ available: !driver.available }),
      });
      setNotice(`You are now ${!driver.available ? 'Online & Available' : 'Offline'}.`);
      void loadDriver();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update availability.');
    }
  };

  const pushCoords = async (pos: GeolocationPosition) => {
    try {
      const res = await apiRequest<{ location: VehicleLocation }>('/api/driver/location', {
        method: 'PUT',
        body: JSON.stringify({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          heading: pos.coords.heading ?? undefined,
          accuracy_m: pos.coords.accuracy ?? undefined,
          speed_kmh: pos.coords.speed != null ? Math.round(pos.coords.speed * 3.6) : undefined,
        }),
      });
      setLocation(res.location);
      setGpsNotice(`Broadcasting GPS: ${res.location.lat.toFixed(4)}, ${res.location.lng.toFixed(4)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload GPS location.');
    }
  };

  const toggleShareGps = () => {
    setError('');
    if (sharingGps) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setSharingGps(false);
      setGpsNotice('GPS broadcasting stopped.');
      return;
    }
    if (!('geolocation' in navigator)) {
      setError('Browser GPS geolocation is unavailable on this device.');
      return;
    }
    setSharingGps(true);
    setGpsNotice('Requesting GPS permission...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => void pushCoords(pos),
      (err) => {
        setSharingGps(false);
        setGpsNotice('');
        setError(err.code === err.PERMISSION_DENIED ? 'Location permission denied.' : 'Unable to read GPS signal.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 }
    );
  };

  const handleRideAction = async (rideId: string, action: 'accept' | 'reject' | 'arriving' | 'start' | 'complete') => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/driver/rides/${rideId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setNotice(`Ride ${rideId} updated (${action}).`);
      void loadDriver();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  if (!user || (user.role !== 'driver' && user.role !== 'admin')) {
    return (
      <section className="max-w-2xl mx-auto px-6 py-12">
        <div className="tg-glass-strong rounded-2xl p-8">
          <div className="flex items-center gap-2.5 text-sky-300 mb-2">
            <Car className="w-6 h-6" />
            <h1 className="font-display text-3xl font-bold text-white">Driver Partner Registration</h1>
          </div>
          <p className="text-sm text-slate-400 mb-6">
            Register as a TravelGo driver to receive ride requests, manage availability, and share live GPS location securely with assigned customers.
          </p>

          {error && <div className="mb-4 p-3 rounded-lg border border-rose-800 bg-rose-950/50 text-rose-200 text-xs">{error}</div>}

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required minLength={2} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input required type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input required placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input required type="password" minLength={8} placeholder="Password (min 8 chars)" value={password} onChange={(e) => setPassword(e.target.value)} className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input required placeholder="Driver license number" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())} className="px-3.5 py-2.5 text-sm font-mono uppercase rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input required placeholder="Vehicle name (e.g. Honda Civic)" value={vehicleName} onChange={(e) => setVehicleName(e.target.value)} className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <input required placeholder="Registration plate" value={regNumber} onChange={(e) => setRegNumber(e.target.value.toUpperCase())} className="px-3.5 py-2.5 text-sm font-mono uppercase rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              <div className="grid grid-cols-2 gap-2">
                <select value={category} onChange={(e) => setCategory(e.target.value as VehicleCategory)} className="px-2.5 py-2.5 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100">
                  <option value="car">Car</option>
                  <option value="cab">Cab</option>
                  <option value="taxi">Taxi</option>
                  <option value="suv">SUV</option>
                  <option value="auto">Auto</option>
                  <option value="bike">Bike</option>
                </select>
                <input type="number" min="1" max="12" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="Seats" className="px-2.5 py-2.5 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              </div>
            </div>
            <button type="submit" disabled={submitting} className="btn-3d w-full py-3 rounded-lg text-sm font-semibold cursor-pointer">
              {submitting ? 'Creating driver account...' : 'Register as Driver Partner'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-6 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-4xl font-bold text-white mb-1">Driver Portal</h1>
          <p className="text-slate-400">Manage availability, broadcast live GPS to assigned rides, and handle trip requests.</p>
        </div>
        {driver && (
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={toggleShareGps}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                sharingGps
                  ? 'bg-emerald-600 border-emerald-300 text-white'
                  : 'bg-[#0C172B] border-sky-500/40 text-sky-200 hover:border-sky-400'
              }`}
            >
              <Radio className={`w-4 h-4 ${sharingGps ? 'animate-pulse' : ''}`} />
              {sharingGps ? 'Stop Sharing GPS' : 'Share Live GPS'}
            </button>
            <button
              type="button"
              onClick={() => void handleToggleAvailability()}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                driver.available
                  ? 'bg-sky-600 border-sky-400 text-white'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              <Power className="w-4 h-4" />
              {driver.available ? 'Online' : 'Offline'}
            </button>
          </div>
        )}
      </div>

      {notice && <div className="mb-4 p-3.5 rounded-lg border border-sky-800 bg-sky-950/50 text-sky-200 text-sm">{notice}</div>}
      {gpsNotice && <div className="mb-4 p-3 rounded-lg border border-emerald-800 bg-emerald-950/40 text-emerald-200 text-xs">{gpsNotice}</div>}
      {error && <div className="mb-4 p-3.5 rounded-lg border border-rose-900 bg-rose-950/50 text-rose-200 text-sm">{error}</div>}

      {!driver ? (
        <div className="tg-glass rounded-xl p-8 text-sm text-slate-300">
          Signed in as administrator without a personal driver vehicle. Manage drivers and vehicles inside the <strong>Admin Console</strong>.
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Reveal3D delay={0}>
              <div className="tg-glass rounded-xl p-5">
                <div className="flex items-center gap-2 text-xs text-sky-300 mb-1">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{driver.verified ? 'Verified Driver' : 'Pending Verification'}</span>
                </div>
                <div className="text-lg font-bold text-white">{driver.name}</div>
                <div className="text-xs text-slate-400 font-mono mt-1">License: {driver.license_number}</div>
              </div>
            </Reveal3D>
            <Reveal3D delay={60}>
              <div className="tg-glass rounded-xl p-5">
                <div className="text-xs text-slate-400 mb-1">Assigned Vehicle</div>
                <div className="text-lg font-bold text-white">{driver.vehicle?.name || '—'}</div>
                <div className="text-xs text-sky-300 font-mono mt-1">
                  {driver.vehicle?.registration_number} · {driver.vehicle?.category.toUpperCase()}
                </div>
              </div>
            </Reveal3D>
            <Reveal3D delay={120}>
              <div className="tg-glass rounded-xl p-5">
                <div className="text-xs text-slate-400 mb-1">Completed Trips / Latest GPS</div>
                <div className="text-lg font-bold text-white font-mono">{driver.total_trips} trips</div>
                <div className="text-xs text-slate-400 font-mono mt-1">
                  {location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : 'No GPS shared yet'}
                </div>
              </div>
            </Reveal3D>
          </div>

          {/* Open Ride Requests */}
          <div className="tg-glass rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-4">Open Ride Requests ({openRequests.length})</h2>
            {openRequests.length === 0 ? (
              <p className="text-xs text-slate-400">No open requests waiting right now.</p>
            ) : (
              <div className="space-y-3">
                {openRequests.map((r) => (
                  <div key={r.ride_id} className="p-4 rounded-xl bg-[#081222] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-xs space-y-1">
                      <div className="font-mono font-bold text-sky-300">{r.ride_id} · {formatCurrency(r.total_fare)}</div>
                      <div className="text-white font-medium">{r.pickup_address} → {r.drop_address}</div>
                      <div className="text-slate-400">Customer: {r.user_name} · {r.distance_km} km · Est. {r.estimated_duration_min} min</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRideAction(r.ride_id, 'accept')}
                      className="btn-3d px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Accept Ride
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assigned & Previous Trips */}
          <div className="tg-glass rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-4">My Assigned &amp; Previous Trips ({assignedRides.length})</h2>
            {assignedRides.length === 0 ? (
              <p className="text-xs text-slate-400">Accept an open ride request to begin tracking and trip updates.</p>
            ) : (
              <div className="space-y-3">
                {assignedRides.map((r) => (
                  <div key={r.ride_id} className="p-4 rounded-xl bg-[#081222] border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sky-300">{r.ride_id}</span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[10px] font-semibold">{r.status}</span>
                        <span className="text-amber-300">{r.payment_status}</span>
                      </div>
                      <div className="text-white font-medium">{r.pickup_address} → {r.drop_address}</div>
                      <div className="text-slate-400">
                        Customer: {r.user_name} · {formatCurrency(r.total_fare)} · {r.distance_km} km
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {r.status === 'Driver Assigned' && (
                        <>
                          <button type="button" onClick={() => void handleRideAction(r.ride_id, 'arriving')} className="btn-3d px-3 py-1.5 rounded text-xs font-semibold cursor-pointer">
                            <Navigation className="w-3 h-3 inline mr-1" /> Arriving
                          </button>
                          <button type="button" onClick={() => void handleRideAction(r.ride_id, 'reject')} className="btn-3d-outline px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-300 cursor-pointer">
                            Release
                          </button>
                        </>
                      )}
                      {(r.status === 'Driver Assigned' || r.status === 'Driver Arriving') && (
                        <button type="button" onClick={() => void handleRideAction(r.ride_id, 'start')} className="btn-3d px-3 py-1.5 rounded text-xs font-semibold cursor-pointer">
                          Start Trip
                        </button>
                      )}
                      {r.status === 'Trip Started' && (
                        <button type="button" onClick={() => void handleRideAction(r.ride_id, 'complete')} className="btn-3d px-3 py-1.5 rounded text-xs font-semibold cursor-pointer">
                          <CheckCircle2 className="w-3 h-3 inline mr-1" /> Complete Trip
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
