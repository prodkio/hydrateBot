// Code node "Plan Tap" in workflow/hydrateBot.json (exported copy, edit the node in n8n).

// Decides what this tap means and when the next mug is due.
//  - first log of a mug (it was unanswered or snoozed): store the time and schedule the next mug from now
//  - a correction (the mug was already logged): change the amount, keep the original time and schedule
//  - snooze: re-ask in 20 min (snooze on an already logged mug is ignored)
const LAST_PROMPT_MIN = 18 * 60 + 30;
const MIN_GAP = 45;
const DEFAULT_GAP = { 1: 120, 2: 150, 3: 180, 4: 150 };
const LOGGED = ['full', 'half', 'bottle', 'skip'];

const tap = $('Parse Tap').first().json;
const prev = ($input.first() || {}).json || {};
const hasPrev = prev.id !== undefined && prev.id !== null;
const wasLogged = hasPrev && LOGGED.indexOf(prev.answer) !== -1;

if (tap.kind === 'snooze' && wasLogged) return [];

const pad = function (n) { return String(n).padStart(2, '0'); };
const now = new Date();
const p = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
}).formatToParts(now).reduce(function (a, x) { a[x.type] = x.value; return a; }, {});
const today = p.year + '-' + p.month + '-' + p.day;
const nowMin = (parseInt(p.hour, 10) % 24) * 60 + parseInt(p.minute, 10);
const wall = Date.UTC(+p.year, +p.month - 1, +p.day, parseInt(p.hour, 10) % 24, +p.minute, +p.second);
const offMin = Math.round((wall - Math.floor(now.getTime() / 1000) * 1000) / 60000);
const offset = (offMin < 0 ? '-' : '+') + pad(Math.floor(Math.abs(offMin) / 60)) + ':' + pad(Math.abs(offMin) % 60);

let nextAt = '';
let schedule = false;
if (tap.kind === 'log' && wasLogged) {
  nextAt = prev.next_at || '';
} else if (tap.kind === 'log' && tap.log_date === today && tap.slot < 5) {
  const room = LAST_PROMPT_MIN - nowMin;
  if (room >= 15) {
    const gap = Math.min(room, Math.max(MIN_GAP, Math.min(DEFAULT_GAP[tap.slot], room / (5 - tap.slot))));
    const m = Math.min(LAST_PROMPT_MIN, Math.ceil((nowMin + gap) / 5) * 5);
    nextAt = today + 'T' + pad(Math.floor(m / 60)) + ':' + pad(m % 60) + ':00' + offset;
    schedule = true;
  }
}

const nextClock = nextAt ? (function () {
  const h = parseInt(nextAt.substr(11, 2), 10), mm = parseInt(nextAt.substr(14, 2), 10);
  return (h % 12 === 0 ? 12 : h % 12) + ':' + pad(mm) + ' ' + (h < 12 ? 'AM' : 'PM');
})() : '';

return [{
  json: Object.assign({}, tap, {
    correction: tap.kind === 'log' && wasLogged,
    answered_at_store: tap.kind === 'snooze' ? (prev.answered_at || '') : (wasLogged ? (prev.answered_at || tap.answered_at) : tap.answered_at),
    next_at: nextAt,
    next_clock: nextClock,
    schedule_next: schedule
  })
}];
