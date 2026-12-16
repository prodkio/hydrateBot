// Code node "Build Message" in workflow/hydrateBot.json (exported copy, edit the node in n8n).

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

// Builds the prompt for this mug with the real total so far, the pace, when the next one comes, and the buttons.
const ctx = $('Resolve Slot').first().json;
const date = ctx.log_date;
const slot = Number(ctx.slot);
const byKey = dayRows($input.all(), date);
const total = totalOz(byKey);
const now = laNow();

// The 8 AM start (or a manual start) never restarts a day that is already under way.
if (ctx.source === 'start' && Object.keys(byKey).length > 0) return [];

const POOLS = {
  1: [
    'First mug of the day. Add a pinch of sea salt before coffee. 🧂',
    'Sea salt pinch in, drink it down. The morning sodium mug matters most. 🧂',
    '24oz / 710ml with a pinch of sea salt. Before the coffee. 🧂',
    'First mug of 5. Sea salt pinch, drink slow. Set the tone. 🧂',
    'Pinch of sea salt. Sip it down before anything else hits your stomach. 🧂'
  ],
  2: [
    "Second mug. Steady sips, don't chug it. 💧",
    'Check your urine colour — pale straw is the target. 🟡',
    'Refill and drink. Consistency is the whole protocol. 💧',
    "Don't skip this one. The gaps are where the protocol breaks. 🎯"
  ],
  3: [
    'Halfway mug. 24oz / 710ml, steady sips. 💧',
    'Long stretch ahead — this one carries you. 💧',
    'Water first when hunger shows up early. ⚡',
    "Sit down, drink it properly. Don't sip and forget. 💧"
  ],
  4: [
    'Prevents the late-day fog. ⚡',
    "The afternoon mug is the one most people skip. Don't. 💧",
    'This one keeps you sharp through the evening. 🧠',
    'Late-day mug. Keep going. 📈'
  ],
  5: [
    'Final mug of the day. Finish it before the 7 PM cutoff. 🛑',
    'After this, fluids stop at 7 PM sharp. 🛑',
    'Close the hydration day. Cutoff at 7 PM, no exceptions. 🛑',
    'Drink this, then nothing until tomorrow. 🌙'
  ]
};

const referenceBlock = '\n\n📏 <b>Reference sizes:</b>\n' +
  '- Small glass: 8oz / 240ml\n- Standard glass: 12oz / 355ml\n- Pint glass: 16oz / 470ml\n' +
  '- Water bottle: 16.9oz / 500ml\n- Large bottle: 20oz / 590ml\n- <b>Your mug: 24oz / 710ml</b>\n' +
  '- Big bottle: 32oz / 950ml\n- 1 liter: 33.8oz / 1000ml\n- Gallon: 128oz / 3785ml';

const pool = POOLS[slot];
if (!pool) throw new Error('No reminder text for mug ' + slot + '.');
const body = pool[Math.floor(Math.random() * pool.length)];
const drops = '💧'.repeat(slot);
const header = (ctx.source === 'snooze' ? '⏰ <b>Snooze over.</b>\n' : '') +
  drops + ' <b>Mug ' + slot + ' of 5</b> · ' + clockOfMin(now.min);

// Is there room for another mug after this one before the cutoff?
const gap = gapAfter(slot, now.min);
const lastCall = gap === null;

const lines = [];
if (total >= GOAL_OZ) {
  lines.push('🏆 Goal already hit. Anything more is a bonus.');
} else if (lastCall) {
  const left = GOAL_OZ - total;
  lines.push(slot < 5
    ? '🛑 <b>Last mug before the 7 PM cutoff.</b> ' + (left > MUG_OZ ? 'You need <b>' + fmtOz(left) + '</b> to hit the goal.' : 'This gets you to the goal.')
    : (left > MUG_OZ ? '⚠️ You need <b>' + fmtOz(left) + '</b> before the 7 PM cutoff to hit the goal.' : '🎯 This mug gets you to the goal.'));
} else {
  // How many mugs (this one included) still fit before the cutoff if each is logged right away?
  let fits = 1, t = now.min, k = slot, g;
  while (k < 5 && (g = gapAfter(k, t)) !== null) { t += g; k += 1; fits += 1; }
  const left = GOAL_OZ - total;
  const behind = (slot - 1) * MUG_OZ - total;
  if (total + fits * MUG_OZ < GOAL_OZ) {
    const extra = Math.ceil((left - fits * MUG_OZ) / fits);
    lines.push('⚠️ <b>' + fmtOz(left) + '</b> to go and ' + fits + ' mug' + (fits === 1 ? '' : 's') + ' left before the 7 PM cutoff (this one included). Add about ' + extra + 'oz to ' + (fits === 1 ? 'it' : 'each') + '.');
  } else if (slot > 1) {
    lines.push(behind > 0 ? '⚠️ <b>' + fmtOz(behind) + ' behind.</b> Add it on top of this mug if you can.' : '🎯 On pace.');
  }
}
if (!lastCall) lines.push('⏭ Mug ' + (slot + 1) + ' comes ' + fmtGap(gap) + ' after you log this one.');

const text = header + '\n\n🥤 ' + body + '\n\n' +
  progressBlock(total, byKey, date, slot) +
  (lines.length ? '\n' + lines.join('\n') : '') +
  referenceBlock;

const cb = callbackBase(date, slot);
return [{
  json: {
    message: text,
    log_key: ctx.log_key,
    log_date: date,
    slot: slot,
    total_oz: total,
    b_full: cb + 'full',
    b_half: cb + 'half',
    b_bottle: cb + 'bottle',
    b_snooze: cb + 'snooze',
    b_skip: cb + 'skip'
  }
}];
