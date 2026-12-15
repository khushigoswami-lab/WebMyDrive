# RCA: Google "Dangerous Site" Warning on webmydrive.com

| | |
|---|---|
| **Status of site today** | Clean. Google Safe Browsing reports no flags for `webmydrive.com` or `test.webmydrive.com` (checked Dec 14, 2026). |
| **Document type** | Research findings only. No code or server changes were made. |
| **Confidence** | **Low to medium.** The repository has no record of the incident. The causes below come from circumstantial evidence and have not been confirmed. |
| **Prepared** | Dec 14, 2026 |

---

## 1. Summary (plain English)

At some point, Chrome showed a red full-page warning ("Dangerous site / Deceptive site ahead") when visiting `webmydrive.com`. The warning was later cleared.

**The suspicion:** files on `test.webmydrive.com` were infected with malware, and Google flagged the domain because of it.

**What the evidence says:**

- **No malware found.** There is no code in the repository, in git history or in past work sessions that looks like malware. I searched for webshell patterns, obfuscated code and injected scripts.
- **Risky conditions found.** Test and production were set up in ways that make a malware flag likely, or could have hidden a real compromise. These are listed in section 3.
- **Best guess at the cause.** The test subdomain was publicly reachable and held leftover diagnostic scripts, and it was managed with the same FTP-based process as production. Either of these could get a site flagged. A second possibility is Google flagging the site for impersonating Google branding. Neither can be proven from the repo.

To turn this into a confirmed RCA you need the Google Search Console "Security issues" report and the original request. See section 6.

---

## 2. Timeline reconstructed from the repository

| Date | Event | Why it matters |
|---|---|---|
| Sep 12, 2026 | Test server set up (`/home1/wmdadmin/google_api` path auto-detect "on test server"; users from other domains hidden in test). | Test environment has real-looking login pages and shares the main domain. |
| Oct 30, 2026 | Commit `3294473` replaces "Google Workspace / Google Drive / Google Photos" with "WebMyDrive Workspace / Drive / Photos" across the public site. | Probably a response to brand-impersonation concerns. This is not confirmed. |
| Nov 2026 | Many diagnostic PHP scripts were uploaded to production and test web roots during debugging. See the table in section 3.2. | Public diagnostic scripts are a common trigger for malware flags. |
| Dec 9, 2026 | Commit `938451b` hardens `.htaccess`: blocks `diag_*`, `tail_*`, `_audit*`, `_zipme*` scripts, dotfiles, logs, CSVs and `.git`, adds security headers and HSTS, and stubs out `demo1/diag_plansave.php` and `demo1/tail_*.php` to return 404. | This is the first change that looks like a security clean-up. |
| Dec 12, 2026 | Commit `8d96538` moves legacy and backup material into `archive/`. | Repository clean-up. |

The warning itself does not appear in the git history, so I could not date it.

---

## 3. Findings

### 3.1 No malware signatures found in the code
I searched the whole repository and its history for the usual signs of web malware:

- `eval(base64_decode(...))` used as an attacker loader
- `gzinflate`
- `str_rot13`
- known webshell names and similar

The only match was in an AI-assisted work session on Nov 2026, where a small diagnostic loader used `eval(base64_decode(...))` on purpose. It was written to get past the host's ModSecurity filter. This is not malware, but see 3.2: it looks exactly like malware to a scanner.

**Limit of this finding:** the repository is not the live server. Infected files on the server would not appear here unless they were committed.

### 3.2 Diagnostic scripts were uploaded to public web roots (test and production)
During Nov 2026 debugging, one-off PHP scripts were uploaded by FTP to the public web roots. Examples:

| Host | Script | Purpose |
|---|---|---|
| `test.webmydrive.com` | `backend/public/diag_renewals.php`, `diag_renewals_api.php`, `diag_search.php` | Query data and test APIs |
| `webmydrive.com` | `diag_pay.php`, `diag_bf.php`, `diag_now.php`, `diag_ou.php`, `diag_ou2.php`, `wmd_check.php`, `diag_inv_match.php` | Run DB queries and mint an admin token to test the API |
| both | `unzip2.php` | Extracts `deploy2.zip` into the web root, then deletes itself |

Why this matters:

- Scripts like these can be abused, and security scanners treat them as suspicious.
- Some were protected only by a shared secret in the URL (`?token=...`), which is a weak control.
- At least one script was written to obscure its own code (`eval(base64_decode(...))`) so it would not trigger ModSecurity. Automated scanners, including Google's, look for that exact pattern.
- `unzip2.php`-style "upload a zip then extract it" helpers match the pattern attackers use to drop malware.

I do not know whether Google saw these files. Most of them were removed afterwards, but I cannot confirm that every one was.

### 3.3 Test and production were run the same way, with shared credentials
- Test (`test.webmydrive.com`, FTP user `wmdtest`) and production (`webmydrive.com`, FTP user `wmdadmin`) were deployed by the same scripts, with plain FTP logins stored in the scripts.
- That means a problem on one could easily end up on the other. If test was compromised or flagged, production shared the same deploy process and the same domain reputation.
- Google Safe Browsing can flag a whole domain based on one subdomain.

### 3.4 Credentials stored in files and pasted in chats
This is a separate risk, but it is relevant because stolen FTP credentials are how most cPanel site compromises start.

- Credentials for both servers are written in plain text in 16 tracked files under `scripts/`.
- The same credentials appear in `archive/legacy/` scripts.
- A production cPanel password was pasted into a chat during Nov 2026. The assistant at the time noted that it should be rotated. I found no record that it was.

**I have not included any credentials in this document.**

### 3.5 Possible brand impersonation
- The site sold Google Workspace under the WebMyDrive name and used Google product names and imagery.
- It has login portals, an admin back office and a checkout.
- Google's classifier can treat that combination as "deceptive site / phishing". This produces the same red warning as malware.
- The Oct 30 commit that removed visible "Google" wording supports this explanation, but there is no direct proof.

### 3.6 Old, unmaintained apps still deployed
Legacy files from earlier versions were part of the deployed codebase until Dec 12: `backoffice.php`, `account_activate.php`, and the `kaivalyaguru/` app with `install.php`, `kg_reset.php` and `kg_migrate.php`. These are now in `archive/legacy/`. If they were on the server, they could be exploited. `backoffice.php` returns HTTP 200 on production today, so it may still be live.

### 3.7 Lead: files from `shaileshmachines.com` on the same server (not confirmed)
The suggestion is that files belonging to `shaileshmachines.com` ended up on, or next to, `test.webmydrive.com`, and that these were what Google flagged. This is what the evidence shows:

- **Same server.** `webmydrive.com`, `test.webmydrive.com` and `shaileshmachines.com` all resolve to the same IP address (`43.225.55.146`) as of Dec 14, 2026. They are hosted together on the same machine.
- **Different kind of site.** `shaileshmachines.com` is a WordPress site ("Shailesh Machine Tools", with the Contact Form 7 plugin and a custom theme). WordPress sites on shared hosting are a very common source of injected malware, mostly through outdated plugins or themes.
- **Why that matters here.** On shared hosting, one infected site can affect its neighbours. Examples are a malware scan that reports every account on the server, a shared IP reputation problem, or an attacker who gets into one account and uses it to reach others. Google may also treat sites on a shared IP as related.
- **No files in the repo.** I found no `shaileshmachines` files, code or folder anywhere in the repo, in any branch or in git history. This is expected, because that site was never part of this codebase.
- **The only mention is unrelated to hosting.** The name appears once, in `archive/legacy/demo1/ou_diag.txt`, as a Google Workspace folder (`/zEmails/shaileshmachines-Approach`). That is a customer's mailbox folder in the product, which suggests Shailesh Machines is a WebMyDrive customer. It says nothing about web files.
- **Today it looks clean.** Google Safe Browsing shows no flags for `shaileshmachines.com`, `www.shaileshmachines.com`, `webmydrive.com` or `test.webmydrive.com`.
- **I did not check the contents of the test site for those files.** I attempted a read-only probe of `test.webmydrive.com` for WordPress or `shailesh*` paths, but it was blocked, and I did not retry it. I did fetch the test site's front page (Dec 14, 2026). It is a clean single-page app: a 1.9 KB HTML file that loads only its own bundle (`/assets/index-Cm2W9MmT.js`), its own CSS, Google Fonts and Zoho preconnects. It contains no injected scripts, iframes or redirects, and no WordPress or `shailesh*` references. That covers only the front page. The rest of the test site was not crawled. The page's description still says "Google Workspace", so the test build was not given the Oct 30 wording change.

**What this lead cannot tell us from the repo:**

- Whether Shailesh's files were ever physically on the test account, for example copied into `test.webmydrive.com`'s web root, or on a separate account.
- Whether the infection was in WordPress, in the test account, or in both.
- When it was cleaned up, and by whom.

**Where the history would be:**

1. **cPanel / WHM logs** for the accounts on this server, in particular the `wmdtest` and `wmdadmin` accounts and whichever account hosts `shaileshmachines.com`.
   - File Manager "last modified" times and the FTP, access and error logs from before the warning.
   - Backups from before and after the clean-up, to diff what was removed.
2. **Hosting-provider tickets.** If the host cleaned the malware, they will have a ticket or an Imunify360 / malware-scanner report listing the infected files and paths.
3. **Google Search Console** for `test.webmydrive.com` and `webmydrive.com`, under "Security issues" and the review history.
4. **Whoever resolved it.** The person who cleaned the files and filed the Google review request holds the exact list of files and the dates.

---

## 4. Likely root causes (ranked)

| # | Hypothesis | Evidence | Confidence |
|---|---|---|---|
| 1 | Diagnostic and extractor scripts left in public web roots (test and production) triggered a malware or deceptive-content flag, or were abused. | Section 3.2, plus the Dec 9 hardening commit that blocks them. | Medium |
| 2 | Test subdomain was flagged, and the flag covered the whole domain. | The suspicion in your question, plus 3.3. | Low to medium (your recollection, not confirmed) |
| 2a | Infected files from `shaileshmachines.com` (WordPress, same server and IP) were present on or next to `test.webmydrive.com`, and Google flagged them. | Section 3.7: same IP, WordPress, shared hosting. No files in the repo. | Low to medium (your recollection, not confirmed; the server logs would settle it) |
| 3 | Brand impersonation of Google in public copy. | Oct 30 copy change. | Low to medium |
| 4 | Actual compromise on shared hosting, through leaked FTP credentials or legacy PHP apps. | Section 3.4 and 3.6. | Low, and not provable from the repo |

These are not mutually exclusive.

---

## 5. Corrections to my earlier message

- I said `https://webmydrive.com/unzip2.php` returning 200 might be a leftover extractor. That was likely a false alarm. The script deletes itself after running, so a 200 text/html response is almost certainly the single-page app's fallback page. The same applies to `/.git/config` returning 200 text/html on the test site. A real `.git/config` would be plain text. I recommend confirming this on the server.
- `test.webmydrive.com/backend/public/diag_renewals.php` still returns HTTP 500 JSON, which means the file **still exists on the test server** and is not blocked. It should be removed.

---

## 6. What is needed to confirm the root cause

1. **Google Search Console, "Security issues" report** for `webmydrive.com` and `test.webmydrive.com`. It states the exact category (malware, phishing, hacked content) and lists the URLs Google flagged.
2. **The review request and Google's reply**, with dates. The original request may be in the GitLab issues or your email.
3. **cPanel logs** (access logs, error logs, file manager "last modified" dates) from before the warning, to look for uploads you did not make.
4. **A server-side malware scan** (for example Imunify360 or ClamAV in cPanel) of `public_html` on both accounts.
5. **A list of files on both servers** compared against the repository, to find anything that should not be there.

---

## 7. Recommended follow-ups (for your decision)

None of these have been done.

- Rotate the FTP and cPanel passwords for `wmdadmin` and `wmdtest`, and remove plain-text credentials from `scripts/` and `archive/legacy/`.
- Delete all `diag_*`, `wmd_check.php`, `unzip*.php` and similar files from both servers, including `diag_renewals.php` on test.
- Put the test environment behind HTTP auth or an IP allow-list, and add `noindex`.
- Use SFTP/SSH or Git-based deploys rather than FTP, and avoid temporary public scripts.
- Remove or disable `backoffice.php` and other legacy apps if they are no longer used.
- Keep Google branding out of public copy unless it is clearly attributed (for example "authorized reseller").
- Add `test.webmydrive.com` and `webmydrive.com` to Search Console and turn on security-issue email alerts.
