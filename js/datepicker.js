import { $, esc, formatDateHe } from './utils.js';

const HE_MONTHS = [
  'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
  'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'
];
const HE_DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth();
let startIso = null;
let endIso = null;
let onConfirmCb = null;

function toIso(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function openDateRangePicker(initialStart, initialEnd, cb) {
  startIso = initialStart || null;
  endIso = initialEnd || null;
  onConfirmCb = cb;

  if (startIso) {
    const [y, m] = startIso.split('-').map(Number);
    if (y && m) {
      viewYear = y;
      viewMonth = m - 1;
    }
  } else {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
  }

  renderCalendar();
  $('#dateRangeModal')?.classList.remove('hidden');
}

function renderCalendar() {
  const titleEl = $('#calMonthTitle');
  const gridEl = $('#calGrid');
  const statusEl = $('#calStatusText');
  const confirmBtn = $('#calConfirmBtn');
  if (!titleEl || !gridEl || !statusEl || !confirmBtn) return;

  titleEl.textContent = `${HE_MONTHS[viewMonth]} ${viewYear}`;

  if (!startIso) {
    statusEl.textContent = 'שלב 1 מתוך 2: סמן תאריך התחלה';
  } else if (!endIso) {
    statusEl.textContent = `שלב 2 מתוך 2: סמן תאריך סיום (אחרי ${formatDateHe(startIso)})`;
  } else {
    statusEl.textContent = `נבחר: ${formatDateHe(startIso)} ← ${formatDateHe(endIso)}`;
  }

  confirmBtn.disabled = !(startIso && endIso);

  const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  let html = HE_DAYS.map((d) => `<div class="cal-dow">${d}</div>`).join('');
  for (let i = 0; i < firstDay; i++) {
    html += '<div class="cal-empty"></div>';
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toIso(viewYear, viewMonth, day);
    const isStart = iso === startIso;
    const isEnd = iso === endIso;
    const inRange = startIso && endIso && iso > startIso && iso < endIso;
    const isDisabledEnd = Boolean(startIso && !endIso && iso < startIso);

    const cls = [
      'cal-day',
      isStart ? 'start' : '',
      isEnd ? 'end' : '',
      inRange ? 'in-range' : '',
      isDisabledEnd ? 'dimmed' : ''
    ].filter(Boolean).join(' ');

    html += `<button type="button" class="${cls}" data-iso="${iso}" ${isDisabledEnd ? 'disabled' : ''}>${day}</button>`;
  }

  gridEl.innerHTML = html;
}

export function bindDateRangePickerEvents() {
  $('#calPrevMonthBtn')?.addEventListener('click', () => {
    viewMonth -= 1;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear -= 1;
    }
    renderCalendar();
  });

  $('#calNextMonthBtn')?.addEventListener('click', () => {
    viewMonth += 1;
    if (viewMonth > 11) {
      viewMonth = 0;
      viewYear += 1;
    }
    renderCalendar();
  });

  $('#calGrid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.cal-day');
    if (!btn || btn.disabled) return;
    const iso = btn.dataset.iso;

    if (!startIso || (startIso && endIso)) {
      // First click (or restarting selection)
      startIso = iso;
      endIso = null;
    } else if (iso < startIso) {
      // Guard: cannot pick end before start
      return;
    } else {
      // Second click: end date >= start date
      endIso = iso;
    }
    renderCalendar();
  });

  $('#calResetBtn')?.addEventListener('click', () => {
    startIso = null;
    endIso = null;
    renderCalendar();
  });

  $('#calConfirmBtn')?.addEventListener('click', () => {
    if (!startIso || !endIso) return;
    $('#dateRangeModal')?.classList.add('hidden');
    if (typeof onConfirmCb === 'function') {
      onConfirmCb(startIso, endIso);
    }
  });
}
