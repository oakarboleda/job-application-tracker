# Career Sift Companion (Chrome extension)

Chrome companion for [Career Sift](https://github.com/oakarboleda/career-sift). Career Sift owns saved jobs, applications, applicant profile, Google Drive résumé settings, and résumé generation. This extension only handles tab-bound actions.

## Auth model

- **Sign in** opens Career Sift (`/extension/connect`). You log into your **Laravel user**, then authorize the extension.
- The extension keeps the **Sanctum personal access token** in private Chrome session storage. Restarting Chrome or upgrading from a version that saved tokens locally requires a fresh sign-in. Switching server addresses clears the session.
- **Google Drive / Docs / Sheets OAuth** is connected in Career Sift résumé settings and stays on the server for that same Laravel user. The companion never receives Google tokens and does not use Google for Sign in.

## Install

1. Run Career Sift locally (`web/` → `php artisan serve`).
2. In this folder: `npm run build`, then load unpacked in `chrome://extensions`.
3. Open the extension popup and click **Sign in**. For a hosted deployment, set same-origin HTTPS API/App URLs and approve access to that host. Job capture and autofill use temporary access to the active tab.
4. Complete Career Sift login if prompted, then **Authorize** as your Laravel user.
5. Optionally click **Import local data** once to move existing Chrome storage into Career Sift.

## Popup actions

- **Sign in / Sign out** — bind or revoke the Laravel Sanctum token for your Career Sift account.
- **Capture this job** — scrape the active tab and upsert through Career Sift identity rules.
- **Fill this application** — fetch the minimum autofill profile from Career Sift and fill empty contact fields. Never submits the employer form.
- **Prepare résumé** — opens the matching Career Sift résumé prep page (uses Career Sift’s Google connection).
- **Open Career Sift** — opens the tracker.
- **Import local data** — confirm which account owns previously unassigned Chrome data, then preview and commit it. The extension retains the import data for that account and server. Switching accounts invalidates any unfinished preview.

## Development

```bash
npm run build
npm run typecheck
npm run lint
npm test
```

Connect Google inside Career Sift after signing in as your Laravel user.
