# NeuroCode｜線上版設定指南

**公開參考版 · 後端 v1.2 · 標註介面 v1.1**

[網站入口](https://cpchen273.github.io/neurocode/) · [英文操作說明 PDF](NeuroCode-Reviewer-Instructions.pdf) · [專案首頁](README.md)

現有平台已完成部署。日常新增帳號時，請跳到「新增與管理 reviewer」，不需要重建資料庫。

## 環境與資料流

GitHub Pages 只負責轉址。Apps Script 驗證登入身分，依角色讀寫私人 Google Sheets。管理者透過試算表追蹤進度。請分開建立 TEST 與 PRODUCTION 的試算表、Apps Script、OAuth 用戶端與部署網址。

| 設定 | TEST | PRODUCTION |
| --- | --- | --- |
| 用途 | 模擬標註、測試還原與改版 | 收集正式答案，驗收時只讀 |
| Execute as | Me | Me |
| Who has access | Anyone | Anyone with Google account |
| 入口 | 測試用 /exec | GitHub Pages 轉址至正式 /exec |

## 重建新環境

1. 建立空白 Google Sheets，分享維持 Restricted。記下網址中 `/spreadsheets/d/` 與 `/edit` 之間的 ID。
2. 新建獨立 [Apps Script](https://script.google.com/home) 專案，開啟 Project Settings 中顯示 manifest 的選項。複製 [apps-script](apps-script/) 下的 Code.gs、Index.html、Login.html、appsscript.json。確認 V8 及 Google Sheets API v4 進階服務已啟用。
3. 在 Script Properties 設定 `SHEET_ID`。另需由管理者提供私人 Seed.gs，其中的 `seed_()` 應回傳 134 份報告及 124 碼的碼表。公開儲存庫不含此檔。
4. 只在全新試算表初始化一次。暫時加入以下函式，儲存並在編輯器選擇 initializeDatabase → Run。由擁有者核對授權。

```javascript
function initializeDatabase() {
  setup_();
}
```

5. 核對五張工作表。移除 Seed.gs 和暫時的 initializeDatabase 函式，保留 setup_。部署前儲存。若已有同名工作表，停止並核對 SHEET_ID。

## Google OAuth 與部署

1. 在 [Google Auth Platform](https://console.cloud.google.com/auth/branding) 設定 Branding、支援信箱和聯絡信箱。個人 Google 帳號使用 External。研究環境名與 OAuth 發布狀態分開管理。
2. 在 Clients 建立 Web application 類型的 OAuth 用戶端。安全保存 Client Secret。於同一環境的 Script Properties 個別設定 `CLIENT_ID`、`CLIENT_SECRET`、`R1_EMAIL`、`R2_EMAIL`。未確認的信箱可先不設。
3. 首次部署選 Deploy → New deployment → Web app。依上表設定存取選項，複製以 /exec 結尾的 Web app URL。不要使用 /dev 或帶有回呼參數的連結。
4. 將同一網址填入 Script Properties 的 `WEB_URL` 和 Google Cloud 用戶端的 Authorized redirect URIs。不要把 GitHub Pages 網址當作 OAuth 回呼。
5. 測試成功後，將正式 /exec 設為 [docs/index.html](docs/index.html) 的轉址目標。GitHub Settings → Pages → Deploy from a branch → main → /docs。此網址會公開，應始終在後端驗證登入者。
6. 更新既有部署時，先在 TEST 驗證，再使用 Deploy → Manage deployments → Edit → New version → Deploy 保留網址。GitHub 與 Apps Script 需分別更新。

<a id="reviewers"></a>
## 新增與管理 reviewer

- **第一或第二位**已有預留位置。填入對應的主要 Google 信箱即可。帳號不得重複。系統會自動管理各角色的 SUB 與 LOCAL_KEY 設定，不要從 TEST 複製這些值。
- **新增第三位**前先備份整份試算表，確認後端為 v1.2。於 Script Properties 新增 `R3_EMAIL`。後續按 R4、R5 順序加入。
- **OAuth Audience**：v1.2 登入僅使用 `openid email`。依 [Google 的基本登入範圍例外](https://support.google.com/cloud/answer/15549945?hl=en)，即使維持 Testing，通常也不需另加 Test users。資料存取仍須通過後端白名單和身分綁定。若日後新增其他 OAuth scopes，需重新確認。

在 Code.gs 暫時加入以下函式，儲存後在編輯器選 syncReviewers → Run。

```javascript
function syncReviewers() {
  syncReviewers_();
}
```

檢查執行紀錄。第三位加入後，Annotations 應有 402 筆資料，不含表頭。Dashboard 新增一列，起始為 134 筆 Pending。確認原有答案未變，再移除暫時的 syncReviewers 函式並儲存。保留 syncReviewers_。不用重新部署，不要將臨時函式發布到 Web app。

同一人換帳號時，先確認同步完成、備份並登出。管理者核實身分後，更新該角色的信箱並解除對應的舊 SUB 綁定，再由本人登入。若換成另一個人，停用舊信箱並新增不同角色，避免沿用前任的答案。

## 試算表與資料保護

| 工作表 | 用途 |
| --- | --- |
| Reports | 134 份報告，original_no 對應 PARROT 的 no |
| Codebook | 124 個 ICD-10-CM 2026 研究用代碼 |
| Annotations | 每人 134 列，初始兩位共 268 筆。以 reviewer 和 stroke_id 區分最新答案 |
| Audit_Log | 依成功寫入的版本保留歷史紀錄 |
| Dashboard | 每人四個狀態的總數為 134。進度為 Completed / Total |

原表依列位置讀寫。不要直接重排、插入或刪除資料列。分析、排序與篩選請使用複本。管理者定期備份整份試算表，另存空白基準表及版本紀錄。

Backup JSON 和 Export CSV 都含可讀的個人答案。Restore JSON 會覆蓋備份中所有相符的答案。先備份現況、核對環境與 reviewer，避免將 TEST 資料帶入正式表。不要將任何私人資料、憑證、研究備份或初始化檔提交至公開儲存庫。

## 驗收與排錯

- **TEST**：用不同帳號確認答案互不可見。測試草稿自動儲存、完成、修改、Flag、CSV、Dashboard 和 Audit_Log。
- **PRODUCTION**：以未授權帳號確認無法讀取資料。由正式 reviewer 本人只讀驗收，核對角色、搜尋和報告切換，避免留下測試答案。
- **無法登入**：只用一個 Google 帳號開啟新的私人瀏覽視窗。檢查對應環境的信箱、SUB 與完整 /exec。若要求配對碼，從自己剛開啟的第一個分頁取得。
- **同步失敗**：先保持分頁開啟並備份 JSON。恢復網路後重試。若版本衝突，先核對雲端版本再處理。Clear pending 會捨棄尚未同步的本機修改。

## 研究範圍

保留所有 134 份報告。與 PARROT 比較時，可在分析階段另分 117 份能完整表示來源代碼集合的報告，以及 17 份受專案碼表或三碼上限限制的報告。標註期間保持獨立盲性。比較頁、解盲、分歧篩選與 LLM 預測匯入均屬未來規劃。

[Apps Script 部署與版本](https://developers.google.com/apps-script/concepts/deployments) · [GitHub Pages 發布設定](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
