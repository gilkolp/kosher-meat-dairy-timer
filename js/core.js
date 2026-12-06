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
  const [trips, stops, members, journal, documents, packing, expenses, favorites] = await Promise.all([
    db.getAll('trips'),
    db.getAll('stops'),
    db.getAll('members'),
    db.getAll('journal'),
    db.getAll('documents'),
    db.getAll('packing'),
    db.getAll('expenses'),
    db.getAll('favorites')
  ]);
  state.trips = trips;
  state.stops = stops;
  state.members = members;
  state.journal = journal;
  state.documents = documents;
  state.packing = packing;
  state.expenses = expenses;
  state.favorites = favorites;
  if (!state.currentTripId) {
    state.currentTripId = localStorage.getItem(LS_KEYS.CURRENT_TRIP_ID) || null;
  }
}

export function navigate(screen, subTab = null) {
  state.screen = screen;
  if (screen === 'discovery' && subTab) state.discoveryTab = subTab;
  if (screen === 'toolkit' && subTab) state.toolkitTab = subTab;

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
  if (verEl) verEl.textContent = `v${APP_VERSION}`;

  renderClocks();

  const trip = getCurrentTrip();
  const partsBar = $('#partsQuickBar');
  const archiveBanner = $('#archiveReadOnlyBanner');

  if (archiveBanner) {
    archiveBanner.classList.toggle('hidden', !(trip && trip.archived));
  }

  if (!partsBar) return;

  if (!trip || trip.archived) {
    partsBar.innerHTML = '<span class="part-empty">אין טיול פעיל</span>';
    return;
  }

  const stops = getTripStops(trip.id);
  const active = getActiveStop();
  const isAuto = !trip.activeStopId || trip.activeStopId === 'auto';

  partsBar.innerHTML =
    `<button type="button" class="part-chip ${isAuto ? 'active' : ''}" data-stop-id="auto">✨ אוטומטי (${active ? esc(active.city) : '—'})</button>` +
    stops
      .map(
        (s) => `
        <button type="button" class="part-chip ${!isAuto && active && String(active.id) === String(s.id) ? 'active' : ''}" data-stop-id="${s.id}">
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
  modal.classList.toggle('hidden', Boolean(name));
}

export function bindCoreEvents() {
  $$('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.screen));
  });

  $('#openSettingsBtn')?.addEventListener('click', () => navigate('settings'));

  $('#partsQuickBar')?.addEventListener('click', async (e) => {
    const chip = e.target.closest('.part-chip');
    if (!chip) return;
    const trip = getCurrentTrip();
    if (!trip || trip.archived) return;
    trip.activeStopId = chip.dataset.stopId;
    await db.put('trips', trip);
    await reloadStateFromDB();
    state.discoveryResults = [];
    state.discoverySearched = false;
    state.staysResults = [];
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
