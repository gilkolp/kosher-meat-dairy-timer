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
import { bindToolkitEvents } from './toolkit.js';
import { bindSettingsEvents } from './settings.js';
import { bindWhatsNewEvents, checkAndShowWhatsNew } from './whatsnew.js';
import { bindDateRangePickerEvents } from './datepicker.js';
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
  bindToolkitEvents();
  bindSettingsEvents();
  bindWhatsNewEvents();
  bindDateRangePickerEvents();

  document.addEventListener('click', (e) => {
    const closeTarget = e.target.closest('[data-close-modal]');
    if (closeTarget) {
      $(`#${closeTarget.dataset.closeModal}`)?.classList.add('hidden');
    }
  });

  // Render immediately so there is never a blank white screen
  startClocks();
  renderAll();
  enforceUserNameModal();

  try {
    await reloadStateFromDB();
    renderAll();
  } catch (_) {}

  try {
    const pulled = await pullSnapshotOnLoad();
    if (pulled) {
      await reloadStateFromDB();
      renderAll();
    }
  } catch (_) {}

  checkAndShowWhatsNew();
}

init();
