import { haversineKm } from './utils.js';

const memCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getCached(key) {
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.data;
  return null;
}

function setCached(key, data) {
  memCache.set(key, { ts: Date.now(), data });
}

export async function searchGeo(query) {
  const q = query.trim();
  if (!q) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=he&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Geo search failed');
  const json = await res.json();
  return (json.results || []).map((r) => ({
    name: r.name,
    country: r.country || '',
    lat: r.latitude,
    lon: r.longitude,
    timezone: r.timezone || 'UTC'
  }));
}

export async function fetchWeather(lat, lon, startDate, endDate) {
  const key = `wx:${lat.toFixed(2)},${lon.toFixed(2)}:${startDate || ''}:${endDate || ''}`;
  const cached = getCached(key);
  if (cached) return cached;

  let url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`;
  if (startDate && endDate) {
    url += `&start_date=${startDate}&end_date=${endDate}`;
  }
  let res = await fetch(url);
  if (!res.ok) {
    // Fallback to upcoming 7 days if trip dates are out of forecast window
    url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`;
    res = await fetch(url);
  }
  if (!res.ok) throw new Error('Weather failed');
  const json = await res.json();
  const d = json.daily || {};
  const days = (d.time || []).map((date, i) => ({
    date,
    code: d.weathercode?.[i] ?? 0,
    max: d.temperature_2m_max?.[i],
    min: d.temperature_2m_min?.[i],
    precip: d.precipitation_sum?.[i] ?? 0
  }));
  setCached(key, days);
  return days;
}

export function weatherIcon(code) {
  if (code === 0) return '☀️';
  if (code <= 3) return '⛅';
  if (code <= 48) return '🌫️';
  if (code <= 67) return '🌧️';
  if (code <= 77) return '❄️';
  if (code <= 82) return '🌦️';
  return '⛈️';
}

async function photonSearch(query, lat, lon, limit = 18) {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lat=${lat}&lon=${lon}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const json = await res.json();
  return (json.features || []).map((f) => {
    const [pLon, pLat] = f.geometry?.coordinates || [lon, lat];
    const p = f.properties || {};
    return {
      name: p.name || p.street || query,
      localName: p.alt_name || '',
      type: p.osm_value || p.osm_key || 'מקום',
      lat: pLat,
      lon: pLon,
      distanceKm: haversineKm(lat, lon, pLat, pLon)
    };
  });
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

async function queryOverpass(ql) {
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const endpoint of OVERPASS_ENDPOINTS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          body: `data=${encodeURIComponent(ql)}`,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          signal: controller.signal
        });
        clearTimeout(timer);
        if (res.ok) return await res.json();
      } catch (_) {
        clearTimeout(timer);
      }
    }
  }
  return { elements: [] };
}

function dedupeAndSort(items, lat, lon, maxKm) {
  const seen = new Set();
  return items
    .map((item) => ({
      ...item,
      distanceKm: item.distanceKm ?? haversineKm(lat, lon, item.lat, item.lon)
    }))
    .filter((item) => item.name && item.distanceKm <= maxKm)
    .filter((item) => {
      const key = `${item.name.toLowerCase()}:${item.lat.toFixed(3)},${item.lon.toFixed(3)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export async function discoverPlaces(category, lat, lon) {
  const cacheKey = `disc:${category}:${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  let results = [];
  if (category === 'attractions') {
    const batches = await Promise.all([
      photonSearch('museum', lat, lon, 12),
      photonSearch('attraction', lat, lon, 12),
      photonSearch('park', lat, lon, 10)
    ]);
    results = dedupeAndSort(batches.flat(), lat, lon, 6);
  } else if (category === 'kosher') {
    const queries = ['kosher restaurant', 'kosher', 'kosher food', 'כשר'];
    const pBatches = await Promise.all(queries.map((q) => photonSearch(q, lat, lon, 10)));
    const ql = `[out:json][timeout:8];(node["diet:kosher"](around:9000,${lat},${lon});node["kosher"](around:9000,${lat},${lon}););out center;`;
    const osm = await queryOverpass(ql).catch(() => ({ elements: [] }));
    const osmItems = (osm.elements || []).map((el) => ({
      name: el.tags?.name || 'מקום כשר',
      localName: el.tags?.['name:en'] || '',
      type: el.tags?.amenity || 'אוכל כשר',
      lat: el.lat ?? el.center?.lat ?? lat,
      lon: el.lon ?? el.center?.lon ?? lon
    }));
    results = dedupeAndSort([...pBatches.flat(), ...osmItems], lat, lon, 9);
  } else if (category === 'chabad') {
    const queries = [
      'Chabad',
      'Chabad House',
      'Lubavitch',
      'Lubawitsch',
      'Chabad Lubawitsch',
      'בית חב"ד',
      'בית חבד'
    ];
    const batches = await Promise.all(queries.map((q) => photonSearch(q, lat, lon, 8)));
    results = dedupeAndSort(batches.flat(), lat, lon, 25);
  } else if (category === 'stays') {
    const batches = await Promise.all([
      photonSearch('hotel', lat, lon, 15),
      photonSearch('hostel', lat, lon, 10),
      photonSearch('apartment', lat, lon, 10)
    ]);
    results = dedupeAndSort(batches.flat(), lat, lon, 10);
  }

  setCached(cacheKey, results);
  return results;
}

export async function fetchWikipediaDetails(name, lat, lon) {
  for (const lang of ['he', 'en']) {
    try {
      const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(name)}&format=json&origin=*`;
      const sRes = await fetch(searchUrl);
      if (sRes.ok) {
        const sJson = await sRes.json();
        const title = sJson.query?.search?.[0]?.title;
        if (title) {
          const sumUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
          const sumRes = await fetch(sumUrl);
          if (sumRes.ok) {
            const sum = await sumRes.json();
            if (sum.extract) {
              return {
                title: sum.title,
                extract: sum.extract,
                image: sum.thumbnail?.source || null,
                url: sum.content_urls?.desktop?.page || null
              };
            }
          }
        }
      }
    } catch (_) {}
  }
  return {
    title: name,
    extract: `אין ערך ויקיפדיה מפורט עבור "${name}". ניתן לפתוח ניווט במפות לפרטים נוספים.`,
    image: null,
    url: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
  };
}
