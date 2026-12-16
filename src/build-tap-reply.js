// Code node "Build Tap Reply" in workflow/hydrateBot.json (exported copy, edit the node in n8n).

// --- shared hydration helpers (same block in Build Message and Build Tap Reply) ---
const GOAL_OZ = 120;
const MUG_OZ = 24;
const LAST_PROMPT_MIN = 18 * 60 + 30; // latest a mug prompt can go out, so it is drunk before the 7 PM cutoff
const MIN_GAP = 45;                    // never prompt sooner than 45 min after the last log
const DEFAULT_GAP = { 1: 120, 2: 150, 3: 180, 4: 150 }; // minutes after logging mug N, when there is room
const ICONS = { full: '✅', half: '🌓', bottle: '🍶', skip: '✖️', snoozed: '⏰', unanswered: '⬜' };
const ml = function (oz) { return Math.round((oz * 29.5735) / 5) * 5; };
const fmtOz = function (oz) { return (Math.round(oz * 10) / 10) + 'oz / ' + ml(oz) + 'ml'; };
const clockOfMin = function (m) { const h = Math.floor(m / 60), mm = m % 60; return (h % 12 === 0 ? 12 : h % 12) + ':' + String(mm).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); };
const fmtGap = function (m) { const h = Math.floor(m / 60), mm = Math.round(m % 60); return h ? (h + 'h' + (mm ? ' ' + mm + 'min' : '')) : (mm + 'min'); };

// Los Angeles date and minutes since midnight for an instant.
function laNow(d) {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(d || new Date()).reduce(function (a, x) { a[x.type] = x.value; return a; }, {});
  return { date: p.year + '-' + p.month + '-' + p.day, min: (parseInt(p.hour, 10) % 24) * 60 + parseInt(p.minute, 10) };
}

// Gap before the next mug if mug `slot` is logged at minute `nowMin`, or null if no mug fits before the cutoff.
function gapAfter(slot, nowMin) {
  if (slot >= 5) return null;
  const room = LAST_PROMPT_MIN - nowMin;
  if (room < 15) return null;
  const even = room / (5 - slot);
  return Math.min(room, Math.max(MIN_GAP, Math.min(DEFAULT_GAP[slot], even)));
}

// Latest row per slot for one date. Empty items (no id) are ignored.
function dayRows(items, date) {
  const byKey = {};
  items.forEach(function (it) {
    const r = it.json || {};
    if (r.id === undefined || r.id === null || r.log_date !== date) return;
    if (!byKey[r.log_key] || Number(r.id) > Number(byKey[r.log_key].id)) byKey[r.log_key] = r;
  });
  return byKey;
}

function totalOz(byKey) {
  return Object.keys(byKey).reduce(function (s, k) { return s + (Number(byKey[k].oz) || 0); }, 0);
}

function progressBlock(total, byKey, date, currentSlot) {
  const pct = Math.round((total / GOAL_OZ) * 100);
  const filled = Math.max(0, Math.min(10, Math.round(pct / 10)));
  const bar = '▰'.repeat(filled) + '▱'.repeat(10 - filled);
  const strip = [1, 2, 3, 4, 5].map(function (n) {
    const r = byKey[date + '|' + n];
    if (n === currentSlot && (!r || r.answer === 'unanswered' || r.answer === 'snoozed')) return '💧';
    return r ? (ICONS[r.answer] || '⬜') : '⬜';
  }).join(' ');
  return '📈 Today: <b>' + fmtOz(total) + '</b> of ' + fmtOz(GOAL_OZ) + '\n' +
    bar + ' ' + pct + '%' + (total >= GOAL_OZ ? ' 🏆' : '') + '\n' +
    'Mugs: ' + strip;
}

function callbackBase(date, slot) { return 'h2o|' + date + '|' + slot + '|'; }
// --- end shared helpers ---

// Rewrites the tapped prompt with what was logged, the real total and when the next mug comes.
const tap = $('Plan Tap').first().json;
const date = tap.log_date;
const slot = Number(tap.slot);
const byKey = dayRows($input.all(), date);
const total = totalOz(byKey);

const LABELS = {
  full: '✅ Logged: full mug, ' + fmtOz(24),
  half: '🌓 Logged: half mug, ' + fmtOz(12),
  bottle: '🍶 Logged: bottle, ' + fmtOz(16.9),
  skip: '✖️ Skipped',
  snoozed: '⏰ Snoozed. I will ask again at ' + tap.resume_clock + '.'
};
const TOASTS = { full: 'Logged 24oz', half: 'Logged 12oz', bottle: 'Logged 16.9oz', skip: 'Skipped', snoozed: 'Snoozed 20 min' };

const snoozed = tap.answer === 'snoozed';
const head = '💧'.repeat(slot) + ' <b>Mug ' + slot + ' of 5</b>';
const what = LABELS[tap.answer] + (snoozed ? '' : ' · ' + tap.clock) + (tap.correction ? ' (changed)' : '');

let next = '';
if (!snoozed) {
  if (slot >= 5) {
    next = total >= GOAL_OZ ? '🏁 Last mug done. Goal hit. 🏆' : '🏁 Last mug done. ' + fmtOz(GOAL_OZ - total) + ' short of the goal today.';
  } else if (tap.next_at) {
    next = '⏭ Mug ' + (slot + 1) + ' comes at <b>' + tap.next_clock + '</b>.';
  } else if (tap.log_date !== laNow().date) {
    next = '';
  } else {
    next = '🛑 No more mugs today: too close to the 7 PM cutoff.' + (total >= GOAL_OZ ? ' Goal hit. 🏆' : ' ' + fmtOz(GOAL_OZ - total) + ' short.');
  }
}
const footer = '';

const cb = callbackBase(date, slot);
return [{
  json: {
    snoozed: snoozed,
    toast: TOASTS[tap.answer] + (tap.next_clock && !snoozed && !tap.correction ? ' · next at ' + tap.next_clock : ''),
    text: head + '\n' + what + '\n\n' + progressBlock(total, byKey, date, snoozed ? slot : 0) + (next ? '\n' + next : '') + footer,
    b_full: cb + 'full',
    b_half: cb + 'half',
    b_bottle: cb + 'bottle',
    b_skip: cb + 'skip'
  }
}];
