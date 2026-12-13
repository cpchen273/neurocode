# NeuroCode

A web-based platform for blinded ICD-10-CM annotation of stroke radiology reports.

Two reviewers independently assess 134 fictional reports. Each reviewer can select up to three codes for acute stroke. Drafts sync automatically. The study owner can monitor progress and review the history of saved changes in Google Sheets.

## Architecture

- `docs/index.html` is the GitHub Pages entry point. It shows “Study access has not opened yet.” until the owner inserts the approved Apps Script deployment URL.
- `apps-script/` contains the v1.1 interface, sign-in page, server code and manifest. Apps Script checks the signed-in Google account against the two configured reviewer accounts before serving reports.
- A private spreadsheet holds reports, the codebook, annotations, the audit log and the dashboard.

## Deployment notes

Publish only `/docs` from the main branch. Update the Apps Script deployment separately after changing its source. The redirect URL will be public once added. Enforce all data access checks in Apps Script.

This repository omits the study data and credentials. Setup requires a private seed file and a standalone Apps Script project. Use separate projects and spreadsheets for testing and live review. Run the private initializer once per new workbook, then remove the seed file and any temporary initialization wrapper.

Configure `SHEET_ID`, `R1_EMAIL`, `R2_EMAIL`, `CLIENT_ID`, `CLIENT_SECRET` and `WEB_URL` in Script Properties. The application manages reviewer identity bindings and local cache keys. Keep the spreadsheet and script editor private. Keep backups and exports outside the repository.

## Dataset credit

The study uses English translations from [PARROT v1.0](https://github.com/PARROT-reports/PARROT_v1.0/) by the PARROT contributors, licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Reports were selected and sorted, study IDs assigned and original ICD labels withheld from reviewers. This repository contains no reports.
