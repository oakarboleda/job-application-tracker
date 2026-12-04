# Job Application Tracker

A standalone Chrome extension. Your applicant profile and saved jobs live in Chrome local extension storage.

## Install

1. Unzip the download.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the `job-application-tracker` folder.
4. Open **Job Application Tracker** from the Extensions menu and click **Profile** to save your details.

## Use

- On a job posting, click **Capture job**. The extension prefers **JSON-LD `JobPosting`** metadata (including the description), then falls back to **Mozilla Readability** for main page content. It splits required vs preferred qualifications when those headings appear. Review the result, add any missing details, and click **Save job**.
- On an application page, click **Fill application**. The extension fills matching empty contact fields in the main page. Review the answers and submit through the employer's form. For multi-step forms, click **Fill application** again on the next step.
- Choose a listing under **Saved jobs** to edit it. Enter the resume version as a label and upload your resume through the employer's form.
- **Export CSV** downloads the eight tracker fields for use in a spreadsheet. This release has no server or account sync.

Some postings omit company, industry, or location metadata. Some applications use embedded forms or custom fields that require manual entry. If an application is embedded, try opening the application form in its own tab.

## Save cover letters to Google Drive

After generating a letter, click **Save to Google Drive**. The save page opens at **My Drive** and lists its folders. Open folders to pick a destination, use **Up** to go back, or enter a name and click **Create folder here** to make a new folder in the current location. Click **Save cover letter here** to save a UTF-8 text file named `Cover Letter - Company - Role.txt` in the folder shown under **Save to**, then open the link to the uploaded file. Chrome asks for Google authorization when the page first loads.

### Google Drive setup

1. In Google Cloud, enable the Google Drive API and configure the OAuth consent screen. Add your Google account as a test user if the app is in testing.
2. Find your extension ID on `chrome://extensions`. Create a **Web application** OAuth client in Google Cloud and add this authorized redirect URI, replacing `EXTENSION_ID` with your extension ID: `https://EXTENSION_ID.chromiumapp.org/`. The tracker uses this URI to receive the sign-in result.
3. Create a file named `.env` in the project root containing your client ID:

   ```
   GOOGLE_OAUTH_CLIENT_ID=YOUR_CLIENT_ID.apps.googleusercontent.com
   ```

   `.env` is gitignored. `npm run build` reads it and writes the gitignored `src/config.ts`. Use the Drive scope on the consent screen as well. The tracker uses it to locate and save into existing folders in My Drive.
4. Run `npm run build` and reload the extension at `chrome://extensions`.

## Development

```bash
npm run build
npm run typecheck
npm run lint
npm test
```
