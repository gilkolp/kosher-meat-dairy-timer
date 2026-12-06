import { discoverPlaces, fetchWikipediaDetails } from './api.js';
import { state, getActiveStop } from './state.js';
import { $, esc, formatDistance, toast } from './utils.js';
import { registerScreenRenderer } from './core.js';

let lastCoords = null;

export function renderDiscoveryScreen() {
  const container = $('#screen-discovery');
  if (!container) return;

  const activeStop = getActiveStop();
  const tab = state.discoveryTab || 'attractions';

  container.innerHTML = `
    <div class="card">
      <div class="tabs">
        <button type="button" class="tab-btn ${tab === 'attractions' ? 'active' : ''}" data-tab="attractions">🏛️ אטרקציות</button>
        <button type="button" class="tab-btn ${tab === 'kosher' ? 'active' : ''}" data-tab="kosher">🍽️ אוכל כשר</button>
        <button type="button" class="tab-btn ${tab === 'chabad' ? 'active' : ''}" data-tab="chabad">✡️ בית חב"ד</button>
      </div>

      <div class="row-actions">
        <button type="button" id="searchAroundStopBtn" class="btn primary small">חפש סביב החלק הפעיל (${activeStop ? esc(activeStop.city) : '—'})</button>
        <button type="button" id="searchAroundMeBtn" class="btn secondary small">📍 מסביבי עכשיו</button>
      </div>
    </div>

    <div id="discoveryResultsBox">
      ${renderDiscoveryResultsHtml(tab)}
    </div>
  `;
}

function renderDiscoveryResultsHtml(tab) {
  if (state.discoveryLoading) {
    return '<div class="card"><p class="muted">מחפש מקומות...</p></div>';
  }
  const items = state.discoveryResults || [];
  if (!items.length) {
    if (!state.discoverySearched) {
      return '<div class="card empty-state"><p class="muted">בחר מצב חיפוש למעלה כדי לגלות מקומות באזור.</p></div>';
    }
    const lat = lastCoords?.lat ?? 31.7683;
    const lon = lastCoords?.lon ?? 35.2137;
    if (tab === 'kosher') {
      return `<div class="card empty-state">
        <p>לא נמצאו מסעדות כשרות מתויגות במפה באזור זה.</p>
        <p class="muted">בחו"ל הכתובת המעשית לאוכל כשר היא בדרך כלל בית חב"ד הקרוב.</p>
        <div class="row-actions">
          <button type="button" id="jumpToChabadBtn" class="btn primary small">מצא בית חב"ד באזור</button>
          <a class="btn secondary small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/kosher+food/@${lat},${lon},13z">חיפוש כשר במפות</a>
        </div>
      </div>`;
    }
    if (tab === 'chabad') {
      return `<div class="card empty-state">
        <p>לא נמצא בית חב"ד במאגר המפה באזור זה.</p>
        <p class="muted">לא כל בתי חב"ד רשומים במפה הפתוחה.</p>
        <a class="btn primary small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/Chabad/@${lat},${lon},12z">חפש "Chabad" ב-Google Maps</a>
      </div>`;
    }
    return '<div class="card empty-state"><p>לא נמצאו אטרקציות באזור זה.</p></div>';
  }

  return `<div class="list">
    ${items
      .map(
        (p, idx) => `
        <div class="card place-card">
          <div class="place-title"><strong>${esc(p.name)}</strong></div>
          ${p.localName ? `<div class="muted">${esc(p.localName)}</div>` : ''}
          <div class="place-meta">${esc(p.type)} • ${formatDistance(p.distanceKm)}</div>
          <div class="row-actions">
            <button type="button" class="btn secondary small place-details-btn" data-idx="${idx}">📖 הסבר ופרטים</button>
            <a class="btn primary small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}">🧭 ניווט במפות</a>
          </div>
        </div>`
      )
      .join('')}
  </div>`;
}

async function runDiscoverySearch(lat, lon) {
  lastCoords = { lat, lon };
  state.discoveryLoading = true;
  state.discoverySearched = true;
  renderDiscoveryScreen();
  try {
    state.discoveryResults = await discoverPlaces(state.discoveryTab || 'attractions', lat, lon);
  } catch (_) {
    state.discoveryResults = [];
    toast('החיפוש נכשל — בדוק חיבור רשת', 'error');
  } finally {
    state.discoveryLoading = false;
    renderDiscoveryScreen();
  }
}

export async function openPlaceDetailsSheet(place) {
  const sheet = $('#placeDetailsSheet');
  const body = $('#placeDetailsBody');
  if (!sheet || !body) return;
  body.innerHTML = '<p class="muted">טוען פרטים מוויקיפדיה...</p>';
  sheet.classList.remove('hidden');
  const info = await fetchWikipediaDetails(place.name, place.lat, place.lon);
  body.innerHTML = `
    <h3>${esc(info.title)}</h3>
    ${info.image ? `<img src="${esc(info.image)}" alt="${esc(info.title)}" class="sheet-img" />` : ''}
    <p>${esc(info.extract)}</p>
    ${info.url ? `<a class="btn primary small" target="_blank" rel="noopener" href="${esc(info.url)}">פתח מקור</a>` : ''}
  `;
}

export function bindDiscoveryEvents() {
  registerScreenRenderer('discovery', renderDiscoveryScreen);

  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('#screen-discovery .tab-btn');
    if (tabBtn) {
      state.discoveryTab = tabBtn.dataset.tab;
      state.discoveryResults = [];
      state.discoverySearched = false;
      renderDiscoveryScreen();
      return;
    }

    if (e.target.id === 'jumpToChabadBtn') {
      state.discoveryTab = 'chabad';
      if (lastCoords) runDiscoverySearch(lastCoords.lat, lastCoords.lon);
      else renderDiscoveryScreen();
      return;
    }

    if (e.target.id === 'searchAroundStopBtn') {
      const activeStop = getActiveStop();
      if (!activeStop) {
        toast('בחר טיול וחלק פעיל קודם', 'error');
        return;
      }
      runDiscoverySearch(activeStop.lat, activeStop.lon);
      return;
    }

    if (e.target.id === 'searchAroundMeBtn') {
      if (!navigator.geolocation) {
        toast('המכשיר אינו תומך באיתור מיקום', 'error');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => runDiscoverySearch(pos.coords.latitude, pos.coords.longitude),
        () => toast('לא התקבלה הרשאת מיקום', 'error')
      );
      return;
    }

    const detBtn = e.target.closest('.place-details-btn');
    if (detBtn) {
      const place = state.discoveryResults[Number(detBtn.dataset.idx)];
      if (place) openPlaceDetailsSheet(place);
    }
  });
}
