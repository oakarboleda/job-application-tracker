# Job Application Tracker

A standalone Chrome extension. Your applicant profile and saved jobs live in Chrome local extension storage.

## Install

1. Unzip the download.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the `job-application-tracker` folder.
4. Open **Job Application Tracker** from the Extensions menu and click **Profile** to save your details.

## Use

- On a job posting, click **Capture job**. The extension reads structured job data when available and falls back to a page heading or social title for the role. Review the result, add any missing details, and click **Save job**.
- On an application page, click **Fill application**. The extension fills matching empty contact fields in the main page. Review the answers and submit through the employer's form. For multi-step forms, click **Fill application** again on the next step.
- Choose a listing under **Saved jobs** to edit it. Enter the resume version as a label and upload your resume through the employer's form.
- **Export CSV** downloads the eight tracker fields for use in a spreadsheet. This release has no server or account sync.

Some postings omit company, industry, or location metadata. Some applications use embedded forms or custom fields that require manual entry. If an application is embedded, try opening the application form in its own tab.
