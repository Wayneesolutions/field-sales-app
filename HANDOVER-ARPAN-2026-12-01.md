# Handover for Arpan: auto visits, GPS-off alerts, WhatsApp reports (1 Dec 2026)

**Summary.** The Field Sales app and the CRM now:
- find client visits on their own from the GPS route
- alert the owner and the rep's manager on WhatsApp when a rep's GPS is switched off
- send a WhatsApp report every evening
- send follow-up reminders every morning

All of it is **merged into `main`** in three repos. Nothing is deployed yet.

This builds on the 17 Nov work. Read `HANDOVER.md` first if you haven't.

---

## 1. What changed and where

| Repo | Merge commit on `main` | What |
|---|---|---|
| `CRM-HCM-Field-Service-Management-Platform-backend` | `f3070df` | Stop detection, gaps and alerts, WhatsApp jobs, settings API |
| `CRM-HCM-Field-Service-Management-Platform-frontend` | `5efc097` | Field Sales Team page: alerts, stops, new **Alerts & WhatsApp** tab |
| `field-sales-app` | `0f04887` | "Who did you meet?" cards, GPS-off block screen, heartbeat, fake-GPS flag. **Version 1.1.0 (versionCode 2)** |

**What the owner and rep see:**

1. **Visits detected automatically.**
   - Any stop of 5+ min while on duty becomes a **stop**.
   - On the app's Today screen, the rep gets a card: *"You stopped here 10:40–11:25 · 45 min"*, with two buttons:
     - **Log visit** → pick the client → the existing **Finish visit** screen. The visit gets the GPS arrival and departure times.
     - **Not a meeting** → pick a reason (tea break, traffic…).
   - Stops at the **office** (set by the owner) are ignored.
   - A stop at a spot where an earlier visit happened is shown as that client ("At Sharma Traders?").
   - Starting a visit by hand, as before, still works. If the rep is at a stop, the visit is linked to it.
2. **GPS off while on duty.**
   - The app shows a full-screen **"Location is OFF – Turn on location"** block.
   - The server records the time as **unaccounted**.
   - After 10 min (setting), the **owner + the rep's manager** get a WhatsApp alert.
   - The same happens for these, with their own timing:
     - location permission removed
     - no signal for 20 min (phone off or app killed)
     - fake-GPS app (alert sent at once)
   - "No internet" is **not** penalised. The phone queues points, and when they arrive the gap shrinks or disappears.
3. **Auto check-out at shift end** (default 18:00, setting). Tracking stops even if the rep forgets to check out.
4. **Evening WhatsApp** (default 19:30) to the owner + manager, one message per rep who worked. It covers:
   - visits
   - time with clients
   - km
   - interested clients
   - orders
   - unaccounted time
   - stops not logged
5. **Morning WhatsApp** (default 09:00):
   - Each rep gets their follow-ups for today, taken from the visits' follow-up date.
   - The owner and each manager get a team summary.
6. **CRM web → Field Sales Team:**
   - **Live tab:** a red badge ("GPS OFF", "Offline", "Fake GPS") and "WhatsApp alert sent".
   - **Rep day:**
     - tiles for time with clients, unaccounted time and stops not logged
     - stops on the map (amber = not logged, grey = office / not a visit)
     - a list of gaps
   - **Alerts & WhatsApp tab:** all the settings, the office places, "send now" buttons and the WhatsApp log. The owner edits; managers can only read.

---

## 2. What was tested and what was NOT

**Tested:**
- Backend: `test/salesAutomation.unit.test.js` passes (10 tests). It covers stop detection, gap maths, time zones, report values and WhatsApp text cleaning.
- The backend app loads with the new routes and job.
- Frontend: `tsc` and `npm run build` pass, and eslint is clean on the changed files.
- App: `tsc` passes and the Android bundle exports.

**NOT tested yet (do these first):**
1. **The MongoDB integration test `test/salesAutomation.test.js` has never been run.** MongoDB couldn't be downloaded where this was built. It covers the full flow: stops → visit, office ignored, client matched, GPS-off alert once, fake GPS, offline gap removed by late points, auto check-out, evening report, morning follow-ups, settings permissions. Run it (section 3). If anything fails, it's most likely a small mistake in the test or the code, so fix it before deploying.
2. **Nothing has run on a real phone.** See the checklist in section 6.
3. **No real WhatsApp message has been sent.** Without the keys everything runs in **test mode**: messages are only written to the log.

---

## 3. Run the tests (before deploying)

```bash
cd CRM-HCM-Field-Service-Management-Platform-backend
git pull && npm install

# fast, no database
NODE_ENV=test node --test --test-force-exit test/salesAutomation.unit.test.js

# needs a throwaway MongoDB (it drops the database!)
docker run -d -p 27018:27017 --name crm-test-mongo mongo:7
TEST_MONGO=mongodb://127.0.0.1:27018/crm_test NODE_ENV=test node --test --test-force-exit test/salesAutomation.test.js
TEST_MONGO=mongodb://127.0.0.1:27018/crm_test npm test        # whole suite, to check nothing old broke
```

---

## 4. Deploy

### Backend (EC2 "crm-hcm-management")
1. Run `git pull`. There are **no new npm packages**, but `npm install` does no harm.
2. Optional env vars (in `.env`):
   ```
   WA_TOKEN=            # Meta permanent System User token — leave empty = test mode
   WA_PHONE_NUMBER_ID=  # the WhatsApp Business number that sends
   WA_API_VERSION=v21.0
   WA_TEMPLATE_LANG=en
   SALES_JOBS_DISABLED= # set to true only on a 2nd server, if we ever run two
   ```
3. Restart (PM2). A new job runs **every minute** (`jobs/salesAutomationJob.js`). It handles alerts, auto check-out and the daily WhatsApp messages.
4. Check: `GET /api/v1/manager/sales-team/settings` with an admin token returns the default settings.

New Mongo collections are created automatically: `salessettings`, `salesstops`, `salesmessages`, `salesjobruns`. `SalesDay` gets `gaps`, `lastHeartbeatAt`, `gpsEnabled` and `permission`. Old days still work.

### Frontend
`git pull && npm install && npm run build` (as usual).

### App (v1.1.0)
- GitHub → `field-sales-app` → **Actions → Build APK → Run workflow** (needs the `EXPO_TOKEN` secret; see `HANDOVER.md` section 4).
- Or from a laptop: `eas build -p android --profile apk`.
- Reps install the new APK over the old one, and their login stays.
- **Deploy the backend before giving out the new APK.** The new app calls `/sales/heartbeat` and `/sales/stops`.

---

## 5. WhatsApp setup (Wayne / Arpan)

1. In Meta WhatsApp Manager, create the **7 templates** in `backend/docs/FIELD_SALES_WHATSAPP_TEMPLATES.md`. Category: Utility, language: English. The names must match exactly (`fs_gps_off_alert` …).
2. When Meta approves them, put `WA_TOKEN` and `WA_PHONE_NUMBER_ID` on the server and restart.
3. In CRM web → Field Sales Team → **Alerts & WhatsApp**, press **Send today's report now**. The log should show **sent** (if it shows **failed**, hover to see Meta's error).

How it's built:
- These are **staff** messages: owner, managers and reps.
- They go straight to the Meta Cloud API from one agency number, set by env.
- Customer messages still go through **Regulars**, as before; nothing changed there.
- If we later want each client company to send from its own number (the Loopdesk hub setting), only `services/sales/whatsapp.js` needs to change.
- Phone numbers come from `User.mobile`. A 10-digit number gets the country code from the company's country or currency (`toIntlPhone`). **Make sure the owner, managers and reps have correct mobiles in the CRM.**

---

## 6. First setup for a client + real-phone test

**Owner setup (once):** CRM web → Field Sales Team → Alerts & WhatsApp:
- Set shift start / end, and check the time zone. It comes from the currency: INR → Asia/Kolkata.
- Add the **office** under "Office and other company places". Paste coordinates from Google Maps (right-click → copy).
- Put each rep under a manager (Teams tab) so the right manager gets alerts.

**Phone checklist (new items; the old ones are in `HANDOVER.md` section 6):**
- [ ] Check in, sit at one place for **10+ min**, then move away. Within about 1–2 min a "You stopped here" card appears on Today.
- [ ] **Log visit** → new client → Finish visit. In CRM web, the visit shows the stop's start and end times.
- [ ] Go back to the same place another day. The card should say "At <that client>?".
- [ ] Stop at the office for 10 min. No card appears (grey on the manager map).
- [ ] **Turn GPS off** with the app open. The red block screen appears. After 10 min, the owner and manager get the WhatsApp alert (or a log entry in test mode). Turn GPS on and the block goes away.
- [ ] Turn GPS off with the **app closed**. Within about 20 min an "offline" alert should arrive.
- [ ] Turn **mobile data off** for 20 min while moving, then on. The offline gap should disappear from Rep day once the points upload.
- [ ] Don't check out. At shift end the day closes by itself, and the "On duty" notification goes away on the next upload.
- [ ] Next morning at 09:00, the follow-up WhatsApp reaches the rep and the team summary reaches the owner and manager.
- [ ] Repeat the screen-off tests on a **Xiaomi/Oppo/Vivo** phone.
- [ ] Watch the **battery** over a full day (see section 8).

---

## 7. API reference (new)

**App** (`/api/v1/sales/*`, role `sales_rep`):

| Method | Path | Use |
|---|---|---|
| POST | `/sales/heartbeat` | `{ gpsEnabled, permission: always\|when_in_use\|denied, battery }`. App sends it every 30 s while open |
| GET | `/sales/stops?status=pending` | Today's stops |
| POST | `/sales/stops/:id/visit` | `{ leadId? \| clientName, clientPhone?, purpose? }` → visit with the GPS times (then `PATCH /visits/:id/complete` as before) |
| POST | `/sales/stops/:id/dismiss` | `{ reason }` |
| POST | `/sales/tracking-issue` | Now also accepts `gps_on` and `permission_ok` (closes the gap) |
| POST | `/sales/location` | Points may carry `mocked: true`. The response adds `pendingStops` |
| GET | `/sales/day/today` | The response adds `stops` |

**Manager** (`/api/v1/manager/sales-team/*`):

| Method | Path | Who |
|---|---|---|
| GET | `/settings` | admin + manager |
| PUT | `/settings` | admin only |
| GET | `/messages` | admin only. Last 200 WhatsApp messages |
| POST | `/send-now` | admin only. `{ job: evening_report \| morning_followups }` |

Other changes:
- `GET /rep/:id/day` adds `stops`, `gaps` and `summary`.
- `GET /live` adds `day.openGaps`.

**Code map:**
- `utils/stopDetection.js`: pure stop detection and gap maths.
- `utils/tz.js`: time zones.
- `services/sales/`:
  - `stops.js`: route → stops, matching to the office and known clients.
  - `monitor.js`: gaps, alerts, auto check-out.
  - `reports.js`: day summary, evening and morning messages.
  - `whatsapp.js`, `settings.js`.
- `jobs/salesAutomationJob.js`.
- Models: `models/sales/salesStopSchema.js`, `salesSettingsSchema.js`, `salesMessageSchema.js`, `salesJobRunSchema.js`.

---

## 8. Decisions and known limits

- **The app now records a point every 60 s, even when standing still.** Before, it was every 30 s or 25 m. This is needed to measure time at a client. It may use **more battery**. If reps complain, try 120 s in `src/tracking/tracking.ts` (`timeInterval`). Stops still work, just less precisely.
- **GPS switched off with the app closed:** Android often doesn't wake the app, so the server sees it as **"no signal"** after 15 min. The alert then goes out at 20 min. When the rep opens the app, it reports GPS off properly.
- **Shift hours are one setting per company, every day.** There are no per-rep shifts and no weekly offs. Auto check-out only applies if the rep checked in before the shift end, so overtime check-ins are left alone.
- **Morning follow-ups come only from visits' follow-up dates.** Lead and deal follow-ups are not included yet.
- **The evening report has no "open full report" link.** The manager opens CRM web → Field Sales Team → the rep → the day.
- **Leftover from earlier the same evening:** a separate stand-alone version (its own Postgres server and dashboard) was built first. It was **not used**; this work replaces it. Ignore `field-sales-tracker.zip` if you see it.

## 9. Open items (in order)

1. Run `test/salesAutomation.test.js` against MongoDB and fix anything that fails.
2. Deploy the backend, then the frontend.
3. Build APK v1.1.0 and run the real-phone checklist (section 6).
4. Submit the 7 WhatsApp templates to Meta, then set `WA_TOKEN` / `WA_PHONE_NUMBER_ID`.
5. Ask reps for written consent: location is tracked from check-in to check-out / shift end only (still open from `HANDOVER.md`).
6. Later: per-rep shifts and weekly offs, lead and deal follow-ups in the morning message, and a sending number per company.
