import { APP_VERSION, CHANGELOG } from './version.js';
import { LS_KEYS } from './state.js';
import { $, esc } from './utils.js';

export function checkAndShowWhatsNew() {
  const lastSeen = localStorage.getItem(LS_KEYS.LAST_SEEN_VERSION);
  if (lastSeen !== APP_VERSION) {
    openWhatsNewModal(false);
  }
}

export function openWhatsNewModal(showAll = true) {
  const modal = $('#whatsNewModal');
  const body = $('#whatsNewBody');
  if (!modal || !body) return;

  const list = showAll ? CHANGELOG : CHANGELOG.slice(0, 1);
  body.innerHTML = list
    .map(
      (entry) => `
      <div class="changelog-block">
        <h4>גרסה ${esc(entry.version)} <small>(${esc(entry.date)})</small></h4>
        <ul>
          ${entry.items.map((item) => `<li>${esc(item)}</li>`).join('')}
        </ul>
      </div>`
    )
    .join('');

  modal.classList.remove('hidden');
}

export function bindWhatsNewEvents() {
  const btn = $('#whatsNewAckBtn');
  if (btn) {
    btn.addEventListener('click', () => {
      localStorage.setItem(LS_KEYS.LAST_SEEN_VERSION, APP_VERSION);
      $('#whatsNewModal')?.classList.add('hidden');
    });
  }
}
