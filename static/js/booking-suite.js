/* TravelGo Booking Suite interactions: Seat selection, Coupon validation, Hotel filters, Inline cancellation */

document.addEventListener('DOMContentLoaded', () => {
  initHomeSearchRouter();
  initSeatSelection();
  initHotelBooking();
  initHotelPriceSlider();
  initInlineCancellation();
  initPrintSummary();
});

function initHomeSearchRouter() {
  const form = document.getElementById('home-unified-search');
  if (!form) return;
  const modeSelect = document.getElementById('home-mode');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const mode = modeSelect ? modeSelect.value : 'packages';
    const q = (form.q?.value || '').trim();
    const date = (form.date?.value || '').trim();
    const maxBudget = (form.max_budget?.value || '').trim();
    const travellers = (form.travellers?.value || '').trim();

    if (mode === 'hotels') {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (maxBudget) params.set('max_price', maxBudget);
      window.location.href = `/hotels?${params.toString()}`;
      return;
    }
    if (mode === 'bus' || mode === 'train' || mode === 'flight') {
      const params = new URLSearchParams();
      params.set('mode', mode);
      if (q) params.set('destination', q);
      if (date) params.set('date', date);
      if (maxBudget) params.set('max_price', maxBudget);
      window.location.href = `/search?${params.toString()}`;
      return;
    }
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (date) params.set('date', date);
    if (maxBudget) params.set('max_budget', maxBudget);
    if (travellers) params.set('travellers', travellers);
    window.location.href = `/packages?${params.toString()}`;
  });
}

function initSeatSelection() {
  const root = document.getElementById('seat-selection-root');
  if (!root) return;

  const listingId = root.dataset.listingId;
  const unitPrice = Number(root.dataset.unitPrice || 0);
  const selectedSeats = new Set();
  const maxSeats = 8;

  let appliedCouponCode = '';
  let appliedDiscount = 0;

  const seatsEl = document.getElementById('selected-seats-list');
  const countEl = document.getElementById('selected-seat-count');
  const subtotalEl = document.getElementById('seat-subtotal');
  const discountRow = document.getElementById('discount-row');
  const discountEl = document.getElementById('seat-discount');
  const totalEl = document.getElementById('seat-total');
  const noticeEl = document.getElementById('seat-notice');
  const submitBtn = document.getElementById('confirm-seat-booking');

  function updateSummary() {
    const sorted = Array.from(selectedSeats).sort();
    const subtotal = unitPrice * sorted.length;
    const total = Math.max(0, subtotal - appliedDiscount);

    if (seatsEl) seatsEl.textContent = sorted.length ? sorted.join(', ') : 'None selected';
    if (countEl) countEl.textContent = String(sorted.length);
    if (subtotalEl) subtotalEl.textContent = formatMoney(subtotal);
    if (discountRow && discountEl) {
      if (appliedDiscount > 0) {
        discountRow.classList.remove('hidden');
        discountEl.textContent = '-' + formatMoney(appliedDiscount);
      } else {
        discountRow.classList.add('hidden');
      }
    }
    if (totalEl) totalEl.textContent = formatMoney(total);
    if (submitBtn) submitBtn.disabled = sorted.length === 0;
  }

  root.querySelectorAll('.seat-btn').forEach((btn) => {
    if (btn.disabled) return;
    btn.addEventListener('click', () => {
      const seat = btn.dataset.seat;
      if (!seat) return;
      if (selectedSeats.has(seat)) {
        selectedSeats.delete(seat);
        btn.classList.remove('is-selected');
        btn.setAttribute('aria-pressed', 'false');
      } else {
        if (selectedSeats.size >= maxSeats) {
          showNotice(noticeEl, `You can reserve up to ${maxSeats} seats per booking.`, 'error');
          return;
        }
        selectedSeats.add(seat);
        btn.classList.add('is-selected');
        btn.setAttribute('aria-pressed', 'true');
      }
      // Reset coupon when subtotal changes so server/UI remain aligned
      if (appliedCouponCode) {
        appliedCouponCode = '';
        appliedDiscount = 0;
      }
      if (noticeEl) noticeEl.classList.add('hidden');
      updateSummary();
    });
  });

  const applyCouponBtn = document.getElementById('apply-seat-coupon');
  if (applyCouponBtn) {
    applyCouponBtn.addEventListener('click', async () => {
      const input = document.getElementById('seat-coupon-input');
      const code = (input?.value || '').trim().toUpperCase();
      const subtotal = unitPrice * selectedSeats.size;
      if (subtotal <= 0) {
        showNotice(noticeEl, 'Select at least one seat before applying a coupon.', 'error');
        return;
      }
      try {
        const res = await tgRequest('/api/coupons/validate', {
          method: 'POST',
          body: JSON.stringify({ code, subtotal }),
        });
        appliedCouponCode = res.coupon.code;
        appliedDiscount = Number(res.discount_amount || 0);
        showNotice(noticeEl, `Coupon ${appliedCouponCode} applied — saved ${formatMoney(appliedDiscount)}.`);
        updateSummary();
      } catch (err) {
        appliedCouponCode = '';
        appliedDiscount = 0;
        showNotice(noticeEl, err.message, 'error');
        updateSummary();
      }
    });
  }

  const form = document.getElementById('seat-booking-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!selectedSeats.size) {
        showNotice(noticeEl, 'Please choose at least one seat on the seat map.', 'error');
        return;
      }
      try {
        const res = await tgRequest('/api/transport/bookings', {
          method: 'POST',
          body: JSON.stringify({
            listing_id: listingId,
            travel_date: form.travel_date.value,
            seats: Array.from(selectedSeats).sort(),
            traveller_name: form.traveller_name.value,
            traveller_email: form.traveller_email.value,
            traveller_phone: form.traveller_phone.value,
            coupon_code: appliedCouponCode,
            special_requests: form.special_requests.value,
          }),
        });
        showNotice(noticeEl, `Booking ${res.booking.booking_id} confirmed! Loading summary...`);
        setTimeout(() => {
          window.location.href = `/booking-summary/${res.booking.booking_id}`;
        }, 700);
      } catch (err) {
        showNotice(noticeEl, err.message, 'error');
      }
    });
  }

  updateSummary();
}

function initHotelPriceSlider() {
  const slider = document.getElementById('hotel-max-price-range');
  const label = document.getElementById('hotel-max-price-value');
  if (!slider || !label) return;
  const sync = () => {
    label.textContent = formatMoney(slider.value);
  };
  slider.addEventListener('input', sync);
  sync();
}

function initHotelBooking() {
  const form = document.getElementById('hotel-booking-form');
  if (!form) return;

  const hotelId = form.dataset.hotelId;
  const roomSelect = form.room_type;
  const checkInInput = form.check_in;
  const checkOutInput = form.check_out;
  const roomsInput = form.rooms;
  const noticeEl = document.getElementById('hotel-booking-notice');

  const nightsEl = document.getElementById('hotel-nights-count');
  const rateEl = document.getElementById('hotel-nightly-rate');
  const subtotalEl = document.getElementById('hotel-subtotal');
  const discountRow = document.getElementById('hotel-discount-row');
  const discountEl = document.getElementById('hotel-discount');
  const totalEl = document.getElementById('hotel-total');

  let appliedCouponCode = '';
  let appliedDiscount = 0;

  function calcNights() {
    if (!checkInInput.value || !checkOutInput.value) return 0;
    const d1 = new Date(checkInInput.value + 'T00:00:00');
    const d2 = new Date(checkOutInput.value + 'T00:00:00');
    const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 0;
  }

  function currentRate() {
    const opt = roomSelect.options[roomSelect.selectedIndex];
    return Number(opt?.dataset.price || form.dataset.defaultRate || 0);
  }

  function recalc(resetCoupon = false) {
    if (resetCoupon && appliedCouponCode) {
      appliedCouponCode = '';
      appliedDiscount = 0;
    }
    const nights = calcNights();
    const rooms = Math.max(1, parseInt(roomsInput.value || '1', 10));
    const rate = currentRate();
    const subtotal = nights * rooms * rate;
    const total = Math.max(0, subtotal - appliedDiscount);

    if (nightsEl) nightsEl.textContent = String(nights);
    if (rateEl) rateEl.textContent = formatMoney(rate);
    if (subtotalEl) subtotalEl.textContent = formatMoney(subtotal);
    if (discountRow && discountEl) {
      if (appliedDiscount > 0) {
        discountRow.classList.remove('hidden');
        discountEl.textContent = '-' + formatMoney(appliedDiscount);
      } else {
        discountRow.classList.add('hidden');
      }
    }
    if (totalEl) totalEl.textContent = formatMoney(total);
  }

  [roomSelect, checkInInput, checkOutInput, roomsInput].forEach((el) => {
    if (el) el.addEventListener('change', () => recalc(true));
  });

  const couponBtn = document.getElementById('apply-hotel-coupon');
  if (couponBtn) {
    couponBtn.addEventListener('click', async () => {
      const code = (document.getElementById('hotel-coupon-input')?.value || '').trim().toUpperCase();
      const subtotal = calcNights() * Math.max(1, parseInt(roomsInput.value || '1', 10)) * currentRate();
      if (subtotal <= 0) {
        showNotice(noticeEl, 'Choose valid check-in and check-out dates first.', 'error');
        return;
      }
      try {
        const res = await tgRequest('/api/coupons/validate', {
          method: 'POST',
          body: JSON.stringify({ code, subtotal }),
        });
        appliedCouponCode = res.coupon.code;
        appliedDiscount = Number(res.discount_amount || 0);
        showNotice(noticeEl, `Coupon ${appliedCouponCode} applied — saved ${formatMoney(appliedDiscount)}.`);
        recalc(false);
      } catch (err) {
        appliedCouponCode = '';
        appliedDiscount = 0;
        showNotice(noticeEl, err.message, 'error');
        recalc(false);
      }
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await tgRequest('/api/hotels/bookings', {
        method: 'POST',
        body: JSON.stringify({
          hotel_id: hotelId,
          room_type: roomSelect.value,
          check_in: checkInInput.value,
          check_out: checkOutInput.value,
          rooms: Number(roomsInput.value),
          guests: Number(form.guests.value),
          traveller_name: form.traveller_name.value,
          traveller_email: form.traveller_email.value,
          traveller_phone: form.traveller_phone.value,
          coupon_code: appliedCouponCode,
          special_requests: form.special_requests.value,
        }),
      });
      showNotice(noticeEl, `Hotel reservation ${res.booking.booking_id} confirmed! Loading summary...`);
      setTimeout(() => {
        window.location.href = `/booking-summary/${res.booking.booking_id}`;
      }, 700);
    } catch (err) {
      showNotice(noticeEl, err.message, 'error');
    }
  });

  recalc(false);
}

function initInlineCancellation() {
  document.querySelectorAll('[data-cancel-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bookingId = btn.getAttribute('data-cancel-prompt');
      const wrap = document.querySelector(`[data-confirm-wrap="${bookingId}"]`);
      if (!wrap) return;
      btn.classList.add('hidden');
      wrap.classList.remove('hidden');
    });
  });

  document.querySelectorAll('[data-cancel-abort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bookingId = btn.getAttribute('data-cancel-abort');
      const wrap = document.querySelector(`[data-confirm-wrap="${bookingId}"]`);
      const trigger = document.querySelector(`[data-cancel-prompt="${bookingId}"]`);
      if (wrap) wrap.classList.add('hidden');
      if (trigger) trigger.classList.remove('hidden');
    });
  });

  document.querySelectorAll('[data-cancel-confirm]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const bookingId = btn.getAttribute('data-cancel-confirm');
      const notice = document.getElementById('bookings-notice') || document.getElementById('summary-notice');
      try {
        await tgRequest(`/api/bookings/${bookingId}`, { method: 'DELETE' });
        showNotice(notice, `Booking ${bookingId} cancelled and inventory released.`);
        setTimeout(() => window.location.reload(), 650);
      } catch (err) {
        showNotice(notice, err.message, 'error');
      }
    });
  });
}

function initPrintSummary() {
  const printBtn = document.getElementById('print-summary-btn');
  if (printBtn) {
    printBtn.addEventListener('click', () => window.print());
  }
}
