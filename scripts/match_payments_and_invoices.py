import csv
import json
import urllib.request

HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json',
    'Content-Type': 'application/json',
}

# Login to get token
req = urllib.request.Request(
    'https://webmydrive.com/api/auth/login',
    data=json.dumps({'email': 'admin1@webmydrive.com', 'password': 'Admin1@WebMyDrive2026!'}).encode(),
    headers=HEADERS
)
with urllib.request.urlopen(req) as r:
    token = json.loads(r.read().decode())['token']

# 1. Fetch DB Invoices
req_inv = urllib.request.Request(
    'https://webmydrive.com/api/admin/invoices?limit=1000',
    headers={**HEADERS, 'Authorization': f'Bearer {token}'}
)
with urllib.request.urlopen(req_inv) as r:
    db_invoices = json.loads(r.read().decode()).get('invoices', [])

# 2. Fetch DB Users
req_users = urllib.request.Request(
    'https://webmydrive.com/api/admin/users?limit=1000',
    headers={**HEADERS, 'Authorization': f'Bearer {token}'}
)
with urllib.request.urlopen(req_users) as r:
    db_users = json.loads(r.read().decode()).get('users', [])

print(f"Total DB Invoices: {len(db_invoices)}")
print(f"Total DB Users: {len(db_users)}")

# Read Payment.csv
with open('Payment.csv', mode='r', encoding='utf-8-sig') as f:
    payments = list(csv.DictReader(f))

# Read Account Transactions (1).csv
with open('Account Transactions (1).csv', mode='r', encoding='utf-8-sig') as f:
    account_txs = list(csv.DictReader(f))

users_by_email = {}
users_by_phone = {}
for u in db_users:
    em = (u.get('email') or '').strip().lower()
    if em:
        users_by_email[em] = u
    ph = str(u.get('phone') or '').strip()
    if ph:
        users_by_phone[ph] = u

invoices_by_order = {}
invoices_by_num = {}
for inv in db_invoices:
    ord_id = str(inv.get('orderId') or '').strip()
    if ord_id:
        invoices_by_order[ord_id] = inv
    inv_num = str(inv.get('invoiceNumber') or '').strip()
    if inv_num:
        invoices_by_num[inv_num] = inv

succeeded_payments = [p for p in payments if p.get('Status') == 'succeeded']
print(f"Total succeeded payments in Payment.csv: {len(succeeded_payments)}")

wmd_payments = []
non_wmd_payments = []

for p in succeeded_payments:
    ref = p.get('ReferenceNumber') or ''
    desc = p.get('Description') or ''
    if 'WMD' in ref or 'WebMyDrive' in desc:
        wmd_payments.append(p)
    else:
        non_wmd_payments.append(p)

print(f"WMD Succeeded Payments: {len(wmd_payments)}")
print(f"Non-WMD Succeeded Payments (Audit/Other TDS products): {len(non_wmd_payments)}")

print("\n" + "="*80)
print("ANALYSIS OF ALL WMD PAYMENTS")
print("="*80)

missing_invoices = []
existing_invoices = []

for p in wmd_payments:
    p_id = p.get('PaymentID')
    ref = (p.get('ReferenceNumber') or '').strip()
    amt = float(p.get('Amount') or 0)
    email = (p.get('ReceiptEmail') or '').strip().lower()
    phone = (p.get('Phone') or '').strip().replace('+91', '').replace("'", "")
    desc = p.get('Description')
    payer = p.get('PayerName') or ''
    date = p.get('Date')
    tx_ref = p.get('Transaction Reference Number')

    # Match user in WMD database
    matched_user = users_by_email.get(email)
    if not matched_user and phone in users_by_phone:
        matched_user = users_by_phone[phone]
    
    # Also check if payer name matches any user name partially
    if not matched_user and payer:
        for u in db_users:
            uname = (u.get('name') or '').lower()
            if uname and (uname in payer.lower() or payer.lower() in uname):
                matched_user = u
                break

    # Match invoice
    inv_match = None
    if ref and ref in invoices_by_order:
        inv_match = invoices_by_order[ref]
    else:
        for inv in db_invoices:
            inv_em = (inv.get('userEmail') or '').strip().lower()
            inv_amt = float(inv.get('totalAmount') or inv.get('amount') or 0)
            if inv_em and email and inv_em == email and abs(inv_amt - amt) < 0.05:
                inv_match = inv
                break

    item = {
        'payment_id': p_id,
        'reference': ref,
        'amount': amt,
        'email': email,
        'phone': phone,
        'payer': payer,
        'description': desc,
        'date': date,
        'tx_ref': tx_ref,
        'matched_user': matched_user,
        'invoice_match': inv_match,
    }

    if inv_match:
        existing_invoices.append(item)
    else:
        missing_invoices.append(item)

print(f"\nWMD Payments with INVOICE ALREADY CREATED: {len(existing_invoices)}")
for item in existing_invoices:
    inv = item['invoice_match']
    print(f"  ✓ Inv: {inv.get('invoiceNumber')} | Ref: {item['reference']} | ₹{item['amount']} | {item['email']} | {item['date']}")

print(f"\nWMD Payments with INVOICE MISSING: {len(missing_invoices)}")
for item in missing_invoices:
    u = item['matched_user']
    u_str = f"Joined WMD: Yes (ID: {u.get('id')}, {u.get('email')}, Plan: {u.get('plan')})" if u else "Joined WMD: Not found in DB"
    print(f"  ✗ Ref: {item['reference']} | Amt: ₹{item['amount']:.2f} | Email: {item['email'] or '(no email)'} | Payer: {item['payer']} | Date: {item['date']} | {u_str}")

print("\n" + "="*80)
print("ANALYSIS OF ACCOUNT TRANSACTIONS (ZOHO PAYMENTS CLEARING JOURNAL ENTRIES)")
print("="*80)
journals = [t for t in account_txs if t.get('transaction_type') == 'journal']
print(f"Total Journal Clearing Entries: {len(journals)}")
for j in journals:
    print(f"  JV: {j.get('entity_number')} | Date: {j.get('date')} | Debit (Net Sales): ₹{j.get('debit')} | Details: {j.get('transaction_details')}")
