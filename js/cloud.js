import { db, setSuppressWriteNotifications } from './db.js';
import { LS_KEYS } from './state.js';
import { blobToDataURL, dataURLToBlob } from './utils.js';

// =========================================================================
// הגדרות Supabase — החלף בערכים של פרויקט Supabase שלך (אל תטמיע מפתחות פרטיים)
// טבלה נדרשת: app_state (owner_token text primary key, data jsonb, updated_at timestamptz)
// =========================================================================
export const SUPABASE_CONFIG = {
  url: 'https://YOUR-PROJECT-REF.supabase.co',
  publishableKey: 'YOUR_SUPABASE_PUBLISHABLE_KEY',
  table: 'app_state'
};

export function isCloudConfigured() {
  return (
    SUPABASE_CONFIG.url &&
    !SUPABASE_CONFIG.url.includes('YOUR-PROJECT-REF') &&
    SUPABASE_CONFIG.publishableKey &&
    !SUPABASE_CONFIG.publishableKey.includes('YOUR_SUPABASE')
  );
}

export function getOrCreateSyncToken() {
  let token = localStorage.getItem(LS_KEYS.SYNC_TOKEN);
  if (!token) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(LS_KEYS.SYNC_TOKEN, token);
  }
  return token;
}

export function setSyncToken(newToken) {
  localStorage.setItem(LS_KEYS.SYNC_TOKEN, newToken.trim());
}

let pushTimer = null;
let lastSyncStatus = isCloudConfigured() ? 'מוכן לסנכרון' : 'מצב מקומי (נדרשת הגדרת Supabase)';

export function getCloudStatus() {
  return lastSyncStatus;
}

async function buildSnapshot() {
  const [trips, stops, members, journal, documents] = await Promise.all([
    db.getAll('trips'),
    db.getAll('stops'),
    db.getAll('members'),
    db.getAll('journal'),
    db.getAll('documents')
  ]);

  const serializedJournal = await Promise.all(
    journal.map(async (entry) => ({
      ...entry,
      photo: entry.photo instanceof Blob ? await blobToDataURL(entry.photo) : entry.photo || null
    }))
  );

  // Documents sync metadata only; Blob stays on the uploading device
  const serializedDocsMeta = documents.map(({ file, ...meta }) => meta);

  return {
    trips,
    stops,
    members,
    journal: serializedJournal,
    documentsMeta: serializedDocsMeta
  };
}

async function applySnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return;
  setSuppressWriteNotifications(true);
  try {
    for (const store of ['trips', 'stops', 'members', 'journal']) {
      await db.clear(store);
      const list = Array.isArray(snapshot[store]) ? snapshot[store] : [];
      if (store === 'journal') {
        const restored = list.map((item) => ({
          ...item,
          photo: typeof item.photo === 'string' && item.photo.startsWith('data:')
            ? dataURLToBlob(item.photo)
            : null
        }));
        if (restored.length) await db.bulkPut('journal', restored);
      } else if (list.length) {
        await db.bulkPut(store, list);
      }
    }
  } finally {
    setSuppressWriteNotifications(false);
  }
}

export function scheduleCloudPush() {
  if (!isCloudConfigured()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushSnapshotNow().catch(() => {});
  }, 1200);
}

export async function pushSnapshotNow() {
  if (!isCloudConfigured()) return false;
  const token = getOrCreateSyncToken();
  const data = await buildSnapshot();
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.table}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_CONFIG.publishableKey,
        Authorization: `Bearer ${SUPABASE_CONFIG.publishableKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
        'x-owner-token': token
      },
      body: JSON.stringify({
        owner_token: token,
        data,
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    lastSyncStatus = 'מסונכרן לענן';
    return true;
  } catch (_) {
    lastSyncStatus = 'שגיאת ענן — עובד מקומית';
    return false;
  }
}

export async function pullSnapshotOnLoad() {
  if (!isCloudConfigured()) return false;
  const token = getOrCreateSyncToken();
  try {
    const url = `${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.table}?owner_token=eq.${encodeURIComponent(token)}&select=data`;
    const res = await fetch(url, {
      headers: {
        apikey: SUPABASE_CONFIG.publishableKey,
        Authorization: `Bearer ${SUPABASE_CONFIG.publishableKey}`,
        'x-owner-token': token
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (Array.isArray(rows) && rows[0]?.data) {
      await applySnapshot(rows[0].data);
      lastSyncStatus = 'סונכרן מהענן';
      return true;
    }
    lastSyncStatus = 'מחובר לענן';
    return false;
  } catch (_) {
    lastSyncStatus = 'אופליין — נתונים מקומיים';
    return false;
  }
}
