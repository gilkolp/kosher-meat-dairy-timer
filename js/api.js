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
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=he&format=json`;
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      if (json.results?.length) {
        return json.results.map((r) => ({
          name: r.name,
          country: r.country || '',
          lat: r.latitude,
          lon: r.longitude,
          timezone: r.timezone || 'UTC'
        }));
      }
    }
  } catch (_) {}

  // Fallback to Photon
  try {
    const pUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5`;
    const pRes = await fetch(pUrl);
    if (pRes.ok) {
      const pJson = await pRes.json();
      return (pJson.features || []).map((f) => ({
        name: f.properties?.name || q,
        country: f.properties?.country || '',
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        timezone: 'UTC'
      }));
    }
  } catch (_) {}

  return [];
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

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
];

async function queryOverpass(ql) {
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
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
  return { elements: [] };
}

function mapOverpassElement(el, centerLat, centerLon, fallbackType) {
  const tags = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat == null || lon == null) return null;
  const name = tags['name:he'] || tags.name || tags['name:en'] || '';
  if (!name) return null;

  return {
    name,
    localName: tags['name:en'] && tags['name:en'] !== name ? tags['name:en'] : (tags.name !== name ? tags.name : ''),
    type: tags.tourism || tags.historic || tags.amenity || tags.leisure || fallbackType,
    phone: tags.phone || tags['contact:phone'] || '',
    website: tags.website || tags['contact:website'] || '',
    openingHours: tags.opening_hours || '',
    lat,
    lon,
    distanceKm: haversineKm(centerLat, centerLon, lat, lon)
  };
}

async function photonSearch(query, lat, lon, limit = 15) {
  try {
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
        phone: '',
        website: '',
        openingHours: '',
        lat: pLat,
        lon: pLon,
        distanceKm: haversineKm(lat, lon, pLat, pLon)
      };
    });
  } catch (_) {
    return [];
  }
}

function dedupeAndSort(items, lat, lon, maxKm) {
  const seen = new Set();
  return items
    .filter(Boolean)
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
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 35);
}

export async function discoverPlaces(category, lat, lon) {
  const cacheKey = `disc3:${category}:${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  let results = [];
  if (category === 'attractions') {
    const ql = `[out:json][timeout:8];(
      nwr["tourism"~"attraction|museum|viewpoint|gallery|theme_park|zoo"](around:6000,${lat},${lon});
      nwr["historic"~"monument|castle|ruins|memorial"](around:6000,${lat},${lon});
    );out center 40;`;
    const osm = await queryOverpass(ql);
    const osmItems = (osm.elements || []).map((el) => mapOverpassElement(el, lat, lon, 'אטרקציה'));
    results = dedupeAndSort(osmItems, lat, lon, 6);
    if (results.length < 5) {
      const fb = await Promise.all([photonSearch('museum', lat, lon, 10), photonSearch('park', lat, lon, 10)]);
      results = dedupeAndSort([...results, ...fb.flat()], lat, lon, 6);
    }
  } else if (category === 'kosher') {
    const ql = `[out:json][timeout:8];(
      nwr["diet:kosher"~"yes|only"](around:9000,${lat},${lon});
      nwr["kosher"="yes"](around:9000,${lat},${lon});
      nwr["amenity"~"restaurant|cafe|fast_food|bakery"]["name"~"[Kk]osher|כשר"](around:9000,${lat},${lon});
    );out center 30;`;
    const osm = await queryOverpass(ql);
    const osmItems = (osm.elements || []).map((el) => mapOverpassElement(el, lat, lon, 'כשר'));
    const pBatches = await Promise.all(['kosher', 'kosher restaurant', 'כשר'].map((q) => photonSearch(q, lat, lon, 8)));
    results = dedupeAndSort([...osmItems, ...pBatches.flat()], lat, lon, 9);
  } else if (category === 'chabad') {
    const ql = `[out:json][timeout:8];(
      nwr["name"~"Chabad|Lubavitch|Lubawitsch|חב.?ד",i](around:25000,${lat},${lon});
      nwr["amenity"="place_of_worship"]["religion"="jewish"](around:15000,${lat},${lon});
    );out center 25;`;
    const osm = await queryOverpass(ql);
    const osmItems = (osm.elements || []).map((el) => mapOverpassElement(el, lat, lon, 'בית חב"ד / קהילה'));
    const pBatches = await Promise.all(['Chabad', 'Chabad House', 'Lubavitch', 'בית חבד'].map((q) => photonSearch(q, lat, lon, 6)));
    results = dedupeAndSort([...osmItems, ...pBatches.flat()], lat, lon, 25);
  } else if (category === 'stays') {
    const ql = `[out:json][timeout:8];(
      nwr["tourism"~"hotel|hostel|guest_house|apartment|resort"](around:10000,${lat},${lon});
    );out center 35;`;
    const osm = await queryOverpass(ql);
    const osmItems = (osm.elements || []).map((el) => mapOverpassElement(el, lat, lon, 'לינה'));
    results = dedupeAndSort(osmItems, lat, lon, 10);
    if (results.length < 5) {
      const fb = await photonSearch('hotel', lat, lon, 12);
      results = dedupeAndSort([...results, ...fb], lat, lon, 10);
    }
  }

  setCached(cacheKey, results);
  return results;
}

export async function fetchWikipediaDetails(name, lat, lon) {
  for (const lang of ['he', 'en']) {
    try {
      // Try exact name search first
      const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(name)}&format=json&origin=*`;
      const sRes = await fetch(searchUrl);
      let title = null;
      if (sRes.ok) {
        const sJson = await sRes.json();
        title = sJson.query?.search?.[0]?.title || null;
      }
      // Fallback to Geosearch around exact coordinates
      if (!title && lat != null && lon != null) {
        const geoUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}|${lon}&gsradius=1200&gslimit=1&format=json&origin=*`;
        const gRes = await fetch(geoUrl);
        if (gRes.ok) {
          const gJson = await gRes.json();
          title = gJson.query?.geosearch?.[0]?.title || null;
        }
      }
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
    } catch (_) {}
  }
  return {
    title: name,
    extract: `לא נמצא ערך ויקיפדיה מפורט עבור "${name}". תוכל לפתוח ניווט ישיר במפות.`,
    image: null,
    url: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
  };
}

export async function fetchExchangeRates(base = 'ILS') {
  const cacheKey = `fx:${base}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;
  const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
  if (!res.ok) throw new Error('FX failed');
  const json = await res.json();
  if (json.result !== 'success') throw new Error('FX error');
  setCached(cacheKey, json.rates);
  return json.rates;
}
