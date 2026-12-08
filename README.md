# CareerSift Companion (Chrome extension)

Chrome companion for [CareerSift](https://github.com/oakarboleda/job_tools). CareerSift owns saved jobs, applications, applicant profile, Google Drive résumé settings, and résumé generation. This extension only handles tab-bound actions.

## Auth model

- **Sign in** opens CareerSift (`/extension/connect`). You log into your **Laravel user**, then authorize the extension.
- The extension stores a **Sanctum personal access token** for that Laravel user only.
- **Google Drive / Docs / Sheets OAuth** is connected in CareerSift résumé settings and stays on the server for that same Laravel user. The companion never receives Google tokens and does not use Google for Sign in.

## Install

1. Run CareerSift locally (`web/` → `php artisan serve`).
2. In this folder: `npm run build`, then load unpacked in `chrome://extensions`.
3. Open the extension popup and click **Sign in** (optionally set API/App URLs under Connection settings).
4. Complete CareerSift login if prompted, then **Authorize** as your Laravel user.
5. Optionally click **Import local data** once to move existing Chrome storage into CareerSift.

## Popup actions

- **Sign in / Sign out** — bind or revoke the Laravel Sanctum token for your CareerSift account.
- **Capture this job** — scrape the active tab and upsert through CareerSift identity rules.
- **Fill this application** — fetch the minimum autofill profile from CareerSift and fill empty contact fields. Never submits the employer form.
- **Prepare résumé** — opens the matching CareerSift résumé prep page (uses CareerSift’s Google connection).
- **Open CareerSift** — opens the tracker.
- **Import local data** — preview + commit existing `jobs` / `applicant` / `resumeLibrary` from Chrome storage. Retries are safe via local IDs. Local data is kept.

## Development

```bash
npm run build
npm run typecheck
npm run lint
npm test
```

A local `.env` with `GOOGLE_OAUTH_CLIENT_ID` is no longer required for companion builds. Connect Google inside CareerSift after signing in as your Laravel user.
