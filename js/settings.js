import {
  LS_KEYS,
  DEFAULT_HOME_CITY,
  getUserName,
  getHomeCity
} from './state.js';
import { getOrCreateSyncToken, setSyncToken, getCloudStatus, pullSnapshotOnLoad } from './cloud.js';
import { searchGeo } from './api.js';
import { $, esc, toast } from './utils.js';
import { reloadStateFromDB, renderAll, registerScreenRenderer } from './core.js';
import { openWhatsNewModal } from './whatsnew.js';
import { APP_VERSION } from './version.js';

let tokenVisible = false;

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
        <button type="button" id="resetHomeCityBtn" class="btn secondary small">איפוס לירושלים</button>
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
