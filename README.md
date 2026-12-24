# फसल राहत (Fasal Rahat)

A Hindi workflow app for crop-loss relief in Madhya Pradesh. A patwari takes a farmer's application from first check to field survey to the village list. The tehsildar or SDO decides. AI helps with reading and drafting at four of the five steps, and a person makes every decision.

Built for one service: **RBC 6(4) crop-loss relief** (राजस्व पुस्तक परिपत्र खण्ड 6 क्रमांक 4), service 4.11 under the MP Public Services Guarantee Act.

| Demo login | Who | What they do |
|---|---|---|
| `patwari12` | Patwari, circle 12 | Check, survey, publish the list |
| `patwari13` | Patwari, circle 13 | Same, for other villages |
| `tehsildar` | Tehsildar | Decide up to ₹50,000, record payment |
| `sdo` | SDO | Decide above ₹50,000 |

The password for all four is `rahat-2026`. The login page also opens each account with one tap. All people, numbers and cases are fictional.

**A five-minute tour:** open `patwari12` → हरिओम कुशवाह (top of the list, past the deadline) → type or dictate field notes → fill the form from the notes → save → publish the list. Then open `tehsildar` and decide the same case.

**Live app:** https://fasal-rahat.vercel.app (press a demo account on the login page to open it)

## The problem and who it affects

When hail, frost or rain destroys a crop, the farmer is owed relief at fixed rates. The state's own limit for deciding is 30 working days. Three things get in the way:

- **The visit is late.** Farmers near Bhopal told reporters in April 2023 that nobody had come to survey their fields ([101Reporters](https://101reporters.com/article/agriculture/First_heat_then_hailstorm_Madhya_Pradesh_farmers_set_for_another_round_of_compensation_battle)). Relief depends on that visit.
- **The rules sit in scanned circulars.** The amount depends on land held, crop type and damage band. At 50% the rate for a small farmer's rain-fed crop is ₹8,500 per hectare; just above 50% it is ₹17,000. A small slip doubles or halves the payment.
- **The case moves between people.** Patwari, agriculture officer, panchayat, tehsildar and sometimes the SDO all touch it. When a case comes back, the reason has to travel with it.

The first user is the patwari, working on a phone in a field. The second is the tehsildar with a pile of cases to sign.

## What the app does

| Step | Who | What happens | Can go back? |
|---|---|---|---|
| 1. जाँच (check) | Patwari | Reads the application, sees missing or conflicting details | Ask the farmer for a correction |
| 2. सर्वे (survey) | Patwari with the joint team | Records crop, area, damage %, witnesses, photo and location | |
| 3. सूची (list) | Patwari | Prints the loss list for the panchayat board, reads it out, settles objections | Survey again |
| 4. निर्णय (decision) | Tehsildar, or SDO above ₹50,000 | Approves, rejects or returns, always with a written reason | Return for a new survey |
| 5. भुगतान (payment) | Tehsildar | Records the treasury reference | |

- **What needs attention first:** past the deadline, then seven working days or fewer, then returned cases. Each row says why it is there.
- **History:** each case has a नोटशीट, the numbered note sheet used in government files. The database refuses edits and deletions to it.
- **Built for the field:** large touch targets, Hindi or Latin digits, notes that survive a lost signal, photos shrunk on the phone, and dictation through the phone keyboard.

### How closely it follows the real process

The steps come from these documents:

| In the app | Source |
|---|---|
| Rates per hectare | Revenue Department order 407/सात/शा-8/2023, 31 March 2023 |
| Joint survey team, list on the panchayat notice board, reading it to villagers, objections, panchayat verification | RBC 6(4), para 15 |
| Patwari can open a case without an application after a large disaster | RBC 6(4), para 6 |
| Tehsildar up to ₹50,000, SDO up to ₹4 lakh | RBC 6(4), para 9 |
| Minimum ₹5,000, maximum ₹1,20,000, cultivator need not be the landholder | RBC 6(4), Annexure 1, notes 2 to 4 |
| 30 working days | [MP e-District, service 4.11-C](https://mpedistrict.gov.in) |
| Columns of the village list | फसल क्षति पत्रक used by patwaris in Multai tehsil |

The circulars were read as scans on [mppatwari.com](https://mppatwari.com/crop_damage_orders/), which is not an official site. A district relief branch must confirm them, and any later amendment, before real use. They are all in one file, [`src/lib/rules.ts`](src/lib/rules.ts).

## Where AI helps, and why there

| Step | What AI does | Why it is worth it |
|---|---|---|
| Check | Short summary and up to four things to look at in the field | The patwari arrives knowing what to ask |
| Survey | Turns rough notes into form fields | Filling ten boxes on a phone in a field is slow |
| List | Says what to verify for an objection and drafts a neutral note | Objections are written in many ways |
| Decision | Sums up the case; drafts the reason in simple Hindi after the officer has chosen | A clear reason tells the farmer what happened |
| Payment | Nothing | There is nothing to read or write |

**What AI is not allowed to do**

- It never calculates money, eligibility or deadlines. Plain, tested code does.
- It is told never to recommend approval or rejection. The officer picks first, then asks for a draft.
- In the survey, each value must come with the exact words from the notes. If those words are not there, the app drops the value. The patwari sees the words under each box and must confirm them.
- If the notes give the area in bigha, the app asks the patwari to convert it, because a bigha differs by region.
- Farmer and father names, mobile, bank account, IFSC, coordinates and photos are not sent. Names and long numbers are also removed from free text. Village and khasra number are sent, so this is reduced data, not anonymous data.
- Google may use what is sent on Gemini's free plan to improve its products. That is acceptable for this fictional demo. Real cases would need the paid plan.
- The note sheet records what AI filled and whether the person changed it.

If the AI is slow, down or not configured, the screen says so and every step still works by hand.

## How I would measure impact

The प्रगति page works these out from the note sheet, so nobody fills in an extra report.

| Measure | Why |
|---|---|
| Median working days from application to survey | The delay farmers complain about |
| Share decided within 30 working days | The legal promise |
| Share returned for a new survey | Shows whether the first survey was complete |
| Open cases past the deadline | The harm happening now |

**How I would test it:** take last season's registers from two similar tehsils as the baseline, run the app in one for a season, and compare the change in both. I would also time ten surveys on paper and ten in the app, and have a tehsildar re-check a random sample, because faster is no good if damage is recorded wrongly.

**Why I expect it to work:** it removes specific waits. Late cases rise to the top, incomplete surveys are flagged before they reach the tehsildar, and the amount is worked out the same way every time. **What could prove me wrong:** if the real delay is too few staff or late funds, better software will not fix it. The step-by-step timings would show that.

I have not yet watched a patwari use this. That is the first thing I would do next.

## Main technical decisions

- **One function owns the workflow.** [`decide()`](src/lib/workflow.ts) takes a case, a user and a command and returns the next step or a refusal in Hindi. It touches no database, so a test checks every role × step × action.
- **A change and its history are saved together** in one transaction. A version number stops two officers deciding the same case from two screens.
- **Permissions are checked on the server** for every page, photo, action and AI call.
- **SQLite through libSQL.** A local file needs no setup, and the same code talks to a hosted Turso database.
- **Next.js with TypeScript, one stylesheet, few dependencies.** Server-rendered pages keep the phone's work small.
- **Gemini with structured outputs, and a second model as backup.** Replies must match a schema, and Google is told not to store requests. `gemini-helium` writes better, but on the live app it sometimes took over 20 seconds, and the free plan allows 20 requests a day. If it fails or takes more than 8 seconds, `gemini-3.5-flash-lite` answers instead. A daily limit protects the open demo.

```
src/lib/rules.ts      rates, limits, relief calculation
src/lib/workflow.ts   steps, roles, validation
src/lib/checks.ts     warnings that need no AI
src/lib/priority.ts   order of the work list
src/lib/store.ts      database reads and writes
src/lib/ai/           what is sent, prompts, output checks
src/app, components   screens
tests/                rules, workflow, database, AI safety
```

### Not done yet

- Opening the app with no signal. Notes survive a dropped connection, but the page must already be open.
- Links to land records, the e-District portal or the treasury. Details are typed in, and payment is only recorded.
- Limits on repeated login attempts, password change and staff accounts. The four accounts are for the demo.
- Fruit trees, betel vines, silk, and several crops in one case.
- State holidays. Only Sundays and three national holidays are skipped, so deadlines show early, never late.

## Run it locally

Needs Node 22.18 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3210. Demo data loads on the first visit. AI is optional: add `GEMINI_API_KEY` to `.env.local` to turn it on.

```bash
npm test
npm run typecheck
npm run build
```

**To deploy on Vercel:** import the repo, set `SESSION_SECRET` (`openssl rand -hex 32`), `DEMO_MODE=1` and `GEMINI_API_KEY`, then add Turso from the project's Storage tab, which fills in the database settings. On another host, set `DATABASE_URL` and `DATABASE_AUTH_TOKEN` for a Turso database, or leave them empty to use a file on disk.

## Use of AI tools

Built with Claude Code, which gathered the sources and wrote the code and tests.
