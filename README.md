# NeuroCode

NeuroCode supports independent, blinded ICD-10-CM annotation of 134 fictional stroke radiology reports. The study uses English report text and a project codebook of 124 stroke codes from I60–I63.

[Open NeuroCode](https://cpchen273.github.io/neurocode/) · [Reviewer instructions (PDF)](NeuroCode-Reviewer-Instructions.pdf) · [線上版設定指南](SETUP.md)

## For reviewers

Sign in with the Google account assigned to you. Read the full report and choose **Acute stroke**, **Old stroke**, **No stroke** or **Insufficient evidence**. For acute stroke, select one to three supported codes. Leave the codes blank for the other assessments.

Drafts sync automatically. **Complete & next** confirms your decision. Editing a completed report returns it to Draft. Wait for **Saved to cloud** before signing out. Each reviewer sees only their own annotations. The original PARROT labels are hidden.

## Current release

| Component | Role |
| --- | --- |
| [Apps Script backend v1.2](apps-script/Code.gs) | Checks reviewer identities, isolates each reviewer's records and supports adding reviewers without rebuilding the spreadsheet. |
| [Review interface v1.1](apps-script/Index.html) | Displays the report queue, search, annotations, progress and personal exports. The v1.1 footer refers to this interface. |
| [Google sign-in](apps-script/Login.html) | Starts sign-in and provides a pairing code if the new tab requests one. |
| [GitHub Pages](docs/index.html) | Redirects visitors to the deployed Apps Script web app. |
| Private Google Sheets workbook | Stores reports, the codebook, current answers, revision history and progress. |

## Maintaining the study

The first two reviewer slots are reserved. Either email may be absent. To add Reviewer 3, configure `R3_EMAIL` and run the private synchronization routine from the script editor. See [Adding reviewers](SETUP.md#reviewers) for the exact steps and checks.

Keep testing and production separate. Publishing to GitHub Pages does not deploy Apps Script. The repository excludes report text, private initialization data, credentials, reviewer identities and annotations. A private seed file is required to initialize a new workbook.

All 134 reports remain in the annotation queue. Comparison, unblinding and importing LLM predictions are planned features and are not available in v1.2.

## Dataset credit

The study uses English translations from [PARROT v1.0](https://github.com/PARROT-reports/PARROT_v1.0/) by the PARROT contributors under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The study team selected and sorted reports, assigned study IDs and withheld the original ICD labels during review.
