// Code node "Parse Tap" in workflow/hydrateBot.json (exported copy, edit the node in n8n).

// Owner-only button taps on hydration reminders (callback data h2o|date|slot|answer). Everything else stops here.
const OWNER_ID = Number('YOUR_TELEGRAM_CHAT_ID'); // only taps from this Telegram user count
const TZ = 'America/Los_Angeles';
const AMOUNTS = { full: 24, half: 12, bottle: 16.9, skip: 0, snooze: 0 };

const u = $input.first().json || {};
const cq = u.callback_query;
if (!cq || !cq.from || Number(cq.from.id) !== OWNER_ID) return [];
const m = cq.message || {};
if (!m.chat || Number(m.chat.id) !== OWNER_ID || !m.message_id) return [];

const parts = String(cq.data || '').split('|');
if (parts.length !== 4 || parts[0] !== 'h2o') return [];
const date = parts[1];
const slot = Number(parts[2]);
const answer = parts[3];
if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)) return [];
if (!(slot >= 1 && slot <= 5) || Math.floor(slot) !== slot) return [];
if (!Object.prototype.hasOwnProperty.call(AMOUNTS, answer)) return [];

const pad = function (n) { return String(n).padStart(2, '0'); };
function stamp(d) {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(d).reduce(function (a, x) { a[x.type] = x.value; return a; }, {});
  const h = parseInt(p.hour, 10) % 24;
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, h, +p.minute, +p.second);
  const off = Math.round((wall - Math.floor(d.getTime() / 1000) * 1000) / 60000);
  const a = Math.abs(off);
  const clockOf = function (hh, mm) { return (hh % 12 === 0 ? 12 : hh % 12) + ':' + pad(mm) + ' ' + (hh < 12 ? 'AM' : 'PM'); };
  return {
    iso: p.year + '-' + p.month + '-' + p.day + 'T' + pad(h) + ':' + p.minute + ':' + p.second + (off < 0 ? '-' : '+') + pad(Math.floor(a / 60)) + ':' + pad(a % 60),
    clock: clockOf(h, +p.minute)
  };
}

const now = new Date();
const t = stamp(now);
const snooze = answer === 'snooze';
return [{
  json: {
    kind: snooze ? 'snooze' : 'log',
    log_key: date + '|' + slot,
    log_date: date,
    slot: slot,
    answer: snooze ? 'snoozed' : answer,
    oz: AMOUNTS[answer],
    answered_at: t.iso,
    clock: t.clock,
    resume_clock: stamp(new Date(now.getTime() + 20 * 60000)).clock,
    prompt_message_id: m.message_id,
    query_id: String(cq.id)
  }
}];
