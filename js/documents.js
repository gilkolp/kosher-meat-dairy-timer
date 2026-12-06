import { db } from './db.js';
import { state, getUserName, getCurrentTrip } from './state.js';
import { $, esc, toast } from './utils.js';
import { reloadStateFromDB, registerScreenRenderer } from './core.js';

const CATEGORY_LABELS = {
  insurance: 'ביטוח',
  booking: 'הזמנה',
  ticket: 'כרטיס',
  other: 'אחר'
};

export function renderDocumentsScreen() {
  const container = $('#screen-documents');
  if (!container) return;
  const trip = getCurrentTrip();
  if (!trip) {
    container.innerHTML = '<div class="card empty-state"><p>צור טיול כדי לשמור מסמכים.</p></div>';
    return;
  }

  const docs = state.documents.filter((d) => String(d.tripId) === String(trip.id));
  const readOnly = Boolean(trip.archived);

  container.innerHTML = `
    <div class="card">
      <h3>📄 מסמכי הטיול (${docs.length})</h3>
      ${
        !readOnly
          ? `<form id="docForm" class="stack-form">
              <input id="docTitleInput" class="input" type="text" placeholder="כותרת המסמך (למשל: פוליסת ביטוח)" required />
              <select id="docCatSelect" class="input">
                <option value="insurance">ביטוח</option>
                <option value="booking">הזמנה</option>
                <option value="ticket">כרטיס</option>
                <option value="other">אחר</option>
              </select>
              <input id="docFileInput" class="input" type="file" required />
              <button type="submit" class="btn primary">העלה מסמך</button>
            </form>`
          : ''
      }
    </div>

    <div class="card">
      ${
        docs.length
          ? Object.entries(CATEGORY_LABELS)
              .map(([cat, label]) => {
                const group = docs.filter((d) => d.category === cat);
                if (!group.length) return '';
                return `
                  <div class="doc-group">
                    <h4>${esc(label)}</h4>
                    ${group
                      .map(
                        (d) => `
                        <div class="list-item">
                          <div>
                            <strong>${esc(d.title)}</strong>
                            <div class="muted">${esc(d.fileName || '')}</div>
                            ${d.authorName ? `<div class="author-tag">הועלה ע״י ${esc(d.authorName)}</div>` : ''}
                          </div>
                          <div class="item-actions">
                            ${d.file instanceof Blob ? `<button type="button" class="btn secondary small download-doc-btn" data-id="${d.id}">צפייה / הורדה</button>` : '<span class="muted">במכשיר אחר</span>'}
                            ${!readOnly ? `<button type="button" class="btn danger small delete-doc-btn" data-id="${d.id}">מחק</button>` : ''}
                          </div>
                        </div>`
                      )
                      .join('')}
                  </div>`;
              })
              .join('')
          : '<p class="muted">לא הועלו מסמכים עדיין.</p>'
      }
    </div>
  `;
}

export function bindDocumentsEvents() {
  registerScreenRenderer('documents', renderDocumentsScreen);

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'docForm') {
      e.preventDefault();
      const trip = getCurrentTrip();
      if (!trip) return;
      const title = $('#docTitleInput').value.trim();
      const category = $('#docCatSelect').value;
      const file = $('#docFileInput').files?.[0];
      if (!title || !file) return;

      await db.add('documents', {
        tripId: trip.id,
        title,
        category,
        file,
        fileName: file.name,
        fileType: file.type,
        authorName: getUserName()
      });
      await reloadStateFromDB();
      toast('המסמך נשמר');
      renderDocumentsScreen();
    }
  });

  document.addEventListener('click', async (e) => {
    const dl = e.target.closest('.download-doc-btn');
    if (dl) {
      const doc = state.documents.find((d) => String(d.id) === dl.dataset.id);
      if (!doc || !(doc.file instanceof Blob)) return;
      const url = URL.createObjectURL(doc.file);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName || doc.title;
      a.target = '_blank';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return;
    }

    const del = e.target.closest('.delete-doc-btn');
    if (del) {
      await db.remove('documents', Number(del.dataset.id));
      await reloadStateFromDB();
      toast('המסמך נמחק');
      renderDocumentsScreen();
    }
  });
}
