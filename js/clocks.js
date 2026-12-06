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
    <div class="clock-box muted">
      <div class="clock-city">יעד הטיול</div>
      <div class="clock-time" dir="ltr">--:--:--</div>
      <div class="clock-date">אין חלק פעיל</div>
    </div>`;

  if (activeStop) {
    const dFmt = formatClock(activeStop.timezone || 'UTC');
    destHtml = `
      <div class="clock-box">
        <div class="clock-city">${esc(activeStop.city)}</div>
        <div class="clock-time" dir="ltr">${esc(dFmt.time)}</div>
        <div class="clock-date">${esc(dFmt.date)}</div>
      </div>`;
  }

  container.innerHTML = `
    <div class="clock-box home">
      <div class="clock-city">${esc(home.name)} (בית)</div>
      <div class="clock-time" dir="ltr">${esc(hFmt.time)}</div>
      <div class="clock-date">${esc(hFmt.date)}</div>
    </div>
    ${destHtml}
  `;
}

export function startClocks() {
  renderClocks();
  clearInterval(clockInterval);
  clockInterval = setInterval(renderClocks, 1000);
}
