# CareerSift Companion (Chrome extension)

Chrome companion for [CareerSift](https://github.com/oakarboleda/job_tools). CareerSift owns saved jobs, applications, applicant profile, Google Drive résumé settings, and résumé generation. This extension only handles tab-bound actions.

## Install

1. Run CareerSift locally (`web/` → `php artisan serve`).
2. In this folder: `npm run build`, then load unpacked in `chrome://extensions`.
3. Open the extension popup, confirm API/app URLs (`http://127.0.0.1:8000`), and click **Sign in**.
4. Optionally click **Import local data** once to move existing Chrome storage into CareerSift.

## Popup actions

- **Sign in / Sign out** — CareerSift Sanctum token via the connect page (or paste a token).
- **Capture this job** — scrape the active tab and upsert through CareerSift identity rules.
- **Fill this application** — fetch the minimum autofill profile from CareerSift and fill empty contact fields. Never submits the employer form.
- **Prepare résumé** — opens the matching CareerSift résumé prep page.
- **Open CareerSift** — opens the tracker.
- **Import local data** — preview + commit existing `jobs` / `applicant` / `resumeLibrary` from Chrome storage. Retries are safe via local IDs. Local data is kept.

## Development

```bash
npm run build
npm run typecheck
npm run lint
npm test
```

Google Drive OAuth for résumé generation now lives in CareerSift (server-side refresh tokens). The extension no longer needs a Google OAuth client ID for management flows.
