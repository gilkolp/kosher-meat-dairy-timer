import { setWriteListener } from './db.js';
import { scheduleCloudPush, pullSnapshotOnLoad } from './cloud.js';
import { startClocks } from './clocks.js';
import {
  bindCoreEvents,
  reloadStateFromDB,
  renderAll,
  enforceUserNameModal
} from './core.js';
import { bindTripsEvents } from './trips.js';
import { bindArchiveEvents } from './archive.js';
import { bindDiscoveryEvents } from './discovery.js';
import { bindStaysEvents } from './stays.js';
import { bindJournalEvents } from './journal.js';
import { bindDocumentsEvents } from './documents.js';
import { bindSettingsEvents } from './settings.js';
import { bindWhatsNewEvents, checkAndShowWhatsNew } from './whatsnew.js';
import { $ } from './utils.js';

async function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  setWriteListener(() => {
    scheduleCloudPush();
  });

  bindCoreEvents();
  bindTripsEvents();
  bindArchiveEvents();
  bindDiscoveryEvents();
  bindStaysEvents();
  bindJournalEvents();
  bindDocumentsEvents();
  bindSettingsEvents();
  bindWhatsNewEvents();

  // Close buttons for modals & sheets
  document.addEventListener('click', (e) => {
    const closeTarget = e.target.closest('[data-close-modal]');
    if (closeTarget) {
      $(`#${closeTarget.dataset.closeModal}`)?.classList.add('hidden');
    }
  });

  await pullSnapshotOnLoad();
  await reloadStateFromDB();
  startClocks();
  renderAll();
  enforceUserNameModal();
  checkAndShowWhatsNew();
}

init();
