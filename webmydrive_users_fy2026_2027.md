# WebMyDrive – Comprehensive User Audit Report (FY 2026–2027)

**Period:** April 1, 2026 to March 31, 2027 (*Current as of September 19, 2026*)  
**Source Environments:** Production Google Workspace (`webmydrive.com`), Production MySQL Database (`wmdadmin_webmydrive`), and Zoho Checkout Sessions.  
**Export Available:** [webmydrive_users_fy2026_2027.csv](file:///home/khushi/Desktop/WebMyDrive/webmydrive_users_fy2026_2027.csv)

---

## Executive Summary

| Category | Count | Primary Systems | Description |
|---|:---:|---|---|
| **Real Paying Customers** | **13** | Google Workspace + Zoho Gateway | Genuine customer accounts with full billing details, GST numbers, addresses, and order references |
| **Internal & Developer Accounts** | **8** | Google Workspace + Test Checkouts | Test accounts created during payment gateway and provisioning testing passes |
| **Portal Database Users & Admins** | **10** | Portal Database (`wmdadmin_webmydrive`) | Core platform accounts (Superadmins, recent portal checkouts, and registered distributor) |
| **TechnoDoc Directory Sync** | **57** | Portal Database (`User` table) | Internal organization accounts synchronized to portal database on September 12, 2026 |
| **Total Google Workspace FY26 Additions** | **21** | Google Workspace Directory API | All directory accounts created under `@webmydrive.com` since April 1, 2026 |

---

## 1. Real Paying Customers (Complete Breakdown)

All 13 customer accounts with all available billing, payment, contact, and directory profile information:

| # | WebMyDrive Account | Customer Name | Company / Brand | GST Number | Contact Phone | Recovery / Personal Email | Billing Address & Pincode | Plan & Storage | Amount Paid | Discount | Auto-Renew | Zoho Order Ref & Gateway Session | Last Login (UTC) | Google Account ID |
|:---:|---|---|---|:---:|---|---|---|---|:---:|:---:|:---:|---|---|---|
| **1** | `camkbhalodiya@webmydrive.com` | Mahendra Bhalodiya | — | — | +91 97233 10999 | `camkbhalodiya@gmail.com` | — | Professional (5 TB) | Direct Setup | 0% | — | Direct Setup | 2026-05-27 11:13:54 | `112661740462316230018` |
| **2** | `jigar@webmydrive.com` | Jigar Gondaliya | — | — | +91 88669 84642 | `rockjeegar@gmail.com` | — | Professional (5 TB) | Direct Setup | 0% | — | Direct Setup | 2026-09-05 15:49:55 | `105388215766236640030` |
| **3** | `mappleberries@webmydrive.com` | Piyush Ghiya | **KP TEXTILE MILLS** | **`24ARFPG0215R1ZV`** | 84015 39538 | `kptextilesmills@gmail.com` | 583- New Cloth Market, O/s Raipur Gate, Ahmedabad, Gujarat - 380002 | Professional (5 TB) | ₹5,947.20 | 0% | No | Ref: `WMD-335AF60305`<br>Session: `5930000000531002` | 2026-09-12 05:54:00 | `108043065577100825687` |
| **4** | `mathew@webmydrive.com` | Mathew Mancheril | — | — | +91 81378 42237<br>(Alt: +1 516 603 7043) | `chmathmc@gmail.com`<br>`mathewmancheril@gmail.com` | 420 Sector B, Delhi - 110076 | Enterprise (100 TB) | ₹10,620.00 | 40% | Yes | Ref: `WMD-09EE7B0104`<br>Session: `5930000000540001` | 2026-09-17 02:15:07 | `100357407267735545628` |
| **5** | `ravaldhaval4188@webmydrive.com` | Yogesh Raval | — | — | +91 99748 73298 | `dhavalraval3594@gmail.com`<br>`ravalyogesh4188@gmail.com` | Near Ramji Mandir, Darbargadh, Sanand, Gujarat - 382110 | Premium (50 TB) | ₹6,372.00 | 40% | Yes | Ref: `WMD-21F0AA0739`<br>Session: `5930000000555001` | 2026-09-12 10:04:52 | `108953163289568580792` |
| **6** | `bharat@webmydrive.com` | Bharat Thadoda | **Bharat A Thadoda & Associates** | **`24AGYPT0289J1ZK`** | +91 90330 51357 | `bharat_patel@hotmail.com` | Morbi, Gujarat | Premium (50 TB) | ₹6,372.00 | 40% | No | Ref: `WMD-311F9FE832`<br>Session: `5930000000564001` | 2026-06-27 10:35:06 | `112925506112173307365` |
| **7** | `vijaybhimani@webmydrive.com` | Vijay Bhimani | — | — | +91 98252 15000 | `vijaybhimani2005@gmail.com` | Umiya Nagar Society, Morbi, Gujarat - 363641 | Premium (50 TB) | ₹6,372.00 | 40% | No | Ref: `WMD-C447AD80D0`<br>Session: `5930000000564024` | 2026-09-18 22:44:00 | `114201289043107138906` |
| **8** | `rrutulshaah@webmydrive.com` | Rutul Shah | — | — | +91 99255 78939 | `forrutulshah@gmail.com` | E-1303 Royal Homes, Opp. Satyamev Vista, Gota, Ahmedabad, Gujarat - 382481 | Professional (5 TB) | ₹4,757.76 | 20% | No | Ref: `WMD-0742C72C02`<br>Session: `5930000000606001` | 2026-09-09 06:38:53 | `111658102964516915912` |
| **9** | `sp-kpl@webmydrive.com` | Srinivas Photography | — | — | +91 97406 99379 | `srinivas0379@gmail.com`<br>`srinivasphotography.kpl@gmail.com` | Koppal, Karnataka - 583231 | Premium (50 TB) | ₹6,372.00 | 40% | Yes | Ref: `WMD-96F07A9D4D`<br>Session: `5930000000614001` | 2026-09-11 05:29:00 | `111989333139802030843` |
| **10** | `spddata@webmydrive.com` | Hasan Raza Bukhari | SPD Events | — | 74330 49330 | `connect@spdevents.co.in`<br>`yourh0493@gmail.com` | Sindhu Bhavan Road, Ahmedabad, Gujarat - 380054 | Premium (50 TB) | ₹6,372.00 | 40% | No | Ref: `WMD-9B5AD0711D`<br>Session: `5930000000636001` | 2026-08-22 08:02:42 | `101274802096668192620` |
| **11** | `adityagadhvi@webmydrive.com` | Aditya Gadhvi | — | — | 98243 71177 | `anewpatel8448@gmail.com`<br>`adityagadhvi525@gmail.com` | Gadhvi Bungalow, Khokhara, Ahmedabad, Gujarat - 380026 | Professional (5 TB) | ₹4,757.76 | 20% | No | Ref: `WMD-ED4F97A026`<br>Session: `5930000000637002` | 2026-08-19 21:09:29 | `115800645562689821800` |
| **12** | `bisonmediaa.com@webmydrive.com` | Aamir Sipai | Bison Media | Not Provided | 91063 93558 | `aamirsipai10@gmail.com` | Titanium Business Park, Ahmedabad, Gujarat - 380051 | Premium (50 TB) | ₹1,180.00 | 0% | No | Ref: `WMD-37FF03ECE8`<br>Session: `5930000000648001` | 2026-09-11 11:59:18 | `103103082809073407479` |
| **13** | `shuttereyepictures@webmydrive.com` | Akshay Manglani | Shutter Eye Pictures | — | +91 99797 99824<br>(Alt: +91 79909 84766) | `akshay@shuttereyepictures.com`<br>`shuttereyepictures@gmail.com` | Gujarat | Premium (50 TB) | ₹6,372.00 | 40% | No | Ref: `WMD-1A6A2DF34C`<br>Session: `5930000000657001` | 2026-09-07 19:32:51 | `116475703267196737491` |

---

## 2. Internal / Developer Testing Accounts (Google Workspace)

| # | Email | Name | Storage Plan | Date Added | Zoho Ref | Amount (INR) | Recovery Contact | Google Account ID |
|:---:|---|---|---|:---:|---|:---:|---|---|
| **1** | `testviralshah@webmydrive.com` | TestVirral Viralshah | Premium (50 TB) | 2026-04-23 | Initial Setup | — | `shahviral18@gmail.com`<br>+91 98250 27571 | `105650271657719513578` |
| **2** | `viralshahtest2@webmydrive.com` | Test Shah | Professional (5 TB) | 2026-04-24 | `WMD-427B0CB007` | ₹6.49 | `shahviral18@gmail.com` | `109692582494758792542` |
| **3** | `viralshahtest3@webmydrive.com` | Viral N | Premium (50 TB) | 2026-04-24 | `WMD-70EB3E9422` | ₹11.80 | `shahviral18@gmail.com` | `116322414053411270567` |
| **4** | `testviralshah5@webmydrive.com` | VirralT Shah | Enterprise (100 TB) | 2026-04-24 | `WMD-B31D79CDC5` | ₹2.48 | `shahviral18@gmail.com` | `106671550169130485282` |
| **5** | `testviralshah6@webmydrive.com` | Sanv Shah | Enterprise (100 TB) | 2026-04-24 | `WMD-0E09ACE712` | ₹1.77 | `shahviral18@gmail.com` | `106966756661040645813` |
| **6** | `viralshahtest7@webmydrive.com` | Sanvari Shah | Premium (50 TB) | 2026-04-24 | `WMD-0EE0B8F692` | ₹1.06 | `shahviral18@gmail.com` | `114709432670788671562` |
| **7** | `viralshahtest8@webmydrive.com` | San Test | Premium (50 TB) | 2026-04-24 | `WMD-EE1EDDDABA` | ₹1.06 | `shahviral18@gmail.com` | `103960072086338643561` |
| **8** | `testv@webmydrive.com` | testv tests | Basic (500 GB) | 2026-06-08 | `WMD-2E4E976289` | ₹35.40 | `shahviral18@gmail.com` | `114221026674313253920` |

---

## 3. Web Application Database Registrations (`wmdadmin_webmydrive`)

| DB ID | Account Email | Name | System Role | Plan | Registered Date | Contact Phone & Recovery | Payment Reference |
|:---:|---|---|---|---|:---:|---|---|
| **1** | `admin@edgecom.co.in` | Admin TechnoDoc | Superadmin | — | 2026-04-17 | `admin@kalasparsh.co.in` | Initial System Setup |
| **14** | `support@edgecom.co.in` | Support TechnoDoc | Superadmin | — | 2026-05-10 | `support@kalasparsh.co.in` | Support Desk Setup |
| **32** | `wmd2@edgecom.co.in` | WMD 1 | User | — | 2026-09-11 | — | Portal Test |
| **33** | `wmd03@edgecom.co.in` | WMD 01 | User | — | 2026-09-11 | — | Portal Test |
| **92** | `testuser01@edgecom.co.in` | Test User | User | Basic (500 GB) | 2026-09-12 | `temp01@technodoc.in`<br>+91 98250 27366 | `WMD-FB05EA26F8` (₹3,540.00) |
| **93** | `admin@webmydrive.com` | Super Admin | Superadmin | — | 2026-09-12 | — | Admin Setup |
| **94** | `test@webmydrive.com` | WebMyDrive User | User | Basic (500 GB) | 2026-09-18 | — | Portal Test |
| **95** | `demo@edgecom.co.in` | Demo Buyer | User | Basic (500 GB) | 2026-09-19 | `temp02@gmail.com`<br>+91 98250 27366 | `WMD-D65B5C8E03` (₹3,186.00) |
| **96** | `temp3@edgecom.co.in` | DEMO DISTRIBUTOR | User | Professional (5 TB) | 2026-09-19 | `temp03@technodoc.in`<br>+91 98250 27366 | `WMD-6AF8C44667` (₹4,757.76) |
| **1000006** | `testviralshah@webmydrive.com` | Viral Shah | Distributor | Ref: `VIRAL24` | 2026-09-19 | `shahviral18@gmail.com`<br>+91 98250 27571 | Distributor Onboarding |

*(Note: User IDs 34–90 represent 57 TechnoDoc organizational accounts synchronized to the portal database on September 12, 2026).*
