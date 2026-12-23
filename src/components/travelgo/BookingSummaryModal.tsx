import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import { downloadBookingReceipt } from '../../lib/receipt.ts';
import type { Booking } from '../../types.ts';

interface BookingSummaryModalProps {
  booking: Booking;
  onClose: () => void;
  onOpenMyBookings?: () => void;
  onCancelled?: (bookingId: string) => void;
}

export function BookingSummaryModal({
  booking,
  onClose,
  onOpenMyBookings,
  onCancelled,
}: BookingSummaryModalProps) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(booking.booking_status);

  const handleConfirmCancel = async () => {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/bookings/${booking.booking_id}`, { method: 'DELETE' });
      setStatus('Cancelled');
      setConfirmingCancel(false);
      onCancelled?.(booking.booking_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel reservation.');
    } finally {
      setBusy(false);
    }
  };

  const btype = booking.booking_type || 'package';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Booking summary ${booking.booking_id}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#A5E8F5]/28 bg-[#0e1f33] text-[#F7FAFC] shadow-2xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#A5E8F5]/15">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#A5E8F5]/80 mb-1">
              <span className="capitalize">{btype} Booking</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{booking.booking_id}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">{booking.package_title}</h2>
            <p className="text-xs text-slate-400 mt-1">
              Created <span className="font-mono">{booking.created_at}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close summary"
            className="p-2 rounded-lg border border-[#A5E8F5]/20 text-slate-300 hover:text-white hover:border-[#A5E8F5]/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg border border-rose-800 bg-rose-950/60 text-rose-200 text-sm">{error}</div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 border-b border-[#A5E8F5]/15 text-sm">
          <div>
            <span className="block text-xs text-slate-400 mb-0.5">Status</span>
            <span
              className={`font-semibold ${
                status === 'Cancelled' ? 'text-rose-300' : status === 'Pending' ? 'text-amber-300' : 'text-sky-300'
              }`}
            >
              {status}
            </span>
          </div>
          <div>
            <span className="block text-xs text-slate-400 mb-0.5">Lead Traveller</span>
            <span className="text-white font-medium">{booking.traveller_name}</span>
          </div>
          <div>
            <span className="block text-xs text-slate-400 mb-0.5">Contact Email</span>
            <span className="text-slate-200">{booking.traveller_email}</span>
          </div>

          {(btype === 'flight' || btype === 'train' || btype === 'bus') && (
            <>
              <div>
                <span className="block text-xs text-slate-400 mb-0.5">Route</span>
                <span className="text-white font-medium">{booking.route_label}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400 mb-0.5">Departure</span>
                <span className="font-mono tabular-nums text-white">
                  {booking.travel_date} · {booking.departure_time} – {booking.arrival_time}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-400 mb-0.5">Selected Seats</span>
                <span className="font-mono tabular-nums text-[#FF9F43] font-semibold">
                  {booking.selected_seats?.join(', ') || '—'}
                </span>
              </div>
            </>
          )}

          {btype === 'hotel' && (
            <>
              <div>
                <span className="block text-xs text-slate-400 mb-0.5">Hotel Location</span>
                <span className="text-white font-medium">{booking.hotel_city}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400 mb-0.5">Stay Dates</span>
                <span className="font-mono tabular-nums text-white">
                  {booking.check_in} → {booking.check_out} ({booking.nights} nights)
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-400 mb-0.5">Room &amp; Guests</span>
                <span className="text-white">
                  {booking.room_type} × {booking.rooms} rm · {booking.number_of_travellers} guest(s)
                </span>
              </div>
            </>
          )}

          {btype === 'package' && (
            <>
              <div>
                <span className="block text-xs text-slate-400 mb-0.5">Travel Date</span>
                <span className="font-mono tabular-nums text-white">{booking.travel_date}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-400 mb-0.5">Travellers</span>
                <span className="font-mono tabular-nums text-white">{booking.number_of_travellers}</span>
              </div>
            </>
          )}

          {booking.special_requests && (
            <div className="sm:col-span-2">
              <span className="block text-xs text-slate-400 mb-0.5">Special Requests</span>
              <span className="text-slate-200">{booking.special_requests}</span>
            </div>
          )}
        </div>

        <div className="py-4 space-y-2 text-sm border-b border-[#A5E8F5]/15">
          <div className="flex justify-between">
            <span className="text-slate-400">Subtotal</span>
            <span className="font-mono tabular-nums">{formatCurrency(booking.subtotal ?? booking.total_price)}</span>
          </div>
          {booking.discount_amount && booking.discount_amount > 0 ? (
            <div className="flex justify-between text-emerald-300">
              <span>Discount ({booking.coupon_code})</span>
              <span className="font-mono tabular-nums">-{formatCurrency(booking.discount_amount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-lg font-bold text-white pt-2">
            <span>Total Paid</span>
            <span className="font-mono tabular-nums">{formatCurrency(booking.total_price)}</span>
          </div>
        </div>

        <div className="pt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadBookingReceipt(booking)}
              className="btn-3d px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Download Voucher
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-3d-outline inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#A5E8F5]/25 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            {onOpenMyBookings && (
              <button
                type="button"
                onClick={onOpenMyBookings}
                className="btn-3d-outline px-3.5 py-2 rounded-lg border border-[#A5E8F5]/25 text-xs font-semibold text-[#A5E8F5] cursor-pointer"
              >
                My Bookings
              </button>
            )}
          </div>

          {status !== 'Cancelled' && (
            <div className="flex items-center gap-2">
              {confirmingCancel ? (
                <>
                  <span className="text-xs text-rose-300">Release seats/rooms?</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirmCancel()}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Cancelling...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingCancel(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 text-xs cursor-pointer"
                  >
                    Keep
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingCancel(true)}
                  className="px-3.5 py-2 rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-950/50 text-xs font-semibold cursor-pointer"
                >
                  Cancel Booking
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
