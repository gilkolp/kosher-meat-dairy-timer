import { getActiveStop, getHomeCity } from './state.js';
import { $, esc } from './utils.js';

let clockInterval = null;

function formatClock(tz) {
  const now = new Date();
  try {
    const time = now.toLocaleTimeString('he-IL', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    const date = now.toLocaleDateString('he-IL', {
      timeZone: tz,
      day: '2-digit',
      month: '2-digit'
    });
    return { time, date };
  } catch (_) {
    return {
      time: now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      date: now.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit' })
    };
  }
}

export function renderClocks() {
  const container = $('#clocksBar');
  if (!container) return;

  const home = getHomeCity();
  const activeStop = getActiveStop();
  const hFmt = formatClock(home.timezone || 'Asia/Jerusalem');

  let destHtml = `
    <div class="clock-pill muted">
      <span>📍 יעד</span>
      <strong dir="ltr">--:--</strong>
    </div>`;

  if (activeStop) {
    const dFmt = formatClock(activeStop.timezone || 'UTC');
    destHtml = `
      <div class="clock-pill">
        <span>📍 ${esc(activeStop.city)} (${esc(dFmt.date)})</span>
        <strong dir="ltr">${esc(dFmt.time)}</strong>
      </div>`;
  }

  container.innerHTML = `
    <div class="clock-pill home">
      <span>🏠 ${esc(home.name)} (${esc(hFmt.date)})</span>
      <strong dir="ltr">${esc(hFmt.time)}</strong>
    </div>
    ${destHtml}
  `;
}

export function startClocks() {
  renderClocks();
  clearInterval(clockInterval);
  clockInterval = setInterval(renderClocks, 1000);
}
