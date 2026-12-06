import { db } from './db.js';
import { searchGeo, fetchWeather, weatherIcon } from './api.js';
import {
  state,
  LS_KEYS,
  getUserName,
  getCurrentTrip,
  getTripStops,
  getActiveStop
} from './state.js';
import { $, esc, formatDateHe, todayISO, toast } from './utils.js';
import { openDateRangePicker } from './datepicker.js';
import { navigate, reloadStateFromDB, renderAll, registerScreenRenderer } from './core.js';

let selectedTripGeo = null;
let selectedStopGeo = null;
let routeMapInstance = null;

export function renderHomeScreen() {
  const container = $('#screen-home');
  if (!container) return;

  const activeTrips = state.trips.filter((t) => !t.archived);
  const archivedTrips = state.trips.filter((t) => t.archived);
  const trip = getCurrentTrip();
  const activeStop = getActiveStop();

  const tripSelectorHtml = activeTrips.length
    ? `<select id="homeTripSelect" class="input">
        ${activeTrips
          .map(
            (t) =>
              `<option value="${t.id}" ${trip && String(t.id) === String(trip.id) ? 'selected' : ''}>${esc(t.name)} (${esc(t.country)})</option>`
          )
          .join('')}
      </select>`
    : `<div class="empty-hero">
        <p class="muted">אין לך עדיין טיול פעיל. צור טיול משלך או טען טיול דוגמה להתנסות מיידית:</p>
        <button type="button" id="loadSampleTripBtn" class="btn secondary">🇮🇹 טען טיול לדוגמה (רומא ופירנצה)</button>
      </div>`;

  const favsCount = trip ? state.favorites.filter((f) => String(f.tripId) === String(trip.id)).length : 0;
  const packItems = trip ? state.packing.filter((p) => String(p.tripId) === String(trip.id)) : [];
  const packDone = packItems.filter((p) => p.done).length;

  const tripSummaryHtml = trip
    ? `<div class="trip-meta">
        <div><strong>${esc(trip.name)}</strong> — ${esc(trip.country)}</div>
        <div class="muted">${formatDateHe(trip.startDate)} ← ${formatDateHe(trip.endDate)}</div>
        <div class="meta-pills">
          ${activeStop ? `<span class="badge-pill">📍 ${esc(activeStop.city)}</span>` : ''}
          ${favsCount ? `<span class="badge-pill">⭐ ${favsCount} שמורים</span>` : ''}
          ${packItems.length ? `<span class="badge-pill">🎒 אריזה ${packDone}/${packItems.length}</span>` : ''}
        </div>
      </div>
      <div class="row-actions">
        ${!trip.archived ? '<button type="button" id="archiveTripBtn" class="btn secondary small">סיים ושמור להיסטוריה</button>' : ''}
        <button type="button" id="deleteTripBtn" class="btn danger small">מחק טיול</button>
      </div>`
    : '';

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3>🧳 הטיול הנוכחי</h3>
        <button type="button" id="openNewTripBtn" class="btn primary small">+ טיול חדש</button>
      </div>
      ${tripSelectorHtml}
      ${tripSummaryHtml}
    </div>

    <div class="card">
      <div class="card-header">
        <h3>🌤️ מזג אוויר בחלק הפעיל</h3>
        <button type="button" id="refreshWeatherBtn" class="btn secondary small" aria-label="רענן מזג אוויר">🔄</button>
      </div>
      <div id="weatherBox"><p class="muted">טוען תחזית...</p></div>
    </div>

    <div class="card">
      <h3>🧭 קיצורי דרך</h3>
      <div class="shortcuts-grid">
        <button type="button" class="shortcut-btn" data-go="discovery" data-tab="attractions">🏛️ אטרקציות</button>
        <button type="button" class="shortcut-btn" data-go="discovery" data-tab="kosher">🍽️ כשר</button>
        <button type="button" class="shortcut-btn" data-go="discovery" data-tab="chabad">✡️ חב"ד</button>
        <button type="button" class="shortcut-btn" data-go="stays">🏨 לינה</button>
        <button type="button" class="shortcut-btn" data-go="toolkit" data-tab="packing">🎒 אריזה</button>
        <button type="button" class="shortcut-btn" data-go="toolkit" data-tab="expenses">💳 הוצאות</button>
        <button type="button" class="shortcut-btn" data-go="toolkit" data-tab="documents">📄 מסמכים</button>
        <button type="button" class="shortcut-btn" data-go="toolkit" data-tab="share">📤 שיתוף</button>
      </div>
    </div>

    ${
      archivedTrips.length
        ? `<div class="card">
            <h3>📚 היסטוריית טיולים (${archivedTrips.length})</h3>
            <div id="archiveListContainer"></div>
          </div>`
        : ''
    }
  `;

  loadAndRenderWeather();
  if (archivedTrips.length && typeof window.__renderArchiveList === 'function') {
    window.__renderArchiveList($('#archiveListContainer'));
  }
}

async function loadAndRenderWeather() {
  const box = $('#weatherBox');
  if (!box) return;
  const activeStop = getActiveStop();
  if (!activeStop || activeStop.lat == null) {
    box.innerHTML = '<p class="muted">בחר טיול וחלק פעיל כדי לראות תחזית.</p>';
    return;
  }
  try {
    const days = await fetchWeather(
      activeStop.lat,
      activeStop.lon,
      activeStop.arrivalDate,
      activeStop.departureDate
    );
    if (!days.length) {
      box.innerHTML = '<p class="muted">אין נתוני תחזית זמינים כרגע.</p>';
      return;
    }
    box.innerHTML = `<div class="weather-strip">
      ${days
        .slice(0, 7)
        .map(
          (d) => `
          <div class="weather-day">
            <div class="w-date">${formatDateHe(d.date).slice(0, 5)}</div>
            <div class="w-icon">${weatherIcon(d.code)}</div>
            <div class="w-temp" dir="ltr">${Math.round(d.min)}° / ${Math.round(d.max)}°</div>
            ${d.precip > 0 ? `<div class="w-rain">💧 ${d.precip.toFixed(1)}</div>` : ''}
          </div>`
        )
        .join('')}
    </div>`;
  } catch (_) {
    box.innerHTML = '<p class="muted">לא ניתן לטעון מזג אוויר (בדוק חיבור רשת).</p>';
  }
}

export function renderRouteScreen() {
  const container = $('#screen-route');
  if (!container) return;
  const trip = getCurrentTrip();
  if (!trip) {
    container.innerHTML = '<div class="card empty-state"><p>צור טיול במסך הבית כדי לנהל מסלול וחלקים.</p></div>';
    return;
  }

  const stops = getTripStops(trip.id);
  const favs = state.favorites.filter((f) => String(f.tripId) === String(trip.id));
  const readOnly = Boolean(trip.archived);

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3>🗺️ חלקי הטיול (${stops.length})</h3>
        ${!readOnly ? '<button type="button" id="openAddStopBtn" class="btn primary small">+ הוסף חלק</button>' : ''}
      </div>
      ${stops.length ? '<div id="routeMap" class="leaflet-box"></div>' : ''}
      ${
        stops.length
          ? `<div class="list">
              ${stops
                .map(
                  (s, idx) => `
                  <div class="list-item">
                    <div>
                      <strong>${idx + 1}. ${esc(s.city)}</strong>, ${esc(s.country)}
                      <div class="muted">${formatDateHe(s.arrivalDate)} ← ${formatDateHe(s.departureDate)}</div>
                      ${s.authorName ? `<div class="author-tag">נוסף ע״י ${esc(s.authorName)}</div>` : ''}
                    </div>
                    ${
                      !readOnly
                        ? `<button type="button" class="btn danger small delete-stop-btn" data-id="${s.id}">מחק</button>`
                        : ''
                    }
                  </div>`
                )
                .join('')}
            </div>`
          : '<p class="muted">אין חלקים בטיול זה עדיין.</p>'
      }
    </div>

    ${
      favs.length
        ? `<div class="card">
            <h3>⭐ מקומות שמורים לטיול (${favs.length})</h3>
            <div class="list">
              ${favs
                .map(
                  (f) => `
                  <div class="list-item">
                    <div>
                      <strong>${esc(f.name)}</strong>
                      <div class="muted">${esc(f.type)}</div>
                    </div>
                    <div class="item-actions">
                      <a class="btn secondary small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${f.lat},${f.lon}">🧭</a>
                      ${!readOnly ? `<button type="button" class="btn danger small delete-fav-btn" data-id="${f.id}">✕</button>` : ''}
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>`
        : ''
    }

    <div class="card">
      <h3>👥 שותפים לטיול</h3>
      <div class="list">
        ${
          state.members.length
            ? state.members
                .map(
                  (m) => `
                  <div class="list-item">
                    <span><strong>${esc(m.name)}</strong> (${m.role === 'editor' ? 'שותף מעדכן' : 'עוקב'})</span>
                    ${!readOnly ? `<button type="button" class="btn danger small delete-member-btn" data-id="${m.id}">הסר</button>` : ''}
                  </div>`
                )
                .join('')
            : '<p class="muted">לא הוגדרו שותפים עדיין.</p>'
        }
      </div>
      ${
        !readOnly
          ? `<form id="addMemberForm" class="inline-form">
              <input id="memberNameInput" class="input" type="text" placeholder="שם השותף" required />
              <select id="memberRoleSelect" class="input">
                <option value="editor">שותף מעדכן</option>
                <option value="follower">עוקב</option>
              </select>
              <button type="submit" class="btn primary small">הוסף</button>
            </form>`
          : ''
      }
    </div>
  `;

  renderRouteMap(stops);
}

function renderRouteMap(stops) {
  const mapEl = $('#routeMap');
  if (!mapEl || !stops.length || typeof window.L === 'undefined') return;
  if (routeMapInstance) {
    routeMapInstance.remove();
    routeMapInstance = null;
  }
  const coords = stops.filter((s) => s.lat != null && s.lon != null);
  if (!coords.length) return;

  routeMapInstance = window.L.map(mapEl).setView([coords[0].lat, coords[0].lon], 7);
  window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap'
  }).addTo(routeMapInstance);

  const latLngs = coords.map((s) => {
    window.L.marker([s.lat, s.lon]).addTo(routeMapInstance).bindPopup(esc(s.city));
    return [s.lat, s.lon];
  });
  if (latLngs.length > 1) {
    window.L.polyline(latLngs, { color: '#0e7c66', weight: 3 }).addTo(routeMapInstance);
    routeMapInstance.fitBounds(latLngs, { padding: [24, 24] });
  }
}

async function createSampleTrip() {
  const start = todayISO();
  const dEnd = new Date();
  dEnd.setDate(dEnd.getDate() + 5);
  const end = dEnd.toISOString().slice(0, 10);
  const dMid = new Date();
  dMid.setDate(dMid.getDate() + 3);
  const mid = dMid.toISOString().slice(0, 10);

  const tripId = await db.add('trips', {
    name: 'חופשה באיטליה',
    country: 'איטליה',
    startDate: start,
    endDate: end,
    lat: 41.9028,
    lon: 12.4964,
    timezone: 'Europe/Rome',
    activeStopId: 'auto',
    archived: false
  });

  await db.add('stops', {
    tripId,
    city: 'רומא',
    country: 'איטליה',
    arrivalDate: start,
    departureDate: mid,
    lat: 41.9028,
    lon: 12.4964,
    timezone: 'Europe/Rome',
    authorName: getUserName()
  });

  await db.add('stops', {
    tripId,
    city: 'פירנצה',
    country: 'איטליה',
    arrivalDate: mid,
    departureDate: end,
    lat: 43.7696,
    lon: 11.2558,
    timezone: 'Europe/Rome',
    authorName: getUserName()
  });

  state.currentTripId = String(tripId);
  localStorage.setItem(LS_KEYS.CURRENT_TRIP_ID, state.currentTripId);
  await reloadStateFromDB();
  toast('טיול לדוגמה נטען!');
  renderAll();
}

export function bindTripsEvents() {
  registerScreenRenderer('home', renderHomeScreen);
  registerScreenRenderer('route', renderRouteScreen);

  document.addEventListener('change', (e) => {
    if (e.target.id === 'homeTripSelect') {
      state.currentTripId = e.target.value;
      localStorage.setItem(LS_KEYS.CURRENT_TRIP_ID, state.currentTripId);
      renderAll();
    }
  });

  document.addEventListener('click', async (e) => {
    const shortcut = e.target.closest('.shortcut-btn');
    if (shortcut) {
      navigate(shortcut.dataset.go, shortcut.dataset.tab || null);
      return;
    }

    if (e.target.id === 'loadSampleTripBtn') {
      await createSampleTrip();
      return;
    }

    if (e.target.id === 'refreshWeatherBtn') {
      loadAndRenderWeather();
      return;
    }

    if (e.target.id === 'openNewTripBtn') {
      selectedTripGeo = null;
      $('#newTripForm')?.reset();
      $('#tripStartInput').value = '';
      $('#tripEndInput').value = '';
      $('#tripDateRangeBtn').textContent = '📅 בחירת תאריכי טיול';
      $('#tripGeoResults').innerHTML = '';
      $('#newTripModal')?.classList.remove('hidden');
      return;
    }

    if (e.target.id === 'openAddStopBtn') {
      selectedStopGeo = null;
      $('#newStopForm')?.reset();
      $('#stopArrivalInput').value = '';
      $('#stopDepartureInput').value = '';
      $('#stopDateRangeBtn').textContent = '📅 בחירת תאריכי הגעה ועזיבה';
      $('#stopGeoResults').innerHTML = '';
      $('#newStopModal')?.classList.remove('hidden');
      return;
    }

    if (e.target.id === 'tripDateRangeBtn') {
      openDateRangePicker($('#tripStartInput').value, $('#tripEndInput').value, (start, end) => {
        $('#tripStartInput').value = start;
        $('#tripEndInput').value = end;
        $('#tripDateRangeBtn').textContent = `📅 ${formatDateHe(start)} ← ${formatDateHe(end)}`;
      });
      return;
    }

    if (e.target.id === 'stopDateRangeBtn') {
      openDateRangePicker($('#stopArrivalInput').value, $('#stopDepartureInput').value, (start, end) => {
        $('#stopArrivalInput').value = start;
        $('#stopDepartureInput').value = end;
        $('#stopDateRangeBtn').textContent = `📅 ${formatDateHe(start)} ← ${formatDateHe(end)}`;
      });
      return;
    }

    if (e.target.id === 'deleteTripBtn') {
      const trip = getCurrentTrip();
      if (!trip) return;
      for (const s of getTripStops(trip.id)) await db.remove('stops', s.id);
      await db.remove('trips', trip.id);
      state.currentTripId = null;
      localStorage.removeItem(LS_KEYS.CURRENT_TRIP_ID);
      await reloadStateFromDB();
      toast('הטיול נמחק');
      renderAll();
      return;
    }

    const delStop = e.target.closest('.delete-stop-btn');
    if (delStop) {
      await db.remove('stops', Number(delStop.dataset.id));
      await reloadStateFromDB();
      toast('החלק הוסר');
      renderAll();
      return;
    }

    const delFav = e.target.closest('.delete-fav-btn');
    if (delFav) {
      await db.remove('favorites', Number(delFav.dataset.id));
      await reloadStateFromDB();
      toast('הוסר מהמועדפים');
      renderRouteScreen();
      return;
    }

    const delMem = e.target.closest('.delete-member-btn');
    if (delMem) {
      await db.remove('members', Number(delMem.dataset.id));
      await reloadStateFromDB();
      toast('השותף הוסר');
      renderRouteScreen();
    }
  });

  $('#tripGeoSearchBtn')?.addEventListener('click', async () => {
    const q = $('#tripCountryInput')?.value || '';
    const box = $('#tripGeoResults');
    if (!q.trim()) return;
    box.innerHTML = '<p class="muted">מחפש...</p>';
    try {
      const list = await searchGeo(q);
      box.innerHTML = list.length
        ? list
            .map(
              (g, i) =>
                `<button type="button" class="geo-pick" data-idx="${i}">${esc(g.name)}${g.country ? ', ' + esc(g.country) : ''}</button>`
            )
            .join('')
        : '<p class="muted">לא נמצאו תוצאות</p>';
      box._items = list;
    } catch (_) {
      box.innerHTML = '<p class="muted">שגיאה בחיפוש</p>';
    }
  });

  $('#tripGeoResults')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.geo-pick');
    if (!btn) return;
    const g = $('#tripGeoResults')._items[Number(btn.dataset.idx)];
    selectedTripGeo = g;
    $('#tripCountryInput').value = g.country || g.name;
    $('#tripGeoResults').innerHTML = `<span class="badge-pill">נבחר: ${esc(g.name)} (${esc(g.timezone)})</span>`;
  });

  $('#newTripForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#tripNameInput').value.trim();
    const country = $('#tripCountryInput').value.trim();
    const startDate = $('#tripStartInput').value;
    const endDate = $('#tripEndInput').value;

    if (!name || !country) {
      toast('נא למלא שם טיול ומדינה', 'error');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      toast('תאריך סיום לא יכול להיות לפני תאריך התחלה', 'error');
      return;
    }

    const submitBtn = $('#newTripForm button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'שומר...';
    }

    try {
      let geo = selectedTripGeo;
      if (!geo) {
        const timeout = new Promise((resolve) => setTimeout(() => resolve([]), 3000));
        const res = await Promise.race([searchGeo(country), timeout]).catch(() => []);
        geo = res[0] || { name: country, country, lat: 31.7683, lon: 35.2137, timezone: 'UTC' };
      }

      const tripId = await db.add('trips', {
        name,
        country,
        startDate,
        endDate,
        lat: geo.lat,
        lon: geo.lon,
        timezone: geo.timezone,
        activeStopId: 'auto',
        archived: false
      });

      await db.add('stops', {
        tripId,
        city: country,
        country,
        arrivalDate: startDate,
        departureDate: endDate,
        lat: geo.lat,
        lon: geo.lon,
        timezone: geo.timezone,
        authorName: getUserName()
      });

      state.currentTripId = String(tripId);
      localStorage.setItem(LS_KEYS.CURRENT_TRIP_ID, state.currentTripId);
      await reloadStateFromDB();
      $('#newTripModal')?.classList.add('hidden');
      toast('הטיול נוצר בהצלחה!');
      renderAll();
    } catch (err) {
      toast('שגיאה בשמירת הטיול — נסה שוב', 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'צור טיול';
      }
    }
  });

  $('#stopGeoSearchBtn')?.addEventListener('click', async () => {
    const q = $('#stopCityInput')?.value || '';
    const box = $('#stopGeoResults');
    if (!q.trim()) return;
    box.innerHTML = '<p class="muted">מחפש...</p>';
    try {
      const list = await searchGeo(q);
      box.innerHTML = list.length
        ? list
            .map(
              (g, i) =>
                `<button type="button" class="geo-pick" data-idx="${i}">${esc(g.name)}, ${esc(g.country)}</button>`
            )
            .join('')
        : '<p class="muted">לא נמצאו ערים</p>';
      box._items = list;
    } catch (_) {
      box.innerHTML = '<p class="muted">שגיאה בחיפוש</p>';
    }
  });

  $('#stopGeoResults')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.geo-pick');
    if (!btn) return;
    const g = $('#stopGeoResults')._items[Number(btn.dataset.idx)];
    selectedStopGeo = g;
    $('#stopCityInput').value = g.name;
    $('#stopCountryInput').value = g.country || '';
    $('#stopGeoResults').innerHTML = `<span class="badge-pill">נבחר: ${esc(g.name)} (${esc(g.timezone)})</span>`;
  });

  $('#newStopForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const trip = getCurrentTrip();
    if (!trip) return;
    const city = $('#stopCityInput').value.trim();
    const country = $('#stopCountryInput').value.trim() || trip.country;
    const arrivalDate = $('#stopArrivalInput').value;
    const departureDate = $('#stopDepartureInput').value;

    if (!city) {
      toast('נא להזין עיר / חלק', 'error');
      return;
    }
    if (arrivalDate && departureDate && departureDate < arrivalDate) {
      toast('תאריך עזיבה לא יכול להיות לפני תאריך הגעה', 'error');
      return;
    }

    let geo = selectedStopGeo;
    if (!geo) {
      const res = await searchGeo(city);
      geo = res[0] || { name: city, country, lat: trip.lat, lon: trip.lon, timezone: trip.timezone };
    }

    await db.add('stops', {
      tripId: trip.id,
      city,
      country: geo.country || country,
      arrivalDate,
      departureDate,
      lat: geo.lat,
      lon: geo.lon,
      timezone: geo.timezone,
      authorName: getUserName()
    });

    await reloadStateFromDB();
    $('#newStopModal')?.classList.add('hidden');
    toast('החלק נוסף למסלול');
    renderAll();
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'addMemberForm') {
      e.preventDefault();
      const name = $('#memberNameInput').value.trim();
      const role = $('#memberRoleSelect').value;
      if (!name) return;
      await db.add('members', { name, role });
      await reloadStateFromDB();
      toast('השותף נוסף');
      renderRouteScreen();
    }
  });
}
