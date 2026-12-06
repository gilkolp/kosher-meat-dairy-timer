import {
  state,
  LS_KEYS,
  DEFAULT_HOME_CITY,
  getUserName,
  getHomeCity,
  getCurrentTrip,
  getTripStops,
  getActiveStop
} from './state.js';
import { getOrCreateSyncToken, setSyncToken, getCloudStatus, pullSnapshotOnLoad } from './cloud.js';
import { searchGeo } from './api.js';
import { $, esc, formatDateHe, blobToDataURL, toast } from './utils.js';
import { reloadStateFromDB, renderAll, registerScreenRenderer } from './core.js';
import { openWhatsNewModal } from './whatsnew.js';
import { APP_VERSION } from './version.js';

let tokenVisible = false;

export function renderShareScreen() {
  const container = $('#screen-share');
  if (!container) return;
  const trip = getCurrentTrip();
  if (!trip) {
    container.innerHTML = '<div class="card empty-state"><p>צור טיול כדי לייצא דף שיתוף למשפחה ולחברים.</p></div>';
    return;
  }
  container.innerHTML = `
    <div class="card">
      <h3>📤 שיתוף הטיול (צפייה בלבד)</h3>
      <p class="muted">ייצוא קובץ HTML עצמאי אחד עם המסלול, החלק הפעיל והיומן (ללא קבצי מסמכים). שולחים בוואטסאפ או במייל כדי שיעקבו אחריכם.</p>
      <button type="button" id="exportShareHtmlBtn" class="btn primary">הורד דף שיתוף (HTML)</button>
    </div>
  `;
}

async function exportReadOnlyHtml() {
  const trip = getCurrentTrip();
  if (!trip) return;
  const stops = getTripStops(trip.id);
  const active = getActiveStop();
  const entries = state.journal
    .filter((j) => String(j.tripId) === String(trip.id))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const entriesHtml = (
    await Promise.all(
      entries.map(async (j) => {
        const img = j.photo instanceof Blob ? `<img src="${await blobToDataURL(j.photo)}" style="max-width:100%;border-radius:10px;margin-top:8px;">` : '';
        return `<div style="background:#fff;padding:14px;border-radius:12px;margin-bottom:12px;border:1px solid #e2e8f0">
          <strong>${formatDateHe(j.date)}</strong> ${j.authorName ? `<small>(${esc(j.authorName)})</small>` : ''}
          <p>${esc(j.text)}</p>${img}
        </div>`;
      })
    )
  ).join('');

  const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(trip.name)}</title></head>
  <body style="font-family:sans-serif;background:#f4f7f6;color:#0f172a;max-width:640px;margin:auto;padding:16px">
    <h1 style="color:#0e7c66">🧳 ${esc(trip.name)} (${esc(trip.country)})</h1>
    <p>${formatDateHe(trip.startDate)} ← ${formatDateHe(trip.endDate)}</p>
    ${active ? `<div style="background:#0e7c66;color:#fff;padding:10px 14px;border-radius:10px">📍 חלק פעיל כעת: <strong>${esc(active.city)}</strong></div>` : ''}
    <h2>🗺️ מסלול</h2>
    <ul>${stops.map((s) => `<li><strong>${esc(s.city)}</strong> (${formatDateHe(s.arrivalDate)} ← ${formatDateHe(s.departureDate)})</li>`).join('')}</ul>
    <h2>📓 יומן</h2>
    ${entriesHtml || '<p>אין רשומות יומן עדיין.</p>'}
  </body></html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${trip.name}-share.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('דף השיתוף הורד בהצלחה');
}

export function renderSettingsScreen() {
  const container = $('#screen-settings');
  if (!container) return;

  const userName = getUserName();
  const homeCity = getHomeCity();
  const token = getOrCreateSyncToken();
  const maskedToken = tokenVisible ? token : `${token.slice(0, 6)}••••••••••••••••${token.slice(-4)}`;
  const liteKey = localStorage.getItem(LS_KEYS.LITEAPI_KEY) || '';

  container.innerHTML = `
    <div class="card">
      <h3>👤 השם שלי</h3>
      <form id="settingsNameForm" class="inline-form">
        <input id="settingsNameInput" class="input" type="text" value="${esc(userName)}" required />
        <button type="submit" class="btn primary small">שמור שם</button>
      </form>
    </div>

    <div class="card">
      <h3>☁️ ענן ומכשירים (Supabase)</h3>
      <div class="muted">סטטוס: <strong>${esc(getCloudStatus())}</strong></div>
      <div class="token-box" dir="ltr">${esc(maskedToken)}</div>
      <div class="row-actions">
        <button type="button" id="toggleTokenBtn" class="btn secondary small">${tokenVisible ? 'הסתר קוד' : 'הצג קוד'}</button>
        <button type="button" id="copyTokenBtn" class="btn secondary small">העתק קוד</button>
      </div>
      <form id="connectDeviceForm" class="inline-form">
        <input id="connectTokenInput" class="input" type="text" placeholder="הדבק קוד ממכשיר אחר" dir="ltr" />
        <button type="submit" class="btn primary small">חבר מכשיר</button>
      </form>
    </div>

    <div class="card">
      <h3>🏠 עיר הבית (לשעון הראשי)</h3>
      <div class="muted">עיר נוכחית: <strong>${esc(homeCity.name)}</strong> (${esc(homeCity.timezone)})</div>
      <div class="inline-form">
        <input id="homeCityQueryInput" class="input" type="text" placeholder="חפש עיר בית..." />
        <button type="button" id="searchHomeCityBtn" class="btn primary small">חפש</button>
        <button type="button" id="resetHomeCityBtn" class="btn secondary small">אפס לירושלים</button>
      </div>
      <div id="homeCityResults" class="geo-results"></div>
    </div>

    <div class="card">
      <h3>🔑 מפתח מחירי מלונות (LiteAPI)</h3>
      <form id="liteApiForm" class="inline-form">
        <input id="liteApiInput" class="input" type="password" value="${esc(liteKey)}" placeholder="הזן מפתח LiteAPI אישי" dir="ltr" />
        <button type="submit" class="btn primary small">שמור</button>
        <button type="button" id="clearLiteApiBtn" class="btn danger small">נתק</button>
      </form>
    </div>

    <div class="card">
      <h3>ℹ️ אודות</h3>
      <p class="muted">הטיולים שלי — גרסה ${APP_VERSION}</p>
      <button type="button" id="openWhatsNewFromSettingsBtn" class="btn secondary small">מה חדש — כל הגרסאות</button>
    </div>
  `;
}

export function bindSettingsEvents() {
  registerScreenRenderer('share', renderShareScreen);
  registerScreenRenderer('settings', renderSettingsScreen);

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'settingsNameForm') {
      e.preventDefault();
      const val = $('#settingsNameInput').value.trim();
      if (!val) {
        toast('לא ניתן להשאיר שם ריק', 'error');
        return;
      }
      localStorage.setItem(LS_KEYS.USER_NAME, val);
      toast('השם עודכן');
    }

    if (e.target.id === 'connectDeviceForm') {
      e.preventDefault();
      const tok = $('#connectTokenInput').value.trim();
      if (!tok) return;
      setSyncToken(tok);
      await pullSnapshotOnLoad();
      await reloadStateFromDB();
      toast('המכשיר חובר לקוד הסנכרון');
      renderAll();
    }

    if (e.target.id === 'liteApiForm') {
      e.preventDefault();
      const key = $('#liteApiInput').value.trim();
      if (key) localStorage.setItem(LS_KEYS.LITEAPI_KEY, key);
      toast('מפתח LiteAPI נשמר');
    }
  });

  document.addEventListener('click', async (e) => {
    if (e.target.id === 'exportShareHtmlBtn') {
      exportReadOnlyHtml();
      return;
    }

    if (e.target.id === 'toggleTokenBtn') {
      tokenVisible = !tokenVisible;
      renderSettingsScreen();
      return;
    }

    if (e.target.id === 'copyTokenBtn') {
      const tok = getOrCreateSyncToken();
      try {
        await navigator.clipboard.writeText(tok);
        toast('קוד הסנכרון הועתק');
      } catch (_) {
        toast('העתק ידנית מהתיבה', 'error');
      }
      return;
    }

    if (e.target.id === 'searchHomeCityBtn') {
      const q = $('#homeCityQueryInput').value.trim();
      if (!q) return;
      const box = $('#homeCityResults');
      box.innerHTML = '<p class="muted">מחפש...</p>';
      try {
        const res = await searchGeo(q);
        box._items = res;
        box.innerHTML = res
          .map((g, i) => `<button type="button" class="geo-pick home-city-pick" data-idx="${i}">${esc(g.name)}, ${esc(g.country)}</button>`)
          .join('');
      } catch (_) {
        box.innerHTML = '<p class="muted">שגיאה בחיפוש</p>';
      }
      return;
    }

    const pick = e.target.closest('.home-city-pick');
    if (pick) {
      const g = $('#homeCityResults')._items[Number(pick.dataset.idx)];
      localStorage.setItem(LS_KEYS.HOME_CITY, JSON.stringify(g));
      toast(`עיר הבית עודכנה ל-${g.name}`);
      renderAll();
      return;
    }

    if (e.target.id === 'resetHomeCityBtn') {
      localStorage.setItem(LS_KEYS.HOME_CITY, JSON.stringify(DEFAULT_HOME_CITY));
      toast('עיר הבית אופסה לירושלים');
      renderAll();
      return;
    }

    if (e.target.id === 'clearLiteApiBtn') {
      localStorage.removeItem(LS_KEYS.LITEAPI_KEY);
      toast('מפתח LiteAPI נמחק');
      renderSettingsScreen();
      return;
    }

    if (e.target.id === 'openWhatsNewFromSettingsBtn') {
      openWhatsNewModal(true);
    }
  });
}
