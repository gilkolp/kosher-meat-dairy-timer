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
import { $, esc, formatDateHe, toast } from './utils.js';
import { navigate, reloadStateFromDB, renderAll, registerScreenRenderer } from './core.js';

let selectedTripGeo = null;
let selectedStopGeo = null;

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
    : '<p class="muted">אין עדיין טיולים פעילים. צור את הטיול הראשון שלך!</p>';

  const tripSummaryHtml = trip
    ? `<div class="trip-meta">
        <div><strong>${esc(trip.name)}</strong> — ${esc(trip.country)}</div>
        <div class="muted">${formatDateHe(trip.startDate)} ← ${formatDateHe(trip.endDate)}</div>
        ${activeStop ? `<div class="badge-pill">📍 חלק פעיל: ${esc(activeStop.city)}</div>` : ''}
      </div>
      <div class="row-actions">
        ${!trip.archived ? '<button type="button" id="archiveTripBtn" class="btn secondary">סיים ושמור להיסטוריה</button>' : ''}
        <button type="button" id="deleteTripBtn" class="btn danger">מחק טיול</button>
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
        <button type="button" id="refreshWeatherBtn" class="btn secondary small" aria-label="רענן מזג אוויר">🔄 רענן</button>
      </div>
      <div id="weatherBox"><p class="muted">טוען תחזית...</p></div>
    </div>

    <div class="card">
      <h3>🧭 קיצורי דרך</h3>
      <div class="shortcuts-grid">
        <button type="button" class="shortcut-btn" data-go="route">🗺️ מסלול</button>
        <button type="button" class="shortcut-btn" data-go="discovery" data-tab="attractions">🏛️ אטרקציות</button>
        <button type="button" class="shortcut-btn" data-go="discovery" data-tab="kosher">🍽️ אוכל כשר</button>
        <button type="button" class="shortcut-btn" data-go="discovery" data-tab="chabad">✡️ בית חב"ד</button>
        <button type="button" class="shortcut-btn" data-go="stays">🏨 לינה</button>
        <button type="button" class="shortcut-btn" data-go="journal">📓 יומן</button>
        <button type="button" class="shortcut-btn" data-go="documents">📄 מסמכים</button>
        <button type="button" class="shortcut-btn" data-go="share">📤 שיתוף</button>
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
  const readOnly = Boolean(trip.archived);

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3>🗺️ חלקי הטיול (${stops.length})</h3>
        ${!readOnly ? '<button type="button" id="openAddStopBtn" class="btn primary small">+ הוסף חלק</button>' : ''}
      </div>
      ${
        stops.length
          ? `<div class="list">
              ${stops
                .map(
                  (s) => `
                  <div class="list-item">
                    <div>
                      <strong>${esc(s.city)}</strong>, ${esc(s.country)}
                      <div class="muted">${formatDateHe(s.arrivalDate)} ← ${formatDateHe(s.departureDate)}</div>
                      ${s.authorName ? `<div class="author-tag">נוסף ע״י ${esc(s.authorName)}</div>` : ''}
                    </div>
                    ${
                      !readOnly
                        ? `<div class="item-actions">
                            <button type="button" class="btn danger small delete-stop-btn" data-id="${s.id}">מחק</button>
                          </div>`
                        : ''
                    }
                  </div>`
                )
                .join('')}
            </div>`
          : '<p class="muted">אין חלקים בטיול זה עדיין.</p>'
      }
    </div>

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
}

export function bindTripsEvents() {
  registerScreenRenderer('home', renderHomeScreen);
  registerScreenRenderer('route', renderRouteScreen);

  document.addEventListener('change', async (e) => {
    if (e.target.id === 'homeTripSelect') {
      state.currentTripId = e.target.value;
      localStorage.setItem(LS_KEYS.CURRENT_TRIP_ID, state.currentTripId);
      renderAll();
    }
  });

  document.addEventListener('click', async (e) => {
    const shortcut = e.target.closest('.shortcut-btn');
    if (shortcut) {
      if (shortcut.dataset.tab) state.discoveryTab = shortcut.dataset.tab;
      navigate(shortcut.dataset.go);
      return;
    }

    if (e.target.id === 'refreshWeatherBtn') {
      state.weatherCache = null;
      loadAndRenderWeather();
      return;
    }

    if (e.target.id === 'openNewTripBtn') {
      selectedTripGeo = null;
      $('#newTripForm')?.reset();
      $('#tripGeoResults').innerHTML = '';
      $('#newTripModal')?.classList.remove('hidden');
      return;
    }

    if (e.target.id === 'openAddStopBtn') {
      selectedStopGeo = null;
      $('#newStopForm')?.reset();
      $('#stopGeoResults').innerHTML = '';
      $('#newStopModal')?.classList.remove('hidden');
      return;
    }

    if (e.target.id === 'deleteTripBtn') {
      const trip = getCurrentTrip();
      if (!trip) return;
      const stops = getTripStops(trip.id);
      for (const s of stops) await db.remove('stops', s.id);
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

    const delMem = e.target.closest('.delete-member-btn');
    if (delMem) {
      await db.remove('members', Number(delMem.dataset.id));
      await reloadStateFromDB();
      toast('השותף הוסר');
      renderAll();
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

    let geo = selectedTripGeo;
    if (!geo) {
      try {
        const res = await searchGeo(country);
        geo = res[0] || { name: country, country, lat: 31.7683, lon: 35.2137, timezone: 'UTC' };
      } catch (_) {
        geo = { name: country, country, lat: 31.7683, lon: 35.2137, timezone: 'UTC' };
      }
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

    // Auto-create general stop for the country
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
      try {
        const res = await searchGeo(city);
        geo = res[0] || { name: city, country, lat: trip.lat, lon: trip.lon, timezone: trip.timezone };
      } catch (_) {
        geo = { name: city, country, lat: trip.lat, lon: trip.lon, timezone: trip.timezone };
      }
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
