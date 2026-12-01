# Arpan ke liye handover: auto visits, GPS-off alerts, WhatsApp reports (1 Dec 2026)

**Short mein:** Field Sales app aur CRM ab ye sab khud karte hain:
- GPS route se client visits khud pakad lete hain
- rep ka GPS band hone par owner aur rep ke manager ko WhatsApp alert bhejte hain
- har shaam WhatsApp pe report bhejte hain
- har subah follow-up reminders bhejte hain

Saara kaam teeno repos mein **`main` mein merge ho chuka hai**. **Deploy abhi kuch nahi hua.**

Ye 17 Nov wale kaam ke upar bana hai. Agar `HANDOVER.md` nahi padha, pehle woh padh lo.

---

## 1. Kya badla aur kahan

| Repo | `main` pe merge commit | Kya hai |
|---|---|---|
| `CRM-HCM-Field-Service-Management-Platform-backend` | `f3070df` | Stop detection, gaps aur alerts, WhatsApp jobs, settings API |
| `CRM-HCM-Field-Service-Management-Platform-frontend` | `5efc097` | Field Sales Team page pe alerts, stops, aur naya **Alerts & WhatsApp** tab |
| `field-sales-app` | `0f04887` | "Who did you meet?" cards, GPS-off block screen, heartbeat, fake-GPS flag. **Version 1.1.0 (versionCode 2)** |

**Owner aur rep ko kya dikhega:**

1. **Visits apne aap detect hongi.**
   - Duty pe 5+ min kahin ruke to woh ek **stop** ban jaata hai.
   - App ki Today screen pe card aata hai: *"You stopped here 10:40–11:25 · 45 min"*. Usme do buttons hain:
     - **Log visit**: client chuno, phir purani **Finish visit** screen khulti hai. Visit ko GPS wala aane-jaane ka time milta hai.
     - **Not a meeting**: reason chuno (tea break, traffic…).
   - **Office** pe ruke (owner jo set kare) to stop ignore hota hai.
   - Jahan pehle kisi client ki visit hui thi, wahan ruke to card pe wahi client dikhta hai ("At Sharma Traders?").
   - Haath se visit start karna pehle ki tarah chalta hai. Rep kisi stop pe ho to visit us stop se jud jaati hai.
2. **Duty pe GPS band kiya to:**
   - App pe full-screen **"Location is OFF – Turn on location"** aa jaata hai.
   - Server woh time **unaccounted** mein likh deta hai.
   - 10 min baad (setting se badal sakte ho) **owner aur rep ke manager** ko WhatsApp alert jaata hai.
   - Ye cheezein bhi isi tarah pakdi jaati hain, apne timing ke saath:
     - location permission hata di
     - 20 min tak phone se koi signal nahi (phone off ya app band)
     - fake-GPS app (alert turant jaata hai)
   - Sirf internet na hone ki saza **nahi** milti. Phone points queue karke rakhta hai, upload hote hi gap chhota ho jaata hai ya hat jaata hai.
3. **Shift khatam hote hi auto check-out** (default 18:00, setting se). Rep check-out bhool jaaye tab bhi tracking band ho jaati hai.
4. **Shaam ka WhatsApp** (default 19:30) owner aur manager ko jaata hai. Jisne kaam kiya us har rep ka ek message, jisme ho:
   - visits
   - client ke saath time
   - km
   - interested clients
   - orders
   - unaccounted time
   - stops jo log nahi hue
5. **Subah ka WhatsApp** (default 09:00):
   - Har rep ko aaj ke follow-ups (visits ki follow-up date se).
   - Owner aur har manager ko team ki summary.
6. **CRM web → Field Sales Team:**
   - **Live tab:** laal badge ("GPS OFF", "Offline", "Fake GPS") aur "WhatsApp alert sent".
   - **Rep day:**
     - tiles: client ke saath time, unaccounted time, stops not logged
     - map pe stops (amber = log nahi hua, grey = office / visit nahi)
     - gaps ki list
   - **Alerts & WhatsApp tab:** saari settings, office places, "send now" buttons aur WhatsApp log. Owner edit kar sakta hai, manager sirf dekh sakta hai.

---

## 2. Kya test hua, kya NAHI hua

**Test ho chuka hai:**
- Backend: `test/salesAutomation.unit.test.js` pass (10 tests). Ye stop detection, gap ka hisaab, time zones, report ke values aur WhatsApp text cleaning check karte hain.
- Backend app naye routes aur job ke saath load hoti hai.
- Frontend: `tsc` aur `npm run build` pass, aur badli hui files pe eslint clean.
- App: `tsc` pass, Android bundle export ho jaata hai.

**Abhi test NAHI hua (sabse pehle yahi karna):**
1. **MongoDB integration test `test/salesAutomation.test.js` ek baar bhi nahi chala.** Jahan ye bana wahan MongoDB download nahi ho paaya. Ye poora flow check karta hai: stop → visit, office ignore, client match, GPS-off alert sirf ek baar, fake GPS, late points se offline gap hatna, auto check-out, shaam ki report, subah ke follow-ups, settings permissions. Isko chalao (section 3). Kuch fail ho to zyada chance hai test ya code mein chhoti galti ka hai. Deploy se pehle theek karo.
2. **Real phone pe kuch nahi chala.** Checklist section 6 mein hai.
3. **Asli WhatsApp message ek bhi nahi gaya.** Keys ke bina sab **test mode** mein chalta hai, matlab message sirf log mein likhe jaate hain.

---

## 3. Tests chalao (deploy se pehle)

```bash
cd CRM-HCM-Field-Service-Management-Platform-backend
git pull && npm install

# fast, database nahi chahiye
NODE_ENV=test node --test --test-force-exit test/salesAutomation.unit.test.js

# throwaway MongoDB chahiye (ye database DROP kar deta hai!)
docker run -d -p 27018:27017 --name crm-test-mongo mongo:7
TEST_MONGO=mongodb://127.0.0.1:27018/crm_test NODE_ENV=test node --test --test-force-exit test/salesAutomation.test.js
TEST_MONGO=mongodb://127.0.0.1:27018/crm_test npm test        # poora suite, check karo purana kuch toota to nahi
```

---

## 4. Deploy

### Backend (EC2 "crm-hcm-management")
1. `git pull` karo. **Koi naya npm package nahi hai**, phir bhi `npm install` chala lo to koi nuksaan nahi.
2. Optional env vars (`.env` mein):
   ```
   WA_TOKEN=            # Meta ka permanent System User token — khaali = test mode
   WA_PHONE_NUMBER_ID=  # WhatsApp Business number jisse message jaayenge
   WA_API_VERSION=v21.0
   WA_TEMPLATE_LANG=en
   SALES_JOBS_DISABLED= # sirf 2nd server pe true karna, agar kabhi do server chale
   ```
3. Restart karo (PM2). Ek naya job **har minute** chalta hai (`jobs/salesAutomationJob.js`). Ye alerts, auto check-out aur daily WhatsApp messages sambhalta hai.
4. Check: admin token ke saath `GET /api/v1/manager/sales-team/settings` default settings return kare.

Naye Mongo collections apne aap ban jaayenge: `salessettings`, `salesstops`, `salesmessages`, `salesjobruns`. `SalesDay` mein `gaps`, `lastHeartbeatAt`, `gpsEnabled` aur `permission` jud gaye hain. Purane days pehle jaise chalenge.

### Frontend
`git pull && npm install && npm run build` (jaise hamesha karte ho).

### App (v1.1.0)
- GitHub → `field-sales-app` → **Actions → Build APK → Run workflow** (`EXPO_TOKEN` secret chahiye, `HANDOVER.md` section 4 dekho).
- Ya laptop se: `eas build -p android --profile apk`.
- Reps naya APK purane ke upar install karein, login bana rahega.
- **Naya APK baantne se pehle backend deploy karo.** Naya app `/sales/heartbeat` aur `/sales/stops` call karta hai.

---

## 5. WhatsApp setup (Wayne / Arpan)

1. Meta WhatsApp Manager mein **7 templates** banao. List `backend/docs/FIELD_SALES_WHATSAPP_TEMPLATES.md` mein hai. Category: Utility, language: English. Naam bilkul same hone chahiye (`fs_gps_off_alert` …).
2. Meta approve kar de to server pe `WA_TOKEN` aur `WA_PHONE_NUMBER_ID` daalo aur restart karo.
3. CRM web → Field Sales Team → **Alerts & WhatsApp** pe **Send today's report now** dabao. Log mein **sent** aana chahiye. **failed** aaye to us pe hover karke Meta ka error dekho.

Ye kaise bana hai:
- Ye **staff** messages hain: owner, managers aur reps.
- Ek hi agency number se seedha Meta Cloud API ko jaate hain (number env se set hota hai).
- Customer wale messages pehle ki tarah **Regulars** se hi jaate hain. Wahan kuch nahi badla.
- Baad mein har client company ko apne number se bhejna ho (Loopdesk hub setting), to sirf `services/sales/whatsapp.js` badalni padegi.
- Phone numbers `User.mobile` se aate hain. 10 digit ke number pe country code company ke country ya currency se lagta hai (`toIntlPhone`). **Dhyan rakhna ki CRM mein owner, managers aur reps ke mobile sahi hon.**

---

## 6. Client ka first setup + real-phone test

**Owner setup (ek baar):** CRM web → Field Sales Team → Alerts & WhatsApp:
- Shift start/end set karo aur time zone check karo. Ye currency se aata hai: INR → Asia/Kolkata.
- "Office and other company places" mein **office** daalo. Google Maps se coordinates paste karo (right-click → copy).
- Har rep ko kisi manager ke neeche daalo (Teams tab), taaki sahi manager ko alert jaaye.

**Phone checklist (naye points; purane `HANDOVER.md` section 6 mein hain):**
- [ ] Check-in karo, ek jagah **10+ min** baitho, phir chale jao. 1–2 min mein Today pe "You stopped here" card aana chahiye.
- [ ] **Log visit** → new client → Finish visit. CRM web mein visit pe stop wala start aur end time dikhna chahiye.
- [ ] Kisi aur din usi jagah jao. Card pe "At <wahi client>?" aana chahiye.
- [ ] Office pe 10 min ruko. Koi card nahi aana chahiye (manager map pe grey).
- [ ] App khuli rakh ke **GPS band karo**. Laal block screen aani chahiye. 10 min baad owner aur manager ko WhatsApp alert (test mode mein log entry). GPS on karo, block hat jaana chahiye.
- [ ] **App band** karke GPS off karo. ~20 min mein "offline" alert aana chahiye.
- [ ] Chalte hue 20 min **mobile data off** rakho, phir on karo. Points upload hote hi Rep day se offline gap hat jaana chahiye.
- [ ] Check-out mat karo. Shift khatam hone pe day khud band ho jaana chahiye, aur agle upload pe "On duty" notification hat jaani chahiye.
- [ ] Agli subah 09:00 pe rep ko follow-up WhatsApp, aur owner aur manager ko team summary aani chahiye.
- [ ] Screen-off wale tests **Xiaomi/Oppo/Vivo** phone pe dobara karo.
- [ ] Poore din ki **battery** dekho (section 8).

---

## 7. API reference (naye)

**App** (`/api/v1/sales/*`, role `sales_rep`):

| Method | Path | Kaam |
|---|---|---|
| POST | `/sales/heartbeat` | `{ gpsEnabled, permission: always\|when_in_use\|denied, battery }`. App khuli ho to har 30 s bhejti hai |
| GET | `/sales/stops?status=pending` | Aaj ke stops |
| POST | `/sales/stops/:id/visit` | `{ leadId? \| clientName, clientPhone?, purpose? }` → GPS time wali visit banti hai (phir pehle ki tarah `PATCH /visits/:id/complete`) |
| POST | `/sales/stops/:id/dismiss` | `{ reason }` |
| POST | `/sales/tracking-issue` | Ab `gps_on` aur `permission_ok` bhi leta hai (gap band karta hai) |
| POST | `/sales/location` | Points mein `mocked: true` aa sakta hai. Response mein `pendingStops` bhi aata hai |
| GET | `/sales/day/today` | Response mein `stops` bhi aata hai |

**Manager** (`/api/v1/manager/sales-team/*`):

| Method | Path | Kaun |
|---|---|---|
| GET | `/settings` | admin + manager |
| PUT | `/settings` | sirf admin |
| GET | `/messages` | sirf admin. Last 200 WhatsApp messages |
| POST | `/send-now` | sirf admin. `{ job: evening_report \| morning_followups }` |

Baaki badlaav:
- `GET /rep/:id/day` mein `stops`, `gaps` aur `summary` jud gaye.
- `GET /live` mein `day.openGaps` juda.

**Code kahan hai:**
- `utils/stopDetection.js`: stop detection aur gap ka hisaab (pure functions).
- `utils/tz.js`: time zones.
- `services/sales/`:
  - `stops.js`: route se stops, office aur purane clients se matching.
  - `monitor.js`: gaps, alerts, auto check-out.
  - `reports.js`: din ki summary, shaam aur subah ke messages.
  - `whatsapp.js`, `settings.js`.
- `jobs/salesAutomationJob.js`.
- Models: `models/sales/salesStopSchema.js`, `salesSettingsSchema.js`, `salesMessageSchema.js`, `salesJobRunSchema.js`.

---

## 8. Faisle aur limits

- **App ab har 60 s ek point leti hai, khade rehne pe bhi.** Pehle 30 s ya 25 m pe leti thi. Client ke paas kitna time bita, ye naapne ke liye zaroori hai. Isse **battery zyada lag sakti hai**. Reps shikayat karein to `src/tracking/tracking.ts` mein `timeInterval` 120 s karke dekho. Stops tab bhi chalenge, bas thoda kam accurate.
- **App band ho aur GPS off kiya:** Android aksar app ko jagata nahi, isliye server 15 min baad ise **"no signal"** maanta hai aur alert 20 min pe jaata hai. Rep app kholega tab app GPS off ki sahi report bhejegi.
- **Shift hours poori company ke liye ek hi setting hain, har din ke liye.** Per-rep shift aur weekly off abhi nahi hain. Auto check-out tabhi hota hai jab rep ne shift end se pehle check-in kiya ho, isliye overtime check-ins ko nahi chheda jaata.
- **Subah ke follow-ups sirf visits ki follow-up date se aate hain.** Lead aur deal ke follow-ups abhi shaamil nahi hain.
- **Shaam ki report mein "full report" ka link nahi hai.** Manager CRM web → Field Sales Team → rep → din kholega.
- **Usi shaam ka bacha kaam:** pehle ek alag standalone version bana tha (apna Postgres server aur dashboard). Woh **use nahi hua**, ye kaam usi ki jagah hai. `field-sales-tracker.zip` dikhe to ignore karo.

## 9. Pending kaam (isi order mein)

1. MongoDB pe `test/salesAutomation.test.js` chalao, jo fail ho woh theek karo.
2. Backend deploy karo, phir frontend.
3. APK v1.1.0 banao aur real-phone checklist chalao (section 6).
4. 7 WhatsApp templates Meta ko submit karo, phir `WA_TOKEN` / `WA_PHONE_NUMBER_ID` set karo.
5. Reps se likhit consent lo: location sirf check-in se check-out / shift end tak track hoti hai (ye `HANDOVER.md` se pending hai).
6. Baad mein: per-rep shifts aur weekly offs, subah ke message mein lead aur deal follow-ups, aur har company ka apna sending number.
