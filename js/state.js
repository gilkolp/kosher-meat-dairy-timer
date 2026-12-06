import { todayISO } from './utils.js';

export const LS_KEYS = {
  CURRENT_TRIP_ID: 'travel_current_trip_id',
  USER_NAME: 'travel_user_name',
  HOME_CITY: 'travel_home_city',
  SYNC_TOKEN: 'travel_sync_token',
  LITEAPI_KEY: 'travel_liteapi_key',
  LAST_SEEN_VERSION: 'travel_last_seen_version'
};

export const DEFAULT_HOME_CITY = {
  name: 'ירושלים',
  country: 'ישראל',
  lat: 31.7683,
  lon: 35.2137,
  timezone: 'Asia/Jerusalem'
};

export const state = {
  screen: 'home',
  discoveryTab: 'attractions',
  toolkitTab: 'packing',
  trips: [],
  stops: [],
  members: [],
  journal: [],
  documents: [],
  packing: [],
  expenses: [],
  favorites: [],
  currentTripId: null,
  discoveryResults: [],
  discoverySearched: false,
  discoveryLoading: false,
  staysResults: [],
  ratesCache: null
};

export function getUserName() {
  return (localStorage.getItem(LS_KEYS.USER_NAME) || '').trim();
}

export function getHomeCity() {
  try {
    const raw = localStorage.getItem(LS_KEYS.HOME_CITY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return { ...DEFAULT_HOME_CITY };
}

export function getCurrentTrip() {
  if (!state.trips.length) return null;
  const found = state.trips.find((t) => String(t.id) === String(state.currentTripId));
  if (found) return found;
  const active = state.trips.find((t) => !t.archived);
  return active || state.trips[0] || null;
}

export function getTripStops(tripId) {
  return state.stops
    .filter((s) => String(s.tripId) === String(tripId))
    .sort((a, b) => (a.arrivalDate || '').localeCompare(b.arrivalDate || ''));
}

export function resolveAutoStop(stops) {
  if (!stops.length) return null;
  const today = todayISO();

  const inside = stops.find(
    (s) => s.arrivalDate && s.departureDate && today >= s.arrivalDate && today <= s.departureDate
  );
  if (inside) return inside;

  const openEnded = stops.find((s) => s.arrivalDate && !s.departureDate && today >= s.arrivalDate);
  if (openEnded) return openEnded;

  if (stops[0].arrivalDate && today < stops[0].arrivalDate) return stops[0];

  const started = stops.filter((s) => !s.arrivalDate || s.arrivalDate <= today);
  return started.length ? started[started.length - 1] : stops[0];
}

export function getActiveStop() {
  const trip = getCurrentTrip();
  if (!trip || trip.archived) return null;
  const stops = getTripStops(trip.id);
  if (!stops.length) return null;
  if (!trip.activeStopId || trip.activeStopId === 'auto') {
    return resolveAutoStop(stops);
  }
  return stops.find((s) => String(s.id) === String(trip.activeStopId)) || resolveAutoStop(stops);
}
