import { db } from './db.js';
import { fetchExchangeRates } from './api.js';
import { state, getCurrentTrip, getTripStops, getActiveStop } from './state.js';
import { $, esc, todayISO, formatDateHe, blobToDataURL, toast } from './utils.js';
import { reloadStateFromDB, registerScreenRenderer } from './core.js';
import { renderDocumentsHtml, bindDocumentsEvents } from './documents.js';

const PACKING_TEMPLATES = {
  flight: ['דרכון בתוקף', 'כרטיסי טיסה', 'ביטוח נסיעות', 'מטען ומתאם חשמל', 'סוללת גיבוי'],
  shabbat: ['פמוטים / נרות שבת', 'גביע לקידוש', 'סידור תפילה', 'כיפה / כיסוי ראש', 'יין / מיץ ענבים'],
  general: ['בגדים נוחים', 'נעלי הליכה', 'תרופות אישיות', 'תיק רחצה', 'משקפי שמש']
};

export function renderToolkitScreen() {
  const container = $('#screen-toolkit');
  if (!container) return;

  const trip = getCurrentTrip();
  if (!trip) {
    container.innerHTML = '<div class="card empty-state"><p>צור טיול כדי להשתמש בתיק הטיול.</p></div>';
    return;
  }

  const tab = state.toolkitTab || 'packing';

  container.innerHTML = `
    <div class="card">
      <div class="tabs">
        <button type="button" class="tab-btn ${tab === 'packing' ? 'active' : ''}" data-tab="packing">🎒 אריזה</button>
        <button type="button" class="tab-btn ${tab === 'expenses' ? 'active' : ''}" data-tab="expenses">💳 הוצאות</button>
        <button type="button" class="tab-btn ${tab === 'documents' ? 'active' : ''}" data-tab="documents">📄 מסמכים</button>
        <button type="button" class="tab-btn ${tab === 'share' ? 'active' : ''}" data-tab="share">📤 שיתוף</button>
      </div>
    </div>
    <div id="toolkitBody"></div>
  `;

  const body = $('#toolkitBody');
  if (tab === 'packing') renderPacking(body, trip);
  else if (tab === 'expenses') renderExpenses(body, trip);
  else if (tab === 'documents') body.innerHTML = renderDocumentsHtml(trip);
  else renderShare(body, trip);
}

function renderPacking(body, trip) {
  const items = state.packing.filter((p) => String(p.tripId) === String(trip.id));
  const doneCount = items.filter((p) => p.done).length;
  const readOnly = Boolean(trip.archived);

  body.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3>🎒 רשימת אריזה (${doneCount}/${items.length})</h3>
      </div>
      ${
        !readOnly
          ? `<div class="row-actions">
              <button type="button" class="btn secondary small add-pack-tpl" data-tpl="flight">+ טיסה</button>
              <button type="button" class="btn secondary small add-pack-tpl" data-tpl="shabbat">+ שבת</button>
              <button type="button" class="btn secondary small add-pack-tpl" data-tpl="general">+ בסיסי</button>
            </div>
            <form id="packingForm" class="inline-form">
              <input id="packingTextInput" class="input" type="text" placeholder="הוסף פריט לאריזה..." required />
              <button type="submit" class="btn primary small">הוסף</button>
            </form>`
          : ''
      }
      <div class="list" style="margin-top:10px">
        ${
          items.length
            ? items
                .map(
                  (p) => `
                  <div class="list-item">
                    <label class="pack-label">
                      <input type="checkbox" class="toggle-pack-cb" data-id="${p.id}" ${p.done ? 'checked' : ''} ${readOnly ? 'disabled' : ''} />
                      <span class="${p.done ? 'strike' : ''}">${esc(p.text)}</span>
                    </label>
                    ${!readOnly ? `<button type="button" class="btn danger small del-pack-btn" data-id="${p.id}">✕</button>` : ''}
                  </div>`
                )
                .join('')
            : '<p class="muted">הרשימה ריקה. הוסף פריטים או טען תבנית מוכנה למעלה.</p>'
        }
      </div>
    </div>
  `;
}

function renderExpenses(body, trip) {
  const items = state.expenses.filter((ex) => String(ex.tripId) === String(trip.id));
  const readOnly = Boolean(trip.archived);

  const totals = {};
  items.forEach((ex) => {
    const cur = ex.currency || 'ILS';
    totals[cur] = (totals[cur] || 0) + Number(ex.amount || 0);
  });
  const totalsText = Object.entries(totals)
    .map(([c, val]) => `${val.toFixed(0)} ${c}`)
    .join(' • ');

  body.innerHTML = `
    <div class="card">
      <h3>💱 ממיר מטבע חי</h3>
      <div class="inline-form">
        <input id="fxAmountInput" class="input" type="number" value="100" dir="ltr" />
        <select id="fxFromSelect" class="input">
          <option value="EUR">EUR (€)</option>
          <option value="USD">USD ($)</option>
          <option value="GBP">GBP (£)</option>
          <option value="ILS">ILS (₪)</option>
        </select>
        <button type="button" id="fxConvertBtn" class="btn primary small">המר ל-₪</button>
      </div>
      <div id="fxResultBox" class="muted" style="margin-top:6px"></div>
    </div>

    <div class="card">
      <h3>💳 הוצאות הטיול</h3>
      <div class="badge-pill">${totalsText || 'אין הוצאות עדיין'}</div>
      ${
        !readOnly
          ? `<form id="expenseForm" class="stack-form" style="margin-top:10px">
              <input id="expTitleInput" class="input" type="text" placeholder="על מה שילמנו?" required />
              <div class="inline-form">
                <input id="expAmountInput" class="input" type="number" step="0.01" placeholder="סכום" dir="ltr" required />
                <select id="expCurrencySelect" class="input">
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                  <option value="ILS">ILS</option>
                  <option value="GBP">GBP</option>
                </select>
                <button type="submit" class="btn primary small">הוסף</button>
              </div>
            </form>`
          : ''
      }
      <div class="list" style="margin-top:10px">
        ${items
          .map(
            (ex) => `
            <div class="list-item">
              <div>
                <strong>${esc(ex.title)}</strong>
                <div class="muted">${formatDateHe(ex.date)}</div>
              </div>
              <div class="item-actions">
                <strong dir="ltr">${Number(ex.amount).toFixed(1)} ${esc(ex.currency)}</strong>
                ${!readOnly ? `<button type="button" class="btn danger small del-exp-btn" data-id="${ex.id}">✕</button>` : ''}
              </div>
            </div>`
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderShare(body, trip) {
  body.innerHTML = `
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

export function bindToolkitEvents() {
  registerScreenRenderer('toolkit', renderToolkitScreen);
  bindDocumentsEvents(() => renderToolkitScreen());

  document.addEventListener('click', async (e) => {
    const tabBtn = e.target.closest('#screen-toolkit .tab-btn');
    if (tabBtn) {
      state.toolkitTab = tabBtn.dataset.tab;
      renderToolkitScreen();
      return;
    }

    const tplBtn = e.target.closest('.add-pack-tpl');
    if (tplBtn) {
      const trip = getCurrentTrip();
      if (!trip) return;
      const items = PACKING_TEMPLATES[tplBtn.dataset.tpl] || [];
      for (const text of items) {
        await db.add('packing', { tripId: trip.id, text, done: false });
      }
      await reloadStateFromDB();
      toast('נוספו פריטים לרשימה');
      renderToolkitScreen();
      return;
    }

    const delPack = e.target.closest('.del-pack-btn');
    if (delPack) {
      await db.remove('packing', Number(delPack.dataset.id));
      await reloadStateFromDB();
      renderToolkitScreen();
      return;
    }

    const delExp = e.target.closest('.del-exp-btn');
    if (delExp) {
      await db.remove('expenses', Number(delExp.dataset.id));
      await reloadStateFromDB();
      renderToolkitScreen();
      return;
    }

    if (e.target.id === 'fxConvertBtn') {
      const amount = Number($('#fxAmountInput').value || 0);
      const from = $('#fxFromSelect').value;
      const box = $('#fxResultBox');
      box.textContent = 'טוען שער יציג...';
      try {
        const rates = await fetchExchangeRates(from);
        const ils = amount * (rates.ILS || 1);
        box.innerHTML = `<strong>${amount} ${from} ≈ ${ils.toFixed(2)} ₪</strong>`;
      } catch (_) {
        box.textContent = 'לא ניתן למשוך שער מטבע כרגע';
      }
      return;
    }

    if (e.target.id === 'exportShareHtmlBtn') {
      exportReadOnlyHtml();
    }
  });

  document.addEventListener('change', async (e) => {
    if (e.target.classList.contains('toggle-pack-cb')) {
      const id = Number(e.target.dataset.id);
      const item = state.packing.find((p) => p.id === id);
      if (!item) return;
      item.done = e.target.checked;
      await db.put('packing', item);
      await reloadStateFromDB();
      renderToolkitScreen();
    }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'packingForm') {
      e.preventDefault();
      const trip = getCurrentTrip();
      const text = $('#packingTextInput').value.trim();
      if (!trip || !text) return;
      await db.add('packing', { tripId: trip.id, text, done: false });
      await reloadStateFromDB();
      renderToolkitScreen();
    }

    if (e.target.id === 'expenseForm') {
      e.preventDefault();
      const trip = getCurrentTrip();
      const title = $('#expTitleInput').value.trim();
      const amount = Number($('#expAmountInput').value);
      const currency = $('#expCurrencySelect').value;
      if (!trip || !title || Number.isNaN(amount)) return;
      await db.add('expenses', { tripId: trip.id, title, amount, currency, date: todayISO() });
      await reloadStateFromDB();
      toast('ההוצאה נוספה');
      renderToolkitScreen();
    }
  });
}
