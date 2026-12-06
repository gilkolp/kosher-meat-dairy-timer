import { db } from './db.js';
import { state, LS_KEYS, getCurrentTrip, getTripStops } from './state.js';
import { esc, formatDateHe, toast } from './utils.js';
import { reloadStateFromDB, renderAll } from './core.js';

export function renderArchiveList(container) {
  if (!container) return;
  const archived = state.trips.filter((t) => t.archived);
  if (!archived.length) {
    container.innerHTML = '<p class="muted">אין טיולים בארכיון.</p>';
    return;
  }
  container.innerHTML = archived
    .map(
      (t) => `
      <div class="list-item">
        <div>
          <strong>${esc(t.name)}</strong> (${esc(t.country)})
          <div class="muted">${formatDateHe(t.startDate)} ← ${formatDateHe(t.endDate)}</div>
        </div>
        <div class="item-actions">
          <button type="button" class="btn secondary small view-archived-btn" data-id="${t.id}">צפייה</button>
          <button type="button" class="btn primary small restore-archived-btn" data-id="${t.id}">שחזר</button>
          <button type="button" class="btn danger small purge-archived-btn" data-id="${t.id}">מחק לצמיתות</button>
        </div>
      </div>`
    )
    .join('');
}

export function bindArchiveEvents() {
  window.__renderArchiveList = renderArchiveList;

  document.addEventListener('click', async (e) => {
    if (e.target.id === 'archiveTripBtn') {
      const trip = getCurrentTrip();
      if (!trip) return;
      trip.archived = true;
      await db.put('trips', trip);
      state.currentTripId = null;
      localStorage.removeItem(LS_KEYS.CURRENT_TRIP_ID);
      await reloadStateFromDB();
      toast('הטיול הועבר להיסטוריה');
      renderAll();
      return;
    }

    const viewBtn = e.target.closest('.view-archived-btn');
    if (viewBtn) {
      state.currentTripId = viewBtn.dataset.id;
      localStorage.setItem(LS_KEYS.CURRENT_TRIP_ID, state.currentTripId);
      renderAll();
      return;
    }

    const restoreBtn = e.target.closest('.restore-archived-btn');
    if (restoreBtn) {
      const trip = state.trips.find((t) => String(t.id) === restoreBtn.dataset.id);
      if (!trip) return;
      trip.archived = false;
      await db.put('trips', trip);
      state.currentTripId = String(trip.id);
      localStorage.setItem(LS_KEYS.CURRENT_TRIP_ID, state.currentTripId);
      await reloadStateFromDB();
      toast('הטיול שוחזר לטיולים פעילים');
      renderAll();
      return;
    }

    const purgeBtn = e.target.closest('.purge-archived-btn');
    if (purgeBtn) {
      const id = Number(purgeBtn.dataset.id);
      const stops = getTripStops(id);
      for (const s of stops) await db.remove('stops', s.id);
      await db.remove('trips', id);
      if (String(state.currentTripId) === String(id)) {
        state.currentTripId = null;
        localStorage.removeItem(LS_KEYS.CURRENT_TRIP_ID);
      }
      await reloadStateFromDB();
      toast('הטיול נמחק לצמיתות');
      renderAll();
    }
  });
}
