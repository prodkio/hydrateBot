// Code node "Chain Still Valid?" in workflow/hydrateBot.json (exported copy, edit the node in n8n).

// After waiting for the next mug's time: send it only if this tap is still the one that logged the
// previous mug (a later correction keeps the same time) and the next mug has not been prompted already.
const plan = $('Plan Tap').first().json;
const rows = $input.all().map(function (i) { return i.json || {}; }).filter(function (r) { return r.id !== undefined && r.id !== null; });
const mine = rows.filter(function (r) { return r.log_key === plan.log_key; })[0];
const nextKey = plan.log_date + '|' + (plan.slot + 1);
const already = rows.some(function (r) { return r.log_key === nextKey; });
if (!mine || mine.answered_at !== plan.answered_at_store || mine.next_at !== plan.next_at) return [];
if (already) return [];
return [{ json: { ok: true } }];
