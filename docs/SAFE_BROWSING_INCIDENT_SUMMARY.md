# Detailed Findings: Why `webmydrive.com` Showed a "Dangerous Site" Warning

**Incident Date:** December 9, 2026  
**Affected Domain:** `webmydrive.com` (triggered via `test.webmydrive.com`)  
**Flag Type:** Google Safe Browsing — Social Engineering / Phishing (*"Deceptive site ahead"*)  
**Source:** Reconstructed from incident investigation (`968ff1e9-4d2a-467e-ab12-5b16dadf1df9`)

---

## 1. Executive Summary (For Management)

On **December 9, 2026**, visitors opening `webmydrive.com` in Chrome and Brave saw a full-screen red **"Dangerous"** warning.

**Key takeaway:** Our main production website (`webmydrive.com`) was **never hacked or infected**. The warning was triggered because unauthorized phishing files were uploaded to our **test subdomain (`test.webmydrive.com`)**, which shares the root domain `webmydrive.com`. When Google flagged the test subdomain, browsers extended the warning to the main domain as well.

---

## 2. How the Warning Was Triggered

1. **Unauthorized upload on the test server (Dec 9, 08:11–08:13):**  
   Two hidden phishing folders (`drs/` and `yuy/`) were uploaded into `public_html/` on the `test.webmydrive.com` (`wmdtest`) cPanel account.
2. **Google Safe Browsing detection (Dec 9):**  
   Google's automated crawler detected these fake pages and classified them under **Social Engineering / Phishing** (*"Try to trick visitors into sharing personal info or downloading software"*).
3. **Impact on `webmydrive.com`:**  
   Even though `webmydrive.com` (`wmdadmin` cPanel account) had clean `index.html` and `.htaccess` files (with its last legitimate update being the Dec 8 frontend deploy), Google's domain-level Safe Browsing flag blocked `webmydrive.com` because `test.webmydrive.com` is its subdomain.
4. **Why it didn't disappear immediately:**  
   Browsers like Chrome and Brave check Google's Safe Browsing list rather than the live server directly. Once the files were deleted, the warning remained until Google's **Search Console → Security issues** review confirmed the URLs were gone.

---

## 3. Exact Files & Folders Involved

All malicious/suspicious files were found on the **`wmdtest` (`test.webmydrive.com`)** cPanel account — none were in the `webmydrive.com` production code or Git repository.

| Location (on `wmdtest` cPanel) | What Was Found | Role in Incident |
|---|---|---|
| `public_html/drs/` | Unauthorized phishing-kit folder containing a French ANTAI/bank scam kit and `ant.zip` (uploaded Dec 9, 08:11–08:13) | **Primary trigger** — directly listed in Google Search Console's Security Issues |
| `public_html/yuy/` | Second unauthorized phishing-kit folder (uploaded Dec 9, 08:11–08:13) | **Primary trigger** — directly listed in Google Search Console's Security Issues |
| `/shaileshmachines.com/yoy/` | Unauthorized folder containing `ID.zip` and `id/` | **Additional phishing archive** found on the same `wmdtest` hosting account |
| `/demo1/index.php` | Test file containing malware-signature keywords (`FilesMan` and `coinhive.min.js`) | **Suspicious canary file** — triggers automated malware scanners |

---

## 4. Likely Entry Point

* The `wmdtest` cPanel account also hosts a WordPress site (`shaileshmachines.com/`).
* Compromised or outdated WordPress plugins/themes are a very common way attackers gain file-write access to a shared cPanel account and drop phishing folders like `yoy/`, `drs/`, and `yuy/` across directories on the same account.

---

## 5. Production (`webmydrive.com`) Verification

During the investigation, the live `webmydrive.com` (`wmdadmin`) server was inspected and confirmed clean:
* `index.html` and `.htaccess` had no injected scripts or malicious redirects.
* `.htaccess` was already blocking direct access to `.zip`, `.sql`, `.bak`, `.env`, `.log`, `.protected`, and directory listings (`Options -Indexes`).
* The most recent legitimate file modifications were the normal December 8 frontend deployment.
