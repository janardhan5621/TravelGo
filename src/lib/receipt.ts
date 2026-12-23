import type { Booking } from '../types.ts';
import { formatCurrency } from './api.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadBookingReceipt(booking: Booking): void {
  const travellersRows = (booking.travellers && booking.travellers.length > 0
    ? booking.travellers
    : [{ name: booking.traveller_name, email: booking.traveller_email }]
  )
    .map(
      (t, idx) =>
        `<tr><td>${idx + 1}. ${escapeHtml(t.name)}</td><td>${t.age ? `${t.age} yrs` : '—'}</td><td>${escapeHtml(t.email || '—')}</td></tr>`
    )
    .join('');

  const subtotal = booking.subtotal ?? booking.unit_price * booking.number_of_travellers;
  const discount = booking.discount_amount ?? 0;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>TravelGo Booking Confirmation - ${escapeHtml(booking.booking_id)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f1f5f9; color: #0f172a; margin: 0; padding: 32px; }
  .card { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 14px; overflow: hidden; }
  .head { background: #07192f; color: #fff; padding: 24px 28px; display: flex; justify-content: space-between; align-items: center; }
  .head h1 { margin: 0; font-size: 22px; }
  .ref { font-family: monospace; font-size: 14px; color: #38bdf8; }
  .body { padding: 24px 28px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
  .label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
  .val { font-size: 15px; font-weight: 600; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; }
  th { background: #f8fafc; color: #475569; font-weight: 600; }
  .totals { margin-top: 20px; border-top: 2px solid #e2e8f0; padding-top: 14px; font-size: 14px; }
  .row { display: flex; justify-content: space-between; margin-bottom: 6px; }
  .grand { font-size: 18px; font-weight: 700; color: #0369a1; margin-top: 8px; }
  .foot { background: #f8fafc; padding: 14px 28px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; }
</style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div><h1>TravelGo Booking Confirmation</h1><div style="font-size:12px;color:#cbd5e1;margin-top:4px;">Cloud-Based Travel Booking System</div></div>
      <div class="ref">${escapeHtml(booking.booking_id)}</div>
    </div>
    <div class="body">
      <div class="grid">
        <div><div class="label">Package</div><div class="val">${escapeHtml(booking.package_title)}</div></div>
        <div><div class="label">Status</div><div class="val">${escapeHtml(booking.booking_status)}</div></div>
        <div><div class="label">Destination</div><div class="val">${escapeHtml(booking.destination_name || '—')}</div></div>
        <div><div class="label">Travel Date</div><div class="val">${escapeHtml(booking.travel_date)}</div></div>
        <div><div class="label">Lead Traveller</div><div class="val">${escapeHtml(booking.traveller_name)}</div></div>
        <div><div class="label">Contact Email</div><div class="val">${escapeHtml(booking.traveller_email)}</div></div>
      </div>

      <div class="label">Travellers (${booking.number_of_travellers})</div>
      <table>
        <thead><tr><th>Name</th><th>Age</th><th>Email</th></tr></thead>
        <tbody>${travellersRows}</tbody>
      </table>

      ${booking.special_requests ? `<div style="margin-top:16px;"><div class="label">Special Requests</div><div style="font-size:13px;margin-top:4px;">${escapeHtml(booking.special_requests)}</div></div>` : ''}

      <div class="totals">
        <div class="row"><span>Subtotal (${booking.number_of_travellers} × ${formatCurrency(booking.unit_price)})</span><span>${formatCurrency(subtotal)}</span></div>
        ${discount > 0 ? `<div class="row" style="color:#0f766e;"><span>Coupon Discount ${booking.coupon_code ? `(${escapeHtml(booking.coupon_code)})` : ''}</span><span>-${formatCurrency(discount)}</span></div>` : ''}
        <div class="row grand"><span>Total Paid / Verified</span><span>${formatCurrency(booking.total_price)}</span></div>
      </div>
    </div>
    <div class="foot">Issued: ${escapeHtml(booking.created_at)} · Present this reference at check-in or print to PDF.</div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TravelGo-${booking.booking_id}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadRideReceipt(ride: import('../types.ts').RideBooking): void {
  const f = ride.fare_breakdown;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>TravelGo Ride Receipt - ${escapeHtml(ride.ride_id)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f1f5f9; color: #0f172a; margin: 0; padding: 32px; }
  .card { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 14px; overflow: hidden; }
  .head { background: #07192f; color: #fff; padding: 22px 26px; display: flex; justify-content: space-between; align-items: center; }
  .ref { font-family: monospace; font-size: 14px; color: #38bdf8; }
  .body { padding: 24px 26px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 18px; }
  .label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
  .val { font-size: 14px; font-weight: 600; margin-top: 2px; }
  .totals { border-top: 2px solid #e2e8f0; padding-top: 12px; font-size: 14px; }
  .row { display: flex; justify-content: space-between; margin-bottom: 6px; }
  .grand { font-size: 18px; font-weight: 700; color: #0369a1; margin-top: 8px; }
  .foot { background: #f8fafc; padding: 12px 26px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; }
</style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div><h1 style="margin:0;font-size:20px;">TravelGo Ride Receipt</h1><div style="font-size:12px;color:#cbd5e1;margin-top:3px;">Smart Mobility Booking</div></div>
      <div class="ref">${escapeHtml(ride.ride_id)}</div>
    </div>
    <div class="body">
      <div class="grid">
        <div><div class="label">Status</div><div class="val">${escapeHtml(ride.status)}</div></div>
        <div><div class="label">Payment Status</div><div class="val">${escapeHtml(ride.payment_status)}</div></div>
        <div><div class="label">Vehicle</div><div class="val">${escapeHtml(ride.vehicle_name)} (${escapeHtml(ride.vehicle_category.toUpperCase())})</div></div>
        <div><div class="label">Driver</div><div class="val">${escapeHtml(ride.driver_name || 'Unassigned')}</div></div>
        <div><div class="label">Pickup</div><div class="val">${escapeHtml(ride.pickup_address)}</div></div>
        <div><div class="label">Destination</div><div class="val">${escapeHtml(ride.drop_address)}</div></div>
        <div><div class="label">Estimated Distance</div><div class="val">${ride.distance_km} km</div></div>
        <div><div class="label">Estimated Duration</div><div class="val">${ride.estimated_duration_min} min</div></div>
      </div>
      <div class="totals">
        <div class="row"><span>Base fare</span><span>${formatCurrency(f.base_fare)}</span></div>
        <div class="row"><span>Distance fare</span><span>${formatCurrency(f.distance_fare)}</span></div>
        <div class="row"><span>Time fare</span><span>${formatCurrency(f.time_fare)}</span></div>
        <div class="row"><span>Taxes &amp; fees</span><span>${formatCurrency(f.taxes_fees)}</span></div>
        ${f.discount_amount > 0 ? `<div class="row" style="color:#0f766e;"><span>Coupon (${escapeHtml(f.coupon_code || '')})</span><span>-${formatCurrency(f.discount_amount)}</span></div>` : ''}
        <div class="row grand"><span>Total Fare (${escapeHtml(ride.payment_status)})</span><span>${formatCurrency(ride.total_fare)}</span></div>
      </div>
    </div>
    <div class="foot">Booked: ${escapeHtml(ride.created_at)} · ${ride.is_demo_vehicle ? 'DEMO DATA vehicle — ' : ''}Receipt generated by TravelGo.</div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TravelGo-${ride.ride_id}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
