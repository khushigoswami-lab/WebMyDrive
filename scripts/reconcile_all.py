import csv
import json
import urllib.request
from datetime import datetime
from collections import defaultdict

# 1. Fetch DB Invoices and Users from production
HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json',
    'Content-Type': 'application/json',
}
req = urllib.request.Request(
    'https://webmydrive.com/api/auth/login',
    data=json.dumps({'email': 'admin1@webmydrive.com', 'password': 'Admin1@WebMyDrive2026!'}).encode(),
    headers=HEADERS
)
with urllib.request.urlopen(req) as r:
    token = json.loads(r.read().decode())['token']

req_inv = urllib.request.Request(
    'https://webmydrive.com/api/admin/invoices?limit=1000',
    headers={**HEADERS, 'Authorization': f'Bearer {token}'}
)
with urllib.request.urlopen(req_inv) as r:
    db_invoices = json.loads(r.read().decode()).get('invoices', [])

req_users = urllib.request.Request(
    'https://webmydrive.com/api/admin/users?limit=1000',
    headers={**HEADERS, 'Authorization': f'Bearer {token}'}
)
with urllib.request.urlopen(req_users) as r:
    db_users = json.loads(r.read().decode()).get('users', [])

# Load CSV files
with open('Payment.csv', mode='r', encoding='utf-8-sig') as f:
    payments = [p for p in csv.DictReader(f) if p.get('Status') == 'succeeded']

with open('Account Transactions (1).csv', mode='r', encoding='utf-8-sig') as f:
    txs = [t for t in csv.DictReader(f) if t.get('transaction_type') == 'journal']

# Map DB Invoices
invoices_by_order = {}
invoices_by_user_amt = defaultdict(list)
for inv in db_invoices:
    inv_num = inv.get('invoiceNumber')
    amt = float(inv.get('totalAmount') or inv.get('amount') or 0)
    u_email = (inv.get('userEmail') or '').lower().strip()
    ord_id = str(inv.get('orderId') or '').strip()
    if ord_id:
        invoices_by_order[ord_id] = inv
    if u_email:
        invoices_by_user_amt[(u_email, round(amt, 2))].append(inv)

# Match helper for WMD users
def find_wmd_user(email, phone, payer_name):
    email = (email or '').lower().strip()
    phone = (phone or '').replace('+91', '').replace("'", '').strip()
    payer = (payer_name or '').lower().strip()

    # Direct email match
    for u in db_users:
        if email and (u.get('email') or '').lower().strip() == email:
            return u
    # Phone match
    if phone and len(phone) >= 10:
        for u in db_users:
            if phone in str(u.get('phone') or ''):
                return u
    # Payer name / business name match
    if payer and len(payer) > 4:
        for u in db_users:
            un = (u.get('name') or '').lower()
            ue = (u.get('email') or '').lower()
            if un and (un in payer or payer in un):
                return u
            # check email username part
            parts = [p for p in payer.split() if len(p) > 3]
            for part in parts:
                if part in ue or (un and part in un):
                    return u
    return None

# Map Payment dates to YYYY-MM-DD
payments_by_date = defaultdict(list)
for p in payments:
    d_str = p.get('Date')
    try:
        dt = datetime.strptime(d_str.split(',')[0] + ',' + d_str.split(',')[1], '%b %d, %Y')
        iso_date = dt.strftime('%Y-%m-%d')
        payments_by_date[iso_date].append(p)
    except Exception:
        pass

# Also account for midnight UTC/IST date shift
# Apr 25, 2026, 12:02 AM - 01:44 AM IST corresponds to Apr 24 UTC clearing

# Reconcile each Debit Entry
results = []
for t in txs:
    j_date_str = t.get('date') # DD-MM-YYYY
    dt = datetime.strptime(j_date_str, '%d-%m-%Y')
    iso_date = dt.strftime('%Y-%m-%d')
    debit_amt = float(t.get('debit') or 0)
    jv = t.get('entity_number')

    # Get payments for this date (or check Apr 24/25 shift)
    matched_p_list = payments_by_date.get(iso_date, [])
    if not matched_p_list and iso_date == '2026-04-24':
        matched_p_list = payments_by_date.get('2026-04-25', [])

    results.append({
        'date': iso_date,
        'jv': jv,
        'debit': debit_amt,
        'payments': matched_p_list
    })

# Format and write complete analysis report
with open('reconciliation_report.json', 'w') as out_f:
    json.dump(results, out_f, indent=2, default=str)

print("Report saved to reconciliation_report.json")
