import { db } from './db.js';
import { state, getUserName, getCurrentTrip } from './state.js';
import { $, esc, todayISO, formatDateHe, blobToDataURL, toast } from './utils.js';
import { reloadStateFromDB, registerScreenRenderer } from './core.js';

let slideIndex = 0;
let slideEntries = [];

export async function renderJournalScreen() {
  const container = $('#screen-journal');
  if (!container) return;
  const trip = getCurrentTrip();
  if (!trip) {
    container.innerHTML = '<div class="card empty-state"><p>צור טיול כדי לכתוב ביומן.</p></div>';
    return;
  }

  const entries = state.journal
    .filter((j) => String(j.tripId) === String(trip.id))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const readOnly = Boolean(trip.archived);

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3>📓 יומן הטיול (${entries.length})</h3>
        ${entries.length ? '<button type="button" id="openSlideshowBtn" class="btn primary small">🎞️ מצגת סיום</button>' : ''}
      </div>
      ${
        !readOnly
          ? `<form id="journalForm" class="stack-form">
              <input id="journalDateInput" class="input" type="date" value="${todayISO()}" required />
              <textarea id="journalTextInput" class="input" rows="3" placeholder="מה עשינו היום?" required></textarea>
              <input id="journalPhotoInput" class="input" type="file" accept="image/*" />
              <button type="submit" class="btn primary">שמור רשומה</button>
            </form>`
          : ''
      }
    </div>

    <div id="journalEntriesBox" class="list">
      ${
        entries.length
          ? entries
              .map(
                (j) => `
                <div class="card journal-card" data-entry-id="${j.id}">
                  <div class="journal-meta">
                    <strong>${formatDateHe(j.date)}</strong>
                    ${j.authorName ? `<span class="author-tag">נכתב ע״י ${esc(j.authorName)}</span>` : ''}
                  </div>
                  <p>${esc(j.text)}</p>
                  <div class="journal-photo-slot"></div>
                  ${!readOnly ? `<button type="button" class="btn danger small delete-journal-btn" data-id="${j.id}">מחק</button>` : ''}
                </div>`
              )
              .join('')
          : '<div class="card empty-state"><p class="muted">היומן ריק. תעד את הרגע הראשון!</p></div>'
      }
    </div>
  `;

  for (const j of entries) {
    if (j.photo instanceof Blob) {
      const url = await blobToDataURL(j.photo);
      const slot = container.querySelector(`[data-entry-id="${j.id}"] .journal-photo-slot`);
      if (slot) slot.innerHTML = `<img src="${url}" alt="תמונת יומן" class="journal-img" />`;
    }
  }
}

async function showSlide(idx) {
  if (!slideEntries.length) return;
  slideIndex = (idx + slideEntries.length) % slideEntries.length;
  const entry = slideEntries[slideIndex];
  const imgUrl = entry.photo instanceof Blob ? await blobToDataURL(entry.photo) : '';
  $('#slideCounter').textContent = `${slideIndex + 1} / ${slideEntries.length}`;
  $('#slideDate').textContent = formatDateHe(entry.date);
  $('#slideText').textContent = entry.text;
  $('#slideAuthor').textContent = entry.authorName ? `מאת: ${entry.authorName}` : '';
  const imgEl = $('#slideImage');
  if (imgUrl) {
    imgEl.src = imgUrl;
    imgEl.classList.remove('hidden');
  } else {
    imgEl.classList.add('hidden');
  }
}

export function bindJournalEvents() {
  registerScreenRenderer('journal', renderJournalScreen);

  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'journalForm') {
      e.preventDefault();
      const trip = getCurrentTrip();
      if (!trip) return;
      const date = $('#journalDateInput').value;
      const text = $('#journalTextInput').value.trim();
      const file = $('#journalPhotoInput').files?.[0] || null;
      if (!text) return;

      await db.add('journal', {
        tripId: trip.id,
        date,
        text,
        photo: file,
        authorName: getUserName()
      });
      await reloadStateFromDB();
      toast('הרשומה נשמרה ביומן');
      renderJournalScreen();
    }
  });

  document.addEventListener('click', async (e) => {
    const delBtn = e.target.closest('.delete-journal-btn');
    if (delBtn) {
      await db.remove('journal', Number(delBtn.dataset.id));
      await reloadStateFromDB();
      toast('הרשומה נמחקה');
      renderJournalScreen();
      return;
    }

    if (e.target.id === 'openSlideshowBtn') {
      const trip = getCurrentTrip();
      if (!trip) return;
      slideEntries = state.journal
        .filter((j) => String(j.tripId) === String(trip.id))
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      if (!slideEntries.length) return;
      $('#slideshowModal')?.classList.remove('hidden');
      showSlide(0);
    }
  });

  $('#slidePrevBtn')?.addEventListener('click', () => showSlide(slideIndex - 1));
  $('#slideNextBtn')?.addEventListener('click', () => showSlide(slideIndex + 1));
  $('#slideCloseBtn')?.addEventListener('click', () => $('#slideshowModal')?.classList.add('hidden'));
}
