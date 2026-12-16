// Code node "Resolve Slot" in workflow/hydrateBot.json (exported copy, edit the node in n8n).

// Which mug is this prompt for?
//  - 8 AM schedule (or a manual start): mug 1 of today
//  - snooze over: the same mug again
//  - previous mug logged and its gap is over: the next mug
let plan = null;
try { if ($('Plan Tap').isExecuted === true) plan = $('Plan Tap').first().json; } catch (e) { plan = null; }

if (plan) {
  const slot = plan.kind === 'snooze' ? plan.slot : plan.slot + 1;
  return [{ json: { log_date: plan.log_date, slot: slot, log_key: plan.log_date + '|' + slot, source: plan.kind === 'snooze' ? 'snooze' : 'chain' } }];
}

const p = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit'
}).formatToParts(new Date()).reduce(function (a, x) { a[x.type] = x.value; return a; }, {});
const date = p.year + '-' + p.month + '-' + p.day;
return [{ json: { log_date: date, slot: 1, log_key: date + '|1', source: 'start' } }];
