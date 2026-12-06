import { db } from './db.js';
import {
  state,
  LS_KEYS,
  getUserName,
  getCurrentTrip,
  getTripStops,
  getActiveStop
} from './state.js';
import { $, $$, esc, toast } from './utils.js';
import { renderClocks } from './clocks.js';
import { APP_VERSION } from './version.js';

const renderers = {};

export function registerScreenRenderer(name, fn) {
  renderers[name] = fn;
}

export async function reloadStateFromDB() {
  const [trips, stops, members, journal, documents] = await Promise.all([
    db.getAll('trips'),
    db.getAll('stops'),
    db.getAll('members'),
    db.getAll('journal'),
    db.getAll('documents')
  ]);
  state.trips = trips;
  state.stops = stops;
  state.members = members;
  state.journal = journal;
  state.documents = documents;
  if (!state.currentTripId) {
    state.currentTripId = localStorage.getItem(LS_KEYS.CURRENT_TRIP_ID) || null;
  }
}

export function navigate(screen) {
  state.screen = screen;
  $$('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === screen);
  });
  $$('.screen').forEach((sec) => {
    sec.classList.toggle('hidden', sec.id !== `screen-${screen}`);
  });
  renderCurrentScreen();
}

export function renderHeaderAndStopsBar() {
  const verEl = $('#appVersionBadge');
  if (verEl) verEl.textContent = `גרסה ${APP_VERSION}`;

  renderClocks();

  const trip = getCurrentTrip();
  const select = $('#activeStopSelect');
  const partsBar = $('#partsQuickBar');
  const archiveBanner = $('#archiveReadOnlyBanner');

  if (archiveBanner) {
    archiveBanner.classList.toggle('hidden', !(trip && trip.archived));
  }

  if (!select || !partsBar) return;

  if (!trip || trip.archived) {
    select.innerHTML = '<option value="auto">אין חלק פעיל</option>';
    select.disabled = true;
    partsBar.innerHTML = '';
    return;
  }

  const stops = getTripStops(trip.id);
  const active = getActiveStop();
  select.disabled = false;
  select.innerHTML =
    `<option value="auto" ${!trip.activeStopId || trip.activeStopId === 'auto' ? 'selected' : ''}>אוטומטי (${active ? esc(active.city) : '—'})</option>` +
    stops
      .map(
        (s) =>
          `<option value="${s.id}" ${String(trip.activeStopId) === String(s.id) ? 'selected' : ''}>${esc(s.city)}</option>`
      )
      .join('');

  partsBar.innerHTML = stops
    .map(
      (s) => `
      <button type="button" class="part-chip ${active && String(active.id) === String(s.id) ? 'active' : ''}" data-stop-id="${s.id}">
        ${esc(s.city)}
      </button>`
    )
    .join('');
}

export function renderCurrentScreen() {
  const fn = renderers[state.screen];
  if (typeof fn === 'function') fn();
}

export function renderAll() {
  renderHeaderAndStopsBar();
  renderCurrentScreen();
}

export function enforceUserNameModal() {
  const name = getUserName();
  const modal = $('#userNameModal');
  if (!modal) return;
  if (!name) {
    modal.classList.remove('hidden');
  } else {
    modal.classList.add('hidden');
  }
}

export function bindCoreEvents() {
  $$('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.screen));
  });

  $('#openSettingsBtn')?.addEventListener('click', () => navigate('settings'));

  $('#activeStopSelect')?.addEventListener('change', async (e) => {
    const trip = getCurrentTrip();
    if (!trip || trip.archived) return;
    trip.activeStopId = e.target.value;
    await db.put('trips', trip);
    await reloadStateFromDB();
    state.weatherCache = null;
    state.discoveryResults = [];
    state.staysResults = [];
    renderAll();
  });

  $('#partsQuickBar')?.addEventListener('click', async (e) => {
    const chip = e.target.closest('.part-chip');
    if (!chip) return;
    const trip = getCurrentTrip();
    if (!trip || trip.archived) return;
    trip.activeStopId = chip.dataset.stopId;
    await db.put('trips', trip);
    await reloadStateFromDB();
    state.weatherCache = null;
    renderAll();
  });

  $('#userNameForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#onboardingNameInput');
    const val = (input?.value || '').trim();
    if (!val) {
      toast('חובה להזין שם כדי להמשיך', 'error');
      input?.focus();
      return;
    }
    localStorage.setItem(LS_KEYS.USER_NAME, val);
    $('#userNameModal')?.classList.add('hidden');
    toast(`ברוך הבא, ${val}!`);
    renderAll();
  });
}
