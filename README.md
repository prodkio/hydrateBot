# hydrateBot 💧

A Telegram bot that gets you to drink your water, built as one [n8n](https://n8n.io) workflow.

Every morning it sends you a message with buttons. You tap what you drank, and it logs the amount, shows your real total for the day, and only then schedules the next reminder. It times each reminder from when you actually logged the last one, and fits them all in before a fluid cutoff in the evening (7 PM by default).

It runs on your phone through Telegram, so it works when you're out. Nothing to install on the phone.

```
💧💧 Mug 2 of 5 · 10:05 AM

🥤 Refill and drink. Consistency is the whole protocol. 💧

📈 Today: 24oz / 710ml of 120oz / 3550ml
▰▰▱▱▱▱▱▱▱▱ 20%
Mugs: ✅ 💧 ⬜ ⬜ ⬜
🎯 On pace.
⏭ Mug 3 comes 2h 30min after you log this one.

[ ✅ Mug 24oz ] [ 🌓 Half 12oz ] [ 🍶 Bottle 16.9oz ]
[ ⏰ 20 min ]   [ ✖️ Skip ]
```

After you tap, the buttons go away and the message turns into a receipt:

```
💧💧 Mug 2 of 5
✅ Logged: full mug, 24oz / 710ml · 10:12 AM

📈 Today: 48oz / 1420ml of 120oz / 3550ml
▰▰▰▰▱▱▱▱▱▱ 40%
Mugs: ✅ ✅ ⬜ ⬜ ⬜
⏭ Mug 3 comes at 12:45 PM.
```

## How the day runs

- **Mug 1** is sent at 8 AM. That's the only fixed time.
- **Each next mug** is sent only after you log the previous one, at log time plus a gap. The default gaps after mugs 1 to 4 are 2h, 2.5h, 3h and 2.5h.
- **Running late?** The gaps shrink so the remaining mugs still fit before 6:30 PM, so the last one is drunk before the 7 PM cutoff. A gap never goes below 45 min, except to squeeze in the last mug. If there's no room left, it tells you how short you are instead.
- **Buttons:**
  - **Mug, Half and Bottle** log 24oz, 12oz and 16.9oz.
  - **Skip** logs nothing, but the chain moves on.
  - **20 min** asks again in 20 minutes.
- **If you ignore a reminder,** it replies to it to nudge you: 30 minutes later, then every 45 minutes, at most 3 times, and never after 6:45 PM.
- **It can tell when you're behind.** If you're falling short, it says by how much and how many oz to add to each remaining mug.
- **Every tap is stored** in an n8n data table (`hydration_log`), so you have a history you can read or export.

## What you need

- A Telegram account.
- An n8n instance. This can be **n8n Cloud** (paid) **or the free self-hosted Community Edition**; see [Run it free without an n8n subscription](#run-it-free-without-an-n8n-subscription).
  - n8n **1.113.1 or newer**, because the workflow uses data tables.

## Setup

### 1. Make a Telegram bot

1. In Telegram, message [@BotFather](https://t.me/BotFather) and send `/newbot`. Pick a name, for example `hydrateBot`. Copy the **bot token** it gives you.
2. Message [@userinfobot](https://t.me/userinfobot). It replies with your numeric **user id**, which is your chat id.
3. Open your new bot and press **Start**. A bot can't message you until you've messaged it first.

> Use a fresh bot for this. Telegram sends a bot's button taps to only one place, so if another active n8n workflow already listens to the same bot, the taps will go there instead.

### 2. Create the data table

In n8n, go to **Overview → Data tables → Create data table**. Name it `hydration_log` and add these columns:

| column | type |
| --- | --- |
| `log_key` | string |
| `log_date` | string |
| `slot` | number |
| `answer` | string |
| `oz` | number |
| `prompt_message_id` | number |
| `prompted_at` | string |
| `answered_at` | string |
| `next_at` | string |

The workflow finds the table by this exact name, so keep it `hydration_log`.

### 3. Fill in your values

```bash
./configure.sh <your_chat_id> <your_timezone>
```

For example:

```bash
./configure.sh 123456789 Europe/Berlin
```

This writes `workflow/hydrateBot.configured.json`. The timezone is optional and defaults to `America/Los_Angeles`. Use an [IANA name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones).

You can also skip the script and do it by hand. In `workflow/hydrateBot.json`:

- replace `YOUR_TELEGRAM_CHAT_ID` (5 places) with your chat id;
- replace `America/Los_Angeles` (6 places) with your timezone.

### 4. Import and connect

1. In n8n, go to **Workflows → Import from File** and choose `workflow/hydrateBot.configured.json`.
2. Create a **Telegram** credential with your bot token, then select it on the 6 Telegram nodes:
   - Send Hydration Reminder
   - Send Nudge
   - Telegram Taps
   - Answer Tap
   - Edit Snoozed
   - Edit Logged
3. The 7 data table nodes find `hydration_log` by name. If one shows an error, open it and pick the table from the list.
4. Save, then **activate** (publish) the workflow.

### 5. Start today

The first reminder comes tomorrow at 8 AM. To start right now, open the workflow and click **Execute workflow** on the `Day Start 8 AM` node. Mug 1 arrives in Telegram; tap a button and the chain takes it from there.

## Run it free without an n8n subscription

n8n's **Community Edition** is free to self-host and runs this workflow fine. It needs two things:

1. **A computer that stays on.** Reminders are hours apart, and n8n has to be running when each one is due. If the machine sleeps or shuts down, n8n catches up when it comes back, but late. Good options:
   - a desktop or mini PC at home that never sleeps;
   - a Raspberry Pi;
   - a small cloud server, such as a free-tier VM or a VPS for about $5 a month.

   A laptop that sleeps is fine for testing, but not for daily use.
2. **A public HTTPS address.** Telegram has to deliver your button taps to n8n, and it only sends them to an `https://` URL. A tunnel gives your machine one without opening ports.

### Option A: Docker plus a tunnel (works at home)

Install [Docker](https://docs.docker.com/get-docker/). Then get a public HTTPS URL with one of these:

- **ngrok** (free account, one free static domain):
  ```bash
  ngrok http --url=your-name.ngrok-free.app 5678
  ```
  Your URL is `https://your-name.ngrok-free.app`. It stays the same every time, which is what you want.
- **Cloudflare Tunnel** (free):
  - Quick test, but the URL changes on every restart:
    ```bash
    cloudflared tunnel --url http://localhost:5678
    ```
  - For daily use, set up a [named tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/) on your own domain so the URL stays fixed.

Start n8n with that URL. Use your own timezone:

```bash
docker volume create n8n_data
```

```bash
docker run -d --name n8n --restart unless-stopped -p 5678:5678 \
  -e GENERIC_TIMEZONE=America/Los_Angeles -e TZ=America/Los_Angeles \
  -e WEBHOOK_URL=https://your-name.ngrok-free.app/ \
  -v n8n_data:/home/node/.n8n \
  docker.n8n.io/n8nio/n8n
```

Open http://localhost:5678, create your owner account, and follow [Setup](#setup).

A few things that trip people up:

- `WEBHOOK_URL` must be your public `https://` address. If it's missing, n8n registers `http://localhost…` with Telegram, and taps never arrive.
- Don't use n8n's own `--tunnel` flag. It's for testing only.
- If the tunnel URL changes, update `WEBHOOK_URL`, restart n8n, then turn the workflow off and on again so it re-registers with Telegram.
- To see what Telegram has on file, open `https://api.telegram.org/bot<token>/getWebhookInfo` in a browser.

### Option B: a small cloud server

On a VPS you can skip the tunnel. Point a domain at the server and put n8n behind a reverse proxy such as Caddy, which gets the HTTPS certificate for you. n8n's own guides cover this, for example [Docker Compose on a server](https://docs.n8n.io/hosting/installation/server-setups/docker-compose/). Set `WEBHOOK_URL` to `https://your.domain/`, then follow [Setup](#setup).

### Without Docker

If you have Node.js 20 or newer:

```bash
npx n8n
```

Set `WEBHOOK_URL`, `GENERIC_TIMEZONE` and `TZ` in the environment first, the same as above.

## Make it yours

The numbers live at the top of the code nodes. The shared block is repeated in **Build Message** and **Build Tap Reply**, and part of it in **Plan Tap**, so change all three:

| setting | default | meaning |
| --- | --- | --- |
| `GOAL_OZ` | `120` | daily goal in oz (120oz ≈ 3.5 L) |
| `MUG_OZ` | `24` | one full mug |
| `LAST_PROMPT_MIN` | `18 * 60 + 30` | latest a reminder can go out (6:30 PM) |
| `MIN_GAP` | `45` | shortest gap between mugs, in minutes |
| `DEFAULT_GAP` | `{1:120, 2:150, 3:180, 4:150}` | gap after each mug when there's time |

Other things you can change:

- **Start time:** the `Day Start 8 AM` schedule node.
- **Button amounts:**
  - `AMOUNTS` in **Parse Tap**;
  - the labels in **Build Tap Reply**;
  - the button text in **Send Hydration Reminder**.
- **Cutoff wording** ("7 PM"): text in **Build Message** and **Build Tap Reply**.
- **Last nudge time:** **More Nudges?** (`1125` = 6:45 PM).
- **Reminder messages:** the `POOLS` lists in **Build Message**. The mug 1 messages mention a pinch of sea salt; swap in your own.

The `src/` folder has a readable copy of every code node so you can browse the logic on GitHub. The workflow file is the source of truth, so edit the nodes in n8n.

## How it works inside

```
Day Start 8 AM ─┐
Wait 20 min ────┼─► Resolve Slot ► Get Today Rows ► Build Message ► Send Hydration Reminder ► Log Prompt
Chain valid ────┘                                                                              │
                                              Wait 30 min ◄────────────────────────────────────┘
                                                  ▼
                                  Check Slot Row ► Still Unanswered? ► Send Nudge ► More Nudges? ► Wait 45 min ↺

Telegram Taps ► Parse Tap ► Get Slot Row ► Plan Tap ► Save Tap ► Get Day Rows ► Build Tap Reply ► Answer Tap ► Snoozed?
   snoozed ► Edit Snoozed ► Wait 20 min ► (asks the same mug again)
   logged  ► Edit Logged ► Schedule Next? ► Wait Until Next ► Get Chain Rows ► Chain Still Valid? ► (next mug)
```

- Each mug is one row in `hydration_log`, keyed by `date|slot`. Taps upsert that row, so the day total is the sum of `oz`.
- Button data looks like `h2o|2026-12-15|2|full`. **Parse Tap** ignores anything that isn't from your chat id.
- **Chain Still Valid?** stops a next mug from being sent twice.

## License

MIT. See [LICENSE](LICENSE).
