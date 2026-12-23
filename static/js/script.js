async function tgRequest(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed. Please try again.');
  }
  return data;
}

function showNotice(el, message, type = 'success') {
  if (!el) return;
  el.textContent = message;
  el.className = `notice ${type === 'error' ? 'notice-error' : 'notice-success'}`;
  el.classList.remove('hidden');
}

function formatMoney(amount) {
  return '$' + Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

document.addEventListener('DOMContentLoaded', () => {
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await tgRequest('/api/logout', { method: 'POST' });
      window.location.href = '/';
    });
  }

  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const notice = document.getElementById('form-notice');
      try {
        const res = await tgRequest('/api/login', {
          method: 'POST',
          body: JSON.stringify({
            email: loginForm.email.value,
            password: loginForm.password.value,
          }),
        });
        window.location.href = res.user.role === 'admin' ? '/admin' : '/my-bookings';
      } catch (err) {
        showNotice(notice, err.message, 'error');
      }
    });
  }

  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const notice = document.getElementById('form-notice');
      try {
        await tgRequest('/api/register', {
          method: 'POST',
          body: JSON.stringify({
            name: registerForm.name.value,
            email: registerForm.email.value,
            phone: registerForm.phone.value,
            password: registerForm.password.value,
          }),
        });
        window.location.href = '/packages';
      } catch (err) {
        showNotice(notice, err.message, 'error');
      }
    });
  }

  const bookingForm = document.getElementById('booking-form');
  if (bookingForm) {
    const unitPrice = Number(bookingForm.dataset.unitPrice || 0);
    const travellersInput = bookingForm.number_of_travellers;
    const totalEl = document.getElementById('booking-total');
    const recalc = () => {
      const count = Math.max(1, parseInt(travellersInput.value || '1', 10));
      if (totalEl) totalEl.textContent = formatMoney(unitPrice * count);
    };
    travellersInput.addEventListener('input', recalc);
    recalc();

    bookingForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const notice = document.getElementById('form-notice');
      try {
        const res = await tgRequest('/api/bookings', {
          method: 'POST',
          body: JSON.stringify({
            package_id: bookingForm.dataset.packageId,
            traveller_name: bookingForm.traveller_name.value,
            traveller_email: bookingForm.traveller_email.value,
            traveller_phone: bookingForm.traveller_phone.value,
            travel_date: bookingForm.travel_date.value,
            number_of_travellers: Number(bookingForm.number_of_travellers.value),
            special_requests: bookingForm.special_requests.value,
          }),
        });
        showNotice(notice, `Booking ${res.booking.booking_id} confirmed. Redirecting to your bookings...`);
        setTimeout(() => { window.location.href = '/my-bookings'; }, 1000);
      } catch (err) {
        showNotice(notice, err.message, 'error');
      }
    });
  }

  document.querySelectorAll('[data-cancel-booking]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-cancel-booking');
      const notice = document.getElementById('bookings-notice');
      try {
        await tgRequest(`/api/bookings/${id}`, { method: 'DELETE' });
        showNotice(notice, `Booking ${id} cancelled.`);
        setTimeout(() => window.location.reload(), 600);
      } catch (err) {
        showNotice(notice, err.message, 'error');
      }
    });
  });

  const filterForm = document.getElementById('package-filter-form');
  if (filterForm) {
    filterForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const params = new URLSearchParams(new FormData(filterForm));
      const { packages } = await tgRequest(`/api/packages?${params.toString()}`);
      const grid = document.getElementById('packages-grid');
      if (!grid) return;
      grid.innerHTML = '';
      if (!packages.length) {
        const empty = document.createElement('p');
        empty.textContent = 'No travel packages match your current filters.';
        grid.appendChild(empty);
        return;
      }
      packages.forEach((p) => {
        const card = document.createElement('article');
        card.className = 'card';
        const media = document.createElement('div');
        media.className = 'card-media';
        const img = document.createElement('img');
        img.src = p.destination_image || '/static/images/santorini.jpg';
        img.alt = p.title;
        media.appendChild(img);
        const body = document.createElement('div');
        body.className = 'card-body';
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = `${p.destination_name} · ${p.duration_label || p.duration + ' Days'} · ${p.availability} seats left`;
        const h3 = document.createElement('h3');
        h3.className = 'card-title';
        h3.textContent = p.title;
        const desc = document.createElement('p');
        desc.textContent = p.description;
        const footer = document.createElement('div');
        footer.className = 'card-footer';
        const price = document.createElement('strong');
        price.className = 'mono';
        price.textContent = `${formatMoney(p.price)} / person`;
        const link = document.createElement('a');
        link.href = `/booking/${p.package_id}`;
        link.className = 'btn btn-primary';
        link.textContent = 'Book Package';
        footer.append(price, link);
        body.append(meta, h3, desc, footer);
        card.append(media, body);
        grid.appendChild(card);
      });
    });
  }

  const profileForm = document.getElementById('profile-form');
  if (profileForm) {
    profileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const notice = document.getElementById('form-notice');
      try {
        await tgRequest('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({
            name: profileForm.name.value,
            phone: profileForm.phone.value,
          }),
        });
        showNotice(notice, 'Profile updated.');
      } catch (err) {
        showNotice(notice, err.message, 'error');
      }
    });
  }

  const adminRoot = document.getElementById('admin-dashboard-root');
  if (adminRoot) {
    loadAdminDashboard();
  }
});

async function loadAdminDashboard() {
  const notice = document.getElementById('admin-notice');
  try {
    const [dash, destData, pkgData, bkData] = await Promise.all([
      tgRequest('/api/admin/dashboard'),
      tgRequest('/api/destinations'),
      tgRequest('/api/packages'),
      tgRequest('/api/admin/bookings'),
    ]);
    document.getElementById('stat-users').textContent = dash.stats.total_users;
    document.getElementById('stat-dests').textContent = dash.stats.total_destinations;
    document.getElementById('stat-bookings').textContent = dash.stats.total_bookings;
    document.getElementById('stat-revenue').textContent = formatMoney(dash.stats.total_revenue);

    const bkBody = document.getElementById('admin-bookings-body');
    bkBody.innerHTML = '';
    bkData.bookings.forEach((b) => {
      const tr = document.createElement('tr');
      const cells = [b.booking_id, b.traveller_name, b.package_title, b.travel_date, String(b.number_of_travellers), formatMoney(b.total_price)];
      cells.forEach((val, idx) => {
        const td = document.createElement('td');
        if (idx === 0 || idx === 5) td.className = 'mono';
        td.textContent = val;
        tr.appendChild(td);
      });
      const statusTd = document.createElement('td');
      const sel = document.createElement('select');
      ['Confirmed', 'Pending', 'Completed', 'Cancelled'].forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        if (b.booking_status === s) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', async () => {
        await tgRequest(`/api/admin/bookings/${b.booking_id}`, {
          method: 'PUT',
          body: JSON.stringify({ booking_status: sel.value }),
        });
        showNotice(notice, `Updated ${b.booking_id} to ${sel.value}.`);
      });
      statusTd.appendChild(sel);
      tr.appendChild(statusTd);
      bkBody.appendChild(tr);
    });

    const destSelect = document.getElementById('new-pkg-dest');
    if (destSelect) {
      destSelect.innerHTML = '';
      destData.destinations.forEach((d) => {
        const opt = document.createElement('option');
        opt.value = d.destination_id;
        opt.textContent = `${d.name} (${d.country})`;
        destSelect.appendChild(opt);
      });
    }

    const addDestForm = document.getElementById('add-destination-form');
    if (addDestForm && !addDestForm.dataset.bound) {
      addDestForm.dataset.bound = '1';
      addDestForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await tgRequest('/api/destinations', {
            method: 'POST',
            body: JSON.stringify({
              name: addDestForm.name.value,
              country: addDestForm.country.value,
              description: addDestForm.description.value,
              estimated_budget: Number(addDestForm.estimated_budget.value),
              highlights: addDestForm.highlights.value,
            }),
          });
          addDestForm.reset();
          showNotice(notice, 'Destination created.');
          loadAdminDashboard();
        } catch (err) {
          showNotice(notice, err.message, 'error');
        }
      });
    }

    const addPkgForm = document.getElementById('add-package-form');
    if (addPkgForm && !addPkgForm.dataset.bound) {
      addPkgForm.dataset.bound = '1';
      addPkgForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await tgRequest('/api/packages', {
            method: 'POST',
            body: JSON.stringify({
              destination_id: addPkgForm.destination_id.value,
              title: addPkgForm.title.value,
              description: addPkgForm.description.value,
              price: Number(addPkgForm.price.value),
              duration: Number(addPkgForm.duration.value),
              availability: Number(addPkgForm.availability.value),
              inclusions: addPkgForm.inclusions.value,
            }),
          });
          addPkgForm.reset();
          showNotice(notice, 'Travel package added.');
          loadAdminDashboard();
        } catch (err) {
          showNotice(notice, err.message, 'error');
        }
      });
    }

    document.getElementById('pkg-count-note').textContent = `${pkgData.packages.length} active packages`;
  } catch (err) {
    showNotice(notice, err.message, 'error');
  }
}

// --- TravelGo 3D Card Tilt & Staggered IntersectionObserver Scroll Reveals ---
document.addEventListener('DOMContentLoaded', () => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cards = document.querySelectorAll('.card');

  if (!reduced) {
    cards.forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        const ry = (x - 0.5) * 10;
        const rx = (0.5 - y) * 8;
        card.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px) scale(1.01)`;
        card.style.boxShadow = '0 0 0 1px rgba(56, 189, 248, 0.42), 0 22px 38px -18px rgba(14, 165, 233, 0.4)';
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
        card.style.boxShadow = '';
      });
    });

    const reveals = document.querySelectorAll('.section .card, .stat-box');
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    reveals.forEach((el, idx) => {
      el.classList.add('tg-reveal');
      el.style.transitionDelay = `${Math.min(idx % 6, 5) * 65}ms`;
      io.observe(el);
    });
  }
});
