import { useEffect, useState } from 'react';
import { Calendar, Car, Download, FileText, Tag, Users } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import { downloadBookingReceipt, downloadRideReceipt } from '../../lib/receipt.ts';
import type { Booking, RideBooking } from '../../types.ts';
import { SafeImage } from './SafeImage.tsx';
import { Reveal3D } from './Reveal3D.tsx';
import { BookingSummaryModal } from './BookingSummaryModal.tsx';
import type { HubTab } from './TravelHubPage.tsx';

interface MyBookingsPageProps {
  onBrowsePackages: () => void;
  onOpenHub?: (tab: HubTab) => void;
  onBookingChanged: () => void;
}

export function MyBookingsPage({ onBrowsePackages, onOpenHub, onBookingChanged }: MyBookingsPageProps) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rides, setRides] = useState<RideBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [summaryBooking, setSummaryBooking] = useState<Booking | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const loadBookings = () => {
    setLoading(true);
    Promise.all([
      apiRequest<{ bookings: Booking[] }>('/api/bookings'),
      apiRequest<{ rides: RideBooking[] }>('/api/rides'),
    ])
      .then(([bk, rd]) => {
        setBookings(bk.bookings);
        setRides(rd.rides || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load bookings.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const handleCancel = async (bookingId: string) => {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/bookings/${bookingId}`, { method: 'DELETE' });
      setConfirmCancelId(null);
      setMessage(`Reservation ${bookingId} cancelled and seats/rooms restored.`);
      loadBookings();
      onBookingChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel reservation.');
    }
  };

  const handleCancelRide = async (rideId: string) => {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/rides/${rideId}`, { method: 'DELETE' });
      setMessage(`Ride booking ${rideId} cancelled.`);
      loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel ride.');
    }
  };

  const statusColor = (status: Booking['booking_status']) => {
    if (status === 'Confirmed' || status === 'Completed') return 'text-sky-400';
    if (status === 'Cancelled') return 'text-rose-400';
    return 'text-amber-400';
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-4xl font-bold text-white mb-1">My Bookings</h1>
          <p className="text-slate-400">Track status progress, download confirmation vouchers, or cancel active reservations.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {onOpenHub && (
            <button
              type="button"
              onClick={() => onOpenHub('flight')}
              className="btn-3d-outline px-4 py-2.5 rounded-lg border border-[#A5E8F5]/30 text-sm font-semibold text-[#A5E8F5] hover:border-[#39A9DB] cursor-pointer"
            >
              Book Flight / Train / Bus / Hotel
            </button>
          )}
          <button
            type="button"
            onClick={onBrowsePackages}
            className="btn-3d px-4 py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Book Package
          </button>
        </div>
      </div>

      {message && <div className="mb-5 p-3.5 rounded-lg border border-sky-800 bg-sky-950/40 text-sky-200 text-sm">{message}</div>}
      {error && <div className="mb-5 p-3.5 rounded-lg border border-rose-900 bg-rose-950/40 text-rose-200 text-sm">{error}</div>}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-slate-900 border border-[#1E3250]" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="tg-glass rounded-xl p-12 text-center">
          <p className="text-slate-400 mb-5">No reservations yet. Book a flight, train, bus, hotel, or vacation package in one place.</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {onOpenHub && (
              <button type="button" onClick={() => onOpenHub('flight')} className="btn-3d-sunset px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer">
                Book Travel &amp; Hotels
              </button>
            )}
            <button type="button" onClick={onBrowsePackages} className="btn-3d px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer">
              Explore Packages
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {bookings.map((b, idx) => (
            <Reveal3D key={b.booking_id} delay={idx * 65}>
              <article className="group tg-glass flex flex-col sm:flex-row rounded-xl overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:border-sky-400/50 hover:shadow-[0_18px_36px_-18px_rgba(14,165,233,0.4)]">
                <div className="sm:w-44 h-40 sm:h-auto shrink-0 bg-slate-900 overflow-hidden">
                  <SafeImage
                    src={b.destination_image}
                    alt={b.package_title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-mono text-slate-400">
                      <span className="capitalize text-[#A5E8F5] font-sans font-semibold mr-1.5">{b.booking_type || 'package'}</span>
                      · {b.booking_id}
                    </span>
                    <span className={`font-semibold ${statusColor(b.booking_status)}`}>{b.booking_status}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-white">{b.package_title}</h2>
                  <div className="text-xs text-slate-400 mb-3">
                    {b.origin && b.destination ? `${b.origin} → ${b.destination}` : b.destination_name}
                  </div>

                  {/* Mini Status Progress */}
                  {b.booking_status !== 'Cancelled' && (
                    <div className="flex items-center gap-1.5 mb-3">
                      {['Pending', 'Confirmed', 'Completed'].map((st, sIdx) => {
                        const activeIdx = b.booking_status === 'Completed' ? 2 : b.booking_status === 'Confirmed' ? 1 : 0;
                        return (
                          <div key={st} className={`h-1 flex-1 rounded-full ${sIdx <= activeIdx ? 'bg-sky-400' : 'bg-slate-800'}`} />
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300 mb-3">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-sky-400" />
                      {b.booking_type === 'hotel' && b.check_in && b.check_out
                        ? `${b.check_in} → ${b.check_out}`
                        : b.travel_date}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Users className="w-3.5 h-3.5 text-sky-400" />
                      {b.booking_type === 'hotel' && b.rooms ? `${b.rooms} rm · ${b.number_of_travellers}` : b.number_of_travellers}
                    </span>
                    {b.selected_seats && b.selected_seats.length > 0 && (
                      <span className="font-mono text-[#A5E8F5]">
                        Seats: {b.selected_seats.join(', ')}
                      </span>
                    )}
                    {b.coupon_code && (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-mono">
                        <Tag className="w-3 h-3" />
                        {b.coupon_code}
                      </span>
                    )}
                  </div>

                  <div className="mt-auto pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono tabular-nums font-bold text-white">
                      {formatCurrency(b.total_price)}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSummaryBooking(b)}
                        className="btn-3d-outline inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-[#A5E8F5] hover:border-[#39A9DB] cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Summary
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadBookingReceipt(b)}
                        aria-label={`Download receipt ${b.booking_id}`}
                        className="btn-3d-outline inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-sky-300 hover:border-sky-400 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Voucher
                      </button>
                      {b.booking_status !== 'Cancelled' ? (
                        confirmCancelId === b.booking_id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleCancel(b.booking_id)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-rose-600 text-white hover:bg-rose-500 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(null)}
                              className="px-2 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(b.booking_id)}
                            className="btn-3d-outline px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-slate-300 hover:border-rose-500 hover:text-rose-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )
                      ) : (
                        <span className="text-[11px] text-slate-500">Released</span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            </Reveal3D>
          ))}
        </div>
      )}

      {/* Vehicle Ride Bookings */}
      <div className="mt-12">
        <div className="flex items-center gap-2 mb-4">
          <Car className="w-5 h-5 text-sky-400" />
          <h2 className="font-display text-2xl font-bold text-white">Vehicle &amp; Ride Bookings ({rides.length})</h2>
        </div>
        {rides.length === 0 ? (
          <div className="tg-glass rounded-xl p-8 text-sm text-slate-400">
            No vehicle rides booked yet. Open the <strong>Map</strong> tab to select pickup/drop-off and compare available vehicles.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {rides.map((r, idx) => (
              <Reveal3D key={r.ride_id} delay={idx * 55}>
                <article className="tg-glass rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-sky-300 font-semibold">{r.ride_id}</span>
                    <span className="font-semibold text-white">{r.status}</span>
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {r.vehicle_name}{' '}
                    {r.is_demo_vehicle && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 ml-1">DEMO DATA</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-300">{r.pickup_address} → {r.drop_address}</div>
                  <div className="text-xs text-slate-400 flex flex-wrap gap-3">
                    <span>Driver: <strong className="text-slate-200">{r.driver_name || 'Unassigned'}</strong></span>
                    <span>Payment: <strong className="text-amber-300">{r.payment_status}</strong></span>
                  </div>
                  <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-white">{formatCurrency(r.total_fare)}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => downloadRideReceipt(r)}
                        className="btn-3d-outline inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-700 text-sky-300 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Receipt
                      </button>
                      {r.status !== 'Cancelled' && r.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => void handleCancelRide(r.ride_id)}
                          className="btn-3d-outline px-2.5 py-1.5 text-xs rounded-md border border-slate-700 text-rose-300 hover:border-rose-500 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              </Reveal3D>
            ))}
          </div>
        )}
      </div>
      {summaryBooking && (
        <BookingSummaryModal
          booking={summaryBooking}
          onClose={() => setSummaryBooking(null)}
          onCancelled={(bookingId) => {
            setMessage(`Reservation ${bookingId} cancelled and seats/rooms restored.`);
            loadBookings();
            onBookingChanged();
          }}
        />
      )}
    </section>
  );
}
