# Job Acquisition OS

A free job-search workspace that takes you from finding a role to accepting an offer. Your resume and jobs stay in your browser.

**Live:** https://akash-sharma-job-acquisition-os.vercel.app · **Made by Akash Sync Agent**

![Landing page](docs/screenshots/landing.jpg)

## What it does
| Step | What you get |
|---|---|
| **Find** | Real postings from [FreeHire](https://github.com/strelov1/freehire) (MIT, keyless public API), filtered by country, work mode and eligibility ("Remote: accepts India", onsite city, visa). Each job keeps its original link, source and posted date; the app never invents jobs. Government notices are kept only with an official .gov.in/.nic.in link and a future last date. |
| **Score** | Gemini scores fit against **your own resume**. If AI fails, a labelled keyword score is used. |
| **Job facts** | Salary (or "Not disclosed"), employment type, experience, shift / time zone, location and who can apply, all parsed from the posting. |
| **Tailor** | Tailored resume (JSON Resume schema, ATS layout), cover letter and recruiter-read simulation, with a fact check that flags numbers, names and skills not in your resume. PDF and DOCX exports are labelled as AI-assisted. |
| **Apply** | You apply on the employer's site yourself. After you click "Apply on site" and confirm, the job moves to **Applied**. |
| **Track** | Application tracker with 8 stages (Saved → Applied → Screening → Interviewing → Offer → Accepted, plus Rejected and Withdrawn), stage dates, a next action with a due date, and .ics reminders. |
| **Interviews** | Add rounds by hand or automatically: an optional **Google Calendar** scan (read-only), a **pasted invite email**, or an **.ics file**. AI finds the company, round, time (converted to your time zone) and meeting link, then matches the invite to a tracked job. Nothing is added until you confirm. |
| **Prepare** | Per-round prep (recruiter, HR, technical, hiring manager, panel, salary): likely questions, STAR drafts built only from your resume facts, red flags with honest fixes, and questions to ask. Includes an AI **mock interview** that scores each answer. |
| **Profile match** | Paste your LinkedIn Experience section or upload your LinkedIn data export (Positions.csv, Skills.csv, Email Addresses.csv) to find jobs, dates, email and skills that differ from your resume. Browser-only, no AI, no LinkedIn access or scraping. Merged from the Autonomous Job Outreach and LinkedIn footprint mapper repos. |
| **Outreach** | Drafts you send yourself (Gmail compose link or .eml). The app never sends outreach for you. Test mode prefixes `[TEST - please ignore]`. |
| **Report** | Weekly progress PDF, insights, milestones, CSV export and a JSON backup. |

| | |
|---|---|
| ![Tracker](docs/screenshots/tracker.jpg) | ![Job facts](docs/screenshots/job-facts.jpg) |
| ![Interview prep](docs/screenshots/prep.jpg) | ![Interview auto-add](docs/screenshots/h-calendar.jpg) |

*Screenshots use test data.*

## Sign-in
- **Google sign-in is required** for the app; public pages (landing, About, Privacy, Terms, Security, Accessibility, Feedback) stay open. There is no guest mode. If `GOOGLE_CLIENT_ID` is missing, the app shows "Sign-in unavailable".
- Clicking "Start" opens Google straight away (One Tap / FedCM prompt, plus Google's own button). The notice under it says that by continuing you confirm you are 18 or older and accept the Terms and Privacy policy. A mobile number is **optional** and sits in a collapsed section.
- Every app API (`/api/ai/*`, `/api/jobs/*`, `/api/admin/*`) requires a Google ID token in `Authorization: Bearer`. The server checks the audience (= `GOOGLE_CLIENT_ID`), issuer and expiry with `google-auth-library`, and returns 401 if any check fails. The client refreshes the token silently, retries once, and otherwise asks you to sign in again without losing your work.
- No OAuth client secret is used anywhere.

![Sign-in](docs/screenshots/signin.jpg)

## Privacy summary
Full text: [/privacy](https://akash-sharma-job-acquisition-os.vercel.app/privacy).
- **In your browser only:** resume, jobs, notes, interview rounds, preferences and your Gemini key. They are stored in `localStorage` per Google account and do not sync across devices. "Delete everything" is on the Privacy page.
- **Sent to the owner's Google Sheet** (via Apps Script):
  - when you sign in: your Google name and email, an optional mobile number, visit dates and count, a random device id, a light device hint, your user agent and your first referral link;
  - feedback you send;
  - anonymous funnel steps, including the role, country and work mode you chose.
- **Sent to Google Gemini**, per AI request: your resume text and the job text, or interview-invite text. The free tier may use this content to improve Google's products.
- **Sent to FreeHire:** only job titles, country and city, entry-level and government flags. Never your resume, name or phone number.
- **Google Calendar (optional):**
  - the scope is `calendar.events.readonly` only, with incremental consent;
  - the token stays in memory in your browser tab and is never stored on our server;
  - "Disconnect" revokes it.
- **No Gmail scope** is requested.
- **Analytics:** GoatCounter counts anonymous steps without cookies. It is **off until you allow it**, and it respects GPC and Do Not Track.
- No ad scripts, and the site sets no cookies of its own (Google sign-in may set Google's).

## Admin (owner only)
Sign in normally with the `ADMIN_EMAIL` account, and an **Admin** link appears in the sidebar. The server confirms it from your verified token, and `/admin` returns 404 for everyone else. Every admin action re-verifies the token and is written to the **Admin log**.
- **Overview:**
  - DAU/WAU and sign-up trends;
  - the funnel (visit → profile → job viewed → applied → stages);
  - cohorts;
  - pie charts of channel, work mode, role, country and device;
  - feedback sentiment and themes.
- **Pitch:** Shark Tank India (₹) and US ($) sections built from real metrics, with TAM/SAM/SOM and pricing that you enter yourself. Also a unit-economics calculator and a CAC proxy by channel; revenue fields are marked as placeholders.
- **Users:** search and CSV export, a multi-account review flag, and DPDP deletion. Deleting needs the email typed again, and removes the user's rows from Users, Events, Feedback and Comments.
- **Feedback:** set the status, reply, and export as CSV.
- **Comments:** publish, hide or flag.
- **Settings:**
  - a site banner;
  - the auto-reply mode (stays **test** until you switch it);
  - a pricing switch (off by default; Razorpay is a stub).

| | |
|---|---|
| ![Admin overview](docs/screenshots/admin-overview.jpg) | ![Admin pitch](docs/screenshots/admin-pitch.jpg) |

## Setup
```
npm install
npm run dev      # http://localhost:3000 (Express mirror in server.ts)
npm run build    # Vite client + build/server.cjs
npm test
```
On Vercel, the APIs run as functions in `api/` and share `server/` with `server.ts`.

**Environment variables** (see `.env.example`):
| Name | Required | Purpose |
|---|---|---|
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | yes | OAuth Web client ID, the same value in both |
| `FEEDBACK_SCRIPT_URL`, `FEEDBACK_SECRET` | for Sheet logging and admin | Apps Script Web app URL and shared secret |
| `ADMIN_EMAIL` | for /admin | Owner Google email |
| `GEMINI_API_KEY` | optional | Server fallback key; users can add their own free key in Settings |
| `VITE_GOATCOUNTER_CODE` | optional | GoatCounter site code, or `off` |

**Google Cloud OAuth:**
1. Create a Web client and add the site under Authorised JavaScript origins.
2. Under Data access, add the scopes `openid`, `email`, `profile` and the optional `https://www.googleapis.com/auth/calendar.events.readonly`.
3. Enable the Google Calendar API.

The calendar scope is **sensitive**. Users see Google's "unverified app" warning until you publish the app and pass Google's verification, which needs a privacy policy link, a verified domain and a demo video. No paid security assessment is needed. Details are in `docs/FEEDBACK_SETUP.md`.

### Apps Script (owner Google Sheet)
1. Create a Google Sheet, then go to Extensions → Apps Script and paste `scripts/apps-script/Code.gs`.
2. In Script properties, set `SECRET` (the same value as `FEEDBACK_SECRET`) and `NOTIFY` (your email). `AUTO_REPLY_MODE` defaults to `test`.
3. Run **setup** once. It creates the Users, Events (with Detail), Feedback, Comments, Config and Admin log tabs.
4. Deploy as a Web app (execute as you; access: anyone). Put the URL in `FEEDBACK_SCRIPT_URL`.
5. After every Code.gs change, create a **new deployment version**.

Full guide: `docs/FEEDBACK_SETUP.md`. Search Console and Bing: `docs/SEO_SETUP.md`.

## Licence, credits and copyright
- Code: **MIT** © 2026 Akash Sync Agent (Akash Sharma). See [`LICENSE`](LICENSE).
- **Brand not licensed** ([`NOTICE`](NOTICE)): the names "Akash Sync Agent" and "Job Acquisition OS", the logo and the OG card may not be reused. Forks must rebrand.
- Third-party work, all under MIT, Apache-2.0, BSD or ISC:
  - FreeHire;
  - JSON Resume schema;
  - RenderCV and jsonresume-theme-even layouts;
  - JobSync and JobHunter (ideas only);
  - Recharts and its d3 dependencies;
  - google-auth-library;
  - and others.

  Authors and licence texts: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
  Code libraries are MIT/Apache-2.0/BSD/ISC; the four self-hosted typefaces (Fraunces, Geist, Geist Mono, Instrument Serif) are SIL OFL-1.1 and credited there. GSAP was removed (non-listed licence).
- The app shows **"Made by Akash Sync Agent"** in the footer, the sidebar, the About page and, optionally, in exported files.

More docs: `docs/PROMISE_AUDIT.md` (each landing claim and its status), `docs/LEGAL_COPY_AUDIT.md`, `docs/FREEHIRE.md`, `DESIGN.md`.


## One-stop job search, no key (t345u)
Upload or paste a CV (or pick a role) and JAOS finds and ranks jobs with **no API key**:
- **Sources:** about 65,000 open jobs, collected every 6 hours by `scripts/collect-jobs.ts` (`.github/workflows/collect-jobs.yml`) into a snapshot on the `jobs-data` branch: Workday (195 verified employer career sites), Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Personio, Teamtailor, BambooHR, Breezy, Jobvite and JOIN (company boards from outscal/OpenJobs and career-ops, plus boards found in public apply links), and Himalayas, Remote OK, Remotive, Arbeitnow, Jobicy, Working Nomads, We Work Remotely (RSS) and NoDesk (RSS). FreeHire and the official government sources stay live.
- **Ranking in the browser:** MiniSearch BM25 plus a 100-point score (skills 35, role/seniority 30, domain 20, location 15, penalties for missing licences, clearance, or age limits on cadre exams). The CV never leaves the browser.
- **Tabs:** Corporate, Consulting, Remote Global, International, and Government, which is split into age-capped cadre exams and all-age lateral, Consultant and Young Professional roles.
- **Other portals:** about 50 deep links (LinkedIn, Naukri, Indeed, Foundit and more) with the role and place prefilled. JAOS does not scrape them.
- **Gemini key:** optional, under "Enhance with AI". Adding your own free key unlocks a résumé tailored to each job, cover letters, outreach, interview prep and AI fit scores. Google sign-in and résumé storage are unchanged.
- **Precision:** strict role-cluster matching, penalties for a different field, domain or level, a 45/100 cut-off and de-duplication. Run `npx tsx scripts/precision-eval.ts` to see precision@20 for three test profiles.
- **Government tiers:** postgraduates, professionals and anyone with 5+ years of experience don't see peon, MTS, clerk or Group C/D clerical posts unless they tick "Show all levels".

Credits: outscal/OpenJobs and career-ops-hq/career-ops (MIT), srbhr/Resume-Matcher (Apache-2.0), lucaong/minisearch (MIT). See NOTICE. Akash Sync Agent.


## Government jobs: official-source ingest (t488u)
- `scripts/gov-ingest/` reads the official listing pages in `sources.ts` (UPSC, SSC, IBPS, RRB, NTA, NCS, Employment News, district court S3WaaS pages, Delhi and Punjab & Haryana High Courts, Department of Legal Affairs, NTPC, ONGC, POWERGRID, AIIMS New Delhi, IIT Delhi, NIT Tiruchirappalli, ISRO) plus SarkariMap RSS as a fallback. It respects robots.txt, sends an identifying User-Agent, makes one request per page and pauses between sources.
- It keeps only notices that read as open calls with a future date, drops results, admit cards, answer keys and revised exam dates, decodes HTML entities in titles and URLs, and checks every link (HEAD then GET, 5 s). 404, 410 and 5xx links are quarantined. Output: `data/gov-postings.json` on the `gov-data` branch.
- Schedule: Vercel cron calls `/api/gov/ingest` daily at 00:30 UTC (06:00 IST), in the Mumbai (bom1) region, with `Authorization: Bearer CRON_SECRET` (set CRON_SECRET in Vercel project env; the endpoint returns 503 until it is set). Optional secondary trigger: `docs/workflows/gov-ingest.yml` pings the same endpoint; copy it to `.github/workflows/` and add the CRON_SECRET repo secret.
- `server/govPostings.ts` merges that snapshot with FreeHire, SarkariMap and the curated list. "Official link only" hides aggregator-only links.
- /gov-jobs "Match against my resume" uses the resume saved in this browser (or a pasted/uploaded one) and maps it to government cadres (`src/lib/gov/resumeMatch.ts`). Each card says why it matched.



## Direct employer jobs (v2)

- **What:** jobs read from employers' own public job boards (Greenhouse, Lever, Ashby, Workday CXS, SmartRecruiters, Workable; Darwinbox, Keka, Zoho Recruit and plain career pages through schema.org JobPosting data where robots.txt allows), plus the government feed. Seed list: data/companies.json (legal ops, CLM, deal desk, privacy, India and global remote). Extra slugs: data/discovered_slugs.json.
- **Run:** npx tsx scripts/ingest-ats.mjs (add --no-gov to skip the government shard). Each source returns { jobs, errors, meta }; a broken feed is reported in data/ingest-report.json and never stops the run, and never causes false "removed" marks.
- **Output:** gzip shards public/data/jobs-india.json.gz, jobs-remote.json.gz, jobs-gov.json.gz. The browser downloads and filters them locally (Jobs page, "Direct employer jobs").
- **Eligibility:** each job is classified as India, remote-open-to-India, or excluded (for example "Remote but limited to US"), and the reason is shown on the card and counted in the report.
- **Signals:** firstSeenAt / lastSeenAt / removedAt across runs give Hiring Velocity (0-100) and badges: Fresh (<24h, from the board's own posting date; the first run is a baseline and is never called fresh), "Direct portal, not verified elsewhere" (we do not check LinkedIn or Naukri), Team Surge (3+ roles in one department in 7 days), Stale / Ghost risk (unchanged 35+ days).
- **Schedule (automatic, no workflow file to copy):** two daily Vercel crons in Mumbai (bom1), both guarded by CRON_SECRET and served by the existing api/gov/[action].ts function (still 12 or fewer functions): 00:30 UTC calls /api/gov/ingest (government feed) and 00:45 UTC calls /api/gov/ingest?part=ats (employer boards, with a 42 s budget; a board that is slow or fails keeps its previous rows). Each run publishes its shards to Vercel Blob (free Hobby tier; store jaos-jobs-data, env BLOB_READ_WRITE_TOKEN) under jobs/. The browser asks /api/gov/shards where they are, loads the Blob copy and the committed copy and shows the newer; if Blob is empty or unreachable the committed public/data shards are used, so nothing breaks. Vercel Hobby crons run once a day at most and may start anywhere inside the scheduled hour, so shards are at most about a day old. The committed shards are only the fallback, refreshed by running scripts/ingest-ats.mjs by hand; docs/workflows/ingest-jobs.yml is now optional. Not yet confirmed from a deployed cron run: the live Blob write (covered by mocked unit tests, tests/jaosHardening.test.ts).
- **Add a company career page:** POST /api/gov/ats detects the job board from a pasted link and calls only that board's fixed public API host (never the pasted URL itself), 6 lookups per minute per IP, nothing stored. Only https links to public websites are accepted: http, IP-address, localhost, internal-suffix, credentialed and non-443 links are refused with a generic message (the link is not echoed back, not fetched and not queued), checked in the browser and again on the server; the server's fetcher also blocks private, loopback, link-local and metadata IPs at connect time and re-validates every redirect.
- **Job links:** only https job URLs are kept at ingest and rendered (data:, javascript:, http: and credentialed URLs are dropped; the count is reported as droppedUrls).
- **Resume snapshots:** saving a resume snapshot with a job needs the optional CV-storage consent; each snapshot carries that consent's expiry date and is purged automatically (on load, hourly, on focus, and when consent changes) when consent is withdrawn or expires.

## Google AI Studio Build & Dual-Runtime Sync

This repository runs identically on **Vercel** and **Google AI Studio Build** without manual compatibility edits. See [docs/AI_STUDIO.md](docs/AI_STUDIO.md) for the env-aware adapters (Analytics, Blob, Database, Allowed Origins) and environment variables.
