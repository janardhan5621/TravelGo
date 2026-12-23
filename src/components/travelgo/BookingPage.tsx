import { useEffect, useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, CheckCircle2, Download, Tag, Users } from 'lucide-react';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import { downloadBookingReceipt } from '../../lib/receipt.ts';
import type { Booking, NotificationItem, TravelPackage, TravellerDetail, User } from '../../types.ts';
import { SafeImage } from './SafeImage.tsx';

interface BookingPageProps {
  pkg: TravelPackage;
  user: User | null;
  initialCoupon?: string;
  onBack: () => void;
  onRequireAuth: () => void;
  onBookingCreated: (booking: Booking) => void;
}

export function BookingPage({ pkg, user, initialCoupon, onBack, onRequireAuth, onBookingCreated }: BookingPageProps) {
  const [travellerName, setTravellerName] = useState(user?.name || '');
  const [travellerEmail, setTravellerEmail] = useState(user?.email || '');
  const [travellerPhone, setTravellerPhone] = useState(user?.phone || '');
  const [travelDate, setTravelDate] = useState(pkg.start_date || '2026-06-15');
  const [travellersCount, setTravellersCount] = useState(2);
  const [guestList, setGuestList] = useState<TravellerDetail[]>([
    { name: user?.name || '', age: undefined, email: user?.email || '' },
    { name: '', age: undefined, email: '' },
  ]);
  const [couponCode, setCouponCode] = useState(initialCoupon || '');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; title: string } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [couponError, setCouponError] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<{ booking: Booking; notification: NotificationItem } | null>(null);

  const safeCount = Math.max(1, Math.min(pkg.availability || 1, travellersCount));
  const subtotal = pkg.price * safeCount;
  const discount = appliedCoupon ? Math.min(appliedCoupon.discount, subtotal) : 0;
  const totalEstimate = Math.max(0, subtotal - discount);

  useEffect(() => {
    setGuestList((prev) => {
      const next = [...prev];
      while (next.length < safeCount) {
        next.push({ name: '', age: undefined, email: '' });
      }
      return next.slice(0, safeCount);
    });
  }, [safeCount]);

  useEffect(() => {
    if (appliedCoupon) {
      // Re-validate coupon automatically when traveller count changes
      apiRequest<{ discount_amount: number; coupon: { code: string; title: string } }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: appliedCoupon.code, subtotal }),
      })
        .then((res) => {
          setAppliedCoupon({ code: res.coupon.code, discount: res.discount_amount, title: res.coupon.title });
          setCouponError('');
        })
        .catch(() => {
          setAppliedCoupon(null);
          setCouponMsg('');
        });
    }
  }, [subtotal]);

  const updateGuest = (idx: number, field: keyof TravellerDetail, value: string) => {
    setGuestList((prev) =>
      prev.map((g, i) =>
        i === idx
          ? {
              ...g,
              [field]: field === 'age' ? (value ? Number(value) : undefined) : value,
            }
          : g
      )
    );
  };

  const handleApplyCoupon = async () => {
    setCouponError('');
    setCouponMsg('');
    if (!couponCode.trim()) {
      setAppliedCoupon(null);
      return;
    }
    try {
      const res = await apiRequest<{ discount_amount: number; coupon: { code: string; title: string } }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: couponCode.trim(), subtotal }),
        }
      );
      setAppliedCoupon({ code: res.coupon.code, discount: res.discount_amount, title: res.coupon.title });
      setCouponMsg(`Applied ${res.coupon.code}: saved ${formatCurrency(res.discount_amount)}`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<{ booking: Booking; notification: NotificationItem }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          package_id: pkg.package_id,
          traveller_name: travellerName,
          traveller_email: travellerEmail,
          traveller_phone: travellerPhone,
          travellers: guestList.map((g, idx) =>
            idx === 0 && !g.name.trim() ? { ...g, name: travellerName, email: travellerEmail } : g
          ),
          travel_date: travelDate,
          number_of_travellers: safeCount,
          coupon_code: appliedCoupon?.code || '',
          special_requests: specialRequests,
        }),
      });
      setConfirmed(res);
      onBookingCreated(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmed) {
    const b = confirmed.booking;
    return (
      <section className="max-w-3xl mx-auto px-6 py-14">
        <div className="tg-confirm-pop tg-glass-strong rounded-2xl p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2.5 text-sky-400 mb-2">
                <CheckCircle2 className="w-7 h-7" />
                <h1 className="font-display text-3xl font-bold text-white">Booking Confirmed</h1>
              </div>
              <p className="text-slate-300 text-sm">
                Reference number: <span className="font-mono font-bold text-sky-300">{b.booking_id}</span>
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white shrink-0">
              <QRCodeSVG value={`TravelGo:${b.booking_id}:${b.travel_date}`} size={76} />
            </div>
          </div>

          {/* Status Tracker */}
          <div className="flex items-center gap-2 text-xs mb-6">
            {['Pending', 'Confirmed', 'Completed'].map((step, i) => (
              <div key={step} className="flex-1 flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${i <= 1 ? 'bg-sky-400' : 'bg-slate-700'}`} />
                <span className={i <= 1 ? 'text-sky-200 font-semibold' : 'text-slate-500'}>{step}</span>
                {i < 2 && <div className={`flex-1 h-0.5 ${i === 0 ? 'bg-sky-500/70' : 'bg-slate-800'}`} />}
              </div>
            ))}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 border-y border-slate-800 text-sm mb-6">
            <div><dt className="text-slate-400 text-xs">Package</dt><dd className="font-semibold text-white mt-0.5">{b.package_title}</dd></div>
            <div><dt className="text-slate-400 text-xs">Travel Date</dt><dd className="font-mono text-white mt-0.5">{b.travel_date}</dd></div>
            <div><dt className="text-slate-400 text-xs">Lead Traveller</dt><dd className="font-medium text-white mt-0.5">{b.traveller_name}</dd></div>
            <div><dt className="text-slate-400 text-xs">Travellers</dt><dd className="font-mono tabular-nums text-white mt-0.5">{b.number_of_travellers}</dd></div>
            {(b.discount_amount || 0) > 0 && (
              <div><dt className="text-slate-400 text-xs">Coupon Applied ({b.coupon_code})</dt><dd className="font-mono text-emerald-400 font-semibold mt-0.5">-{formatCurrency(b.discount_amount || 0)}</dd></div>
            )}
            <div><dt className="text-slate-400 text-xs">Verified Total</dt><dd className="font-mono tabular-nums font-bold text-white mt-0.5">{formatCurrency(b.total_price)}</dd></div>
          </dl>

          <div className="p-4 rounded-xl bg-[#081222] border border-slate-800 text-sm mb-6">
            <div className="font-semibold text-white mb-1">
              Notification ({confirmed.notification.channel === 'aws-sns' ? 'Amazon SNS' : 'Local Demo Simulation'})
            </div>
            <p className="text-slate-300 text-xs leading-relaxed">{confirmed.notification.message}</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => downloadBookingReceipt(b)}
              className="btn-3d inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download Confirmation
            </button>
            <button
              type="button"
              onClick={onBack}
              className="btn-3d-outline px-5 py-2.5 rounded-lg border border-slate-700 text-slate-200 hover:border-sky-400 text-sm font-semibold cursor-pointer"
            >
              View My Bookings
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-6 py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-sky-300 mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Packages
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 tg-glass rounded-xl overflow-hidden">
          <div className="aspect-[4/3] bg-slate-900">
            <SafeImage src={pkg.destination_image} alt={pkg.title} className="w-full h-full object-cover" />
          </div>
          <div className="p-6">
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1.5">
              <span>{pkg.destination_name}</span>
              <span aria-hidden="true">·</span>
              <span>{pkg.duration_label}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{pkg.availability} seats left</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white mb-2">{pkg.title}</h1>
            <p className="text-sm text-slate-300 mb-4">{pkg.description}</p>
            <div className="pt-4 border-t border-slate-800">
              <div className="text-xs font-semibold text-slate-400 mb-2">Included in this package</div>
              <ul className="space-y-1 text-sm text-slate-300">
                {pkg.inclusions.map((inc) => (
                  <li key={inc}>• {inc}</li>
                ))}
              </ul>
            </div>
            <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between text-sm">
              <span className="text-slate-400">Rate per traveller</span>
              <span className="font-mono tabular-nums font-semibold text-white">{formatCurrency(pkg.price)}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 tg-glass rounded-xl p-7">
          <h2 className="font-display text-2xl font-bold text-white mb-1">Traveller &amp; Booking Details</h2>
          <p className="text-sm text-slate-400 mb-6">
            Add guest information, apply a discount coupon, and confirm your booking with server-verified pricing.
          </p>

          {!user && (
            <div className="mb-5 p-4 rounded-lg bg-amber-950/40 border border-amber-800 text-amber-200 text-sm flex items-center justify-between gap-4">
              <span>Sign in or create an account to confirm this reservation.</span>
              <button type="button" onClick={onRequireAuth} className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer">
                Sign In
              </button>
            </div>
          )}

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-200 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="bk-name" className="block text-xs font-medium text-slate-400 mb-1.5">Lead traveller name</label>
                <input id="bk-name" type="text" required value={travellerName} onChange={(e) => setTravellerName(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              </div>
              <div>
                <label htmlFor="bk-email" className="block text-xs font-medium text-slate-400 mb-1.5">Confirmation email</label>
                <input id="bk-email" type="email" required value={travellerEmail} onChange={(e) => setTravellerEmail(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="bk-phone" className="block text-xs font-medium text-slate-400 mb-1.5">Phone</label>
                <input id="bk-phone" type="tel" value={travellerPhone} onChange={(e) => setTravellerPhone(e.target.value)} placeholder="+1 555 0100" className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              </div>
              <div>
                <label htmlFor="bk-date" className="block text-xs font-medium text-slate-400 mb-1.5">Travel date</label>
                <input id="bk-date" type="date" required value={travelDate} onChange={(e) => setTravelDate(e.target.value)} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
              </div>
              <div>
                <label htmlFor="bk-count" className="block text-xs font-medium text-slate-400 mb-1.5">Travellers</label>
                <input id="bk-count" type="number" min={1} max={Math.max(1, pkg.availability)} required value={travellersCount} onChange={(e) => setTravellersCount(Number(e.target.value))} className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums" />
              </div>
            </div>

            {/* Multiple Traveller Details */}
            {safeCount > 1 && (
              <div className="rounded-xl border border-slate-800 bg-[#081222] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                  <Users className="w-3.5 h-3.5" />
                  <span>Additional Traveller Details</span>
                </div>
                {guestList.map((guest, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <span className="sm:col-span-2 text-[11px] text-slate-400">Guest {idx + 1}</span>
                    <input
                      type="text"
                      placeholder={idx === 0 ? travellerName || 'Lead traveller' : 'Full name'}
                      value={guest.name}
                      onChange={(e) => updateGuest(idx, 'name', e.target.value)}
                      className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                    />
                    <input
                      type="number"
                      min={0}
                      max={120}
                      placeholder="Age"
                      value={guest.age ?? ''}
                      onChange={(e) => updateGuest(idx, 'age', e.target.value)}
                      className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100 tabular-nums"
                    />
                    <input
                      type="email"
                      placeholder="Email (optional)"
                      value={guest.email || ''}
                      onChange={(e) => updateGuest(idx, 'email', e.target.value)}
                      className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Coupon Code */}
            <div className="rounded-xl border border-slate-800 bg-[#081222] p-4">
              <label htmlFor="bk-coupon" className="flex items-center gap-1.5 text-xs font-semibold text-sky-300 mb-2">
                <Tag className="w-3.5 h-3.5" />
                Discount Coupon Code (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  id="bk-coupon"
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="OCEAN15, WELCOME100, GRAND20"
                  className="flex-1 px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => void handleApplyCoupon()}
                  className="btn-3d-outline px-4 py-2 rounded-lg border border-sky-500/50 text-xs font-semibold text-sky-300 hover:bg-sky-950/50 cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {couponMsg && <div className="text-xs text-emerald-400 mt-2">{couponMsg}</div>}
              {couponError && <div className="text-xs text-rose-400 mt-2">{couponError}</div>}
            </div>

            <div>
              <label htmlFor="bk-req" className="block text-xs font-medium text-slate-400 mb-1.5">Special requests (optional)</label>
              <textarea id="bk-req" rows={2} value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} placeholder="Dietary preferences, late arrival, accessible room..." className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-700 bg-[#060D1A] text-slate-100" />
            </div>

            <div className="pt-5 border-t border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Subtotal ({formatCurrency(pkg.price)} × {safeCount})</span>
                <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex items-center justify-between text-xs text-emerald-400">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">-{formatCurrency(discount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2">
                <span className="text-sm font-semibold text-white">Total Due</span>
                <span className="font-mono tabular-nums text-2xl font-bold text-white">
                  {formatCurrency(totalEstimate)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || pkg.availability < 1}
              className="btn-3d w-full py-3 rounded-lg disabled:opacity-50 text-sm font-semibold cursor-pointer"
            >
              {submitting ? 'Confirming reservation...' : user ? 'Confirm Booking' : 'Sign In to Confirm'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
