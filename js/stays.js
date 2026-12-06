import { discoverPlaces } from './api.js';
import { state, LS_KEYS, getCurrentTrip, getActiveStop } from './state.js';
import { $, esc, formatDateHe, formatDistance, toast } from './utils.js';
import { registerScreenRenderer } from './core.js';
import { openPlaceDetailsSheet } from './discovery.js';

export function renderStaysScreen() {
  const container = $('#screen-stays');
  if (!container) return;

  const trip = getCurrentTrip();
  const stop = getActiveStop();

  if (!trip) {
    container.innerHTML = '<div class="card empty-state"><p>צור טיול כדי לחפש לינה ביעד.</p></div>';
    return;
  }

  const city = stop ? stop.city : trip.country;
  const checkin = stop?.arrivalDate || trip.startDate || '';
  const checkout = stop?.departureDate || trip.endDate || '';
  const encCity = encodeURIComponent(city);

  const bookingUrl = `https://www.booking.com/searchresults.html?ss=${encCity}&checkin=${checkin}&checkout=${checkout}`;
  const airbnbUrl = `https://www.airbnb.com/s/${encCity}/homes?checkin=${checkin}&checkout=${checkout}`;
  const googleHotelsUrl = `https://www.google.com/travel/hotels/${encCity}?q=${encCity}`;
  const liteKey = localStorage.getItem(LS_KEYS.LITEAPI_KEY) || '';

  container.innerHTML = `
    <div class="card">
      <h3>🏨 לינה ב-${esc(city)}</h3>
      <div class="muted">${formatDateHe(checkin)} ← ${formatDateHe(checkout)}</div>
      <div class="row-actions">
        <a class="btn primary small" target="_blank" rel="noopener" href="${bookingUrl}">Booking.com</a>
        <a class="btn secondary small" target="_blank" rel="noopener" href="${airbnbUrl}">Airbnb</a>
        <a class="btn secondary small" target="_blank" rel="noopener" href="${googleHotelsUrl}">מחירי גוגל</a>
      </div>
      <div class="row-actions">
        <button type="button" id="searchStaysOsmBtn" class="btn primary">חפש מקומות לינה סביב החלק הפעיל</button>
      </div>
      ${
        liteKey
          ? '<div class="badge-pill">מפתח LiteAPI פעיל — מוכן לשאילתות מחיר</div>'
          : '<p class="muted">למחירי מלונות חיים (אופציונלי), ניתן להזין מפתח LiteAPI במסך ההגדרות.</p>'
      }
    </div>

    <div id="staysResultsBox">
      ${
        (state.staysResults || []).length
          ? state.staysResults
              .map(
                (p, i) => `
                <div class="card place-card">
                  <strong>${esc(p.name)}</strong>
                  <div class="place-meta">${esc(p.type)} • ${formatDistance(p.distanceKm)}</div>
                  <div class="row-actions">
                    <button type="button" class="btn secondary small stay-details-btn" data-idx="${i}">📖 הסבר ופרטים</button>
                    <a class="btn primary small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}">🧭 ניווט במפות</a>
                  </div>
                </div>`
              )
              .join('')
          : ''
      }
    </div>
  `;
}

export function bindStaysEvents() {
  registerScreenRenderer('stays', renderStaysScreen);

  document.addEventListener('click', async (e) => {
    if (e.target.id === 'searchStaysOsmBtn') {
      const stop = getActiveStop();
      const trip = getCurrentTrip();
      const lat = stop?.lat ?? trip?.lat;
      const lon = stop?.lon ?? trip?.lon;
      if (lat == null) {
        toast('אין קואורדינטות ליעד', 'error');
        return;
      }
      $('#staysResultsBox').innerHTML = '<div class="card"><p class="muted">מחפש מקומות לינה...</p></div>';
      try {
        state.staysResults = await discoverPlaces('stays', lat, lon);
      } catch (_) {
        state.staysResults = [];
        toast('שגיאה בחיפוש לינה', 'error');
      }
      renderStaysScreen();
      return;
    }

    const det = e.target.closest('.stay-details-btn');
    if (det) {
      const p = state.staysResults[Number(det.dataset.idx)];
      if (p) openPlaceDetailsSheet(p);
    }
  });
}
