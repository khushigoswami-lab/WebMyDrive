import urllib.request
import urllib.error
import json

BASE_URL = "https://test.webmydrive.com"

def request_json(method, url, payload=None, token=None):
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
        
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode('utf-8')
        
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            body = resp.read().decode('utf-8')
            return resp.status, json.loads(body) if body else {}
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf-8')
        try:
            return e.code, json.loads(body)
        except:
            return e.code, body

print("==================================================")
print("1. Login as Superadmin (admin@edgecom.co.in)")
print("==================================================")
status, res = request_json("POST", f"{BASE_URL}/api/auth/login", {
    "email": "admin@edgecom.co.in",
    "password": "Admin123!"
})
print("Login status:", status)
assert status == 200, f"Failed superadmin login: {res}"
superadmin_token = res.get("token")
user_data = res.get("user", {})
print(f"Logged in as: {user_data.get('name')} ({user_data.get('email')}), Role: {user_data.get('role')}")

print("\n==================================================")
print("2. Fetch /api/admin/users and inspect storage & renewal fields")
print("==================================================")
status, users_res = request_json("GET", f"{BASE_URL}/api/admin/users?limit=10", token=superadmin_token)
print("Fetch /api/admin/users status:", status)
assert status == 200, f"Failed fetching users: {users_res}"
users = users_res.get("users", [])
print(f"Fetched {len(users)} users. Sample user fields:")
if users:
    sample = users[0]
    print({
        "id": sample.get("id"),
        "name": sample.get("name"),
        "email": sample.get("email"),
        "role": sample.get("role"),
        "storageUsed": sample.get("storageUsed"),
        "storageLimit": sample.get("storageLimit"),
        "storagePercent": sample.get("storagePercent"),
        "renewalDate": sample.get("renewalDate"),
        "daysUntilRenewal": sample.get("daysUntilRenewal"),
        "isOverdue": sample.get("isOverdue"),
        "sharedDrivesCount": sample.get("sharedDrivesCount"),
        "sharedDrivesStorage": sample.get("sharedDrivesStorage"),
        "followupStatus": sample.get("followupStatus")
    })

print("\n==================================================")
print("3. Fetch /api/admin/renewals-followups (Summary KPIs & Users)")
print("==================================================")
status, renewals_res = request_json("GET", f"{BASE_URL}/api/admin/renewals-followups", token=superadmin_token)
print("Fetch /api/admin/renewals-followups status:", status)
assert status == 200, f"Failed fetching renewals: {renewals_res}"
print("KPI Summary:", json.dumps(renewals_res.get("summary", {}), indent=2))
renewal_users = renewals_res.get("users", [])
print(f"Total renewal users returned: {len(renewal_users)}")
if renewal_users:
    u = renewal_users[0]
    print(f"Sample renewal user: {u.get('name')} | Plan: {u.get('planName')} | Used: {u.get('storageUsed')} | Renewal: {u.get('renewalDate')} ({u.get('daysUntilRenewal')} days)")

print("\n==================================================")
print("4. Test Follow-up Logging on a User")
print("==================================================")
target_user = users[0]
target_id = target_user["id"]
print(f"Saving follow-up for user {target_id} ({target_user.get('name')})...")

followup_payload = {
    "status": "CONTACTED",
    "contactMethod": "WHATSAPP",
    "notes": "Spoke on WhatsApp regarding plan renewal. User requested invoice.",
    "nextFollowupDate": "2026-10-20"
}
status, f_res = request_json("POST", f"{BASE_URL}/api/admin/users/{target_id}/followups", followup_payload, token=superadmin_token)
print("Save follow-up status:", status, f_res)
assert status == 200, f"Failed saving follow-up: {f_res}"

print("\nFetching follow-up history for user...")
status, hist_res = request_json("GET", f"{BASE_URL}/api/admin/users/{target_id}/followups", token=superadmin_token)
print("History status:", status)
assert status == 200, f"Failed fetching history: {hist_res}"
print("Follow-up data:", json.dumps(hist_res, indent=2))

print("\n==================================================")
print("5. Test Storage Sync API for User")
print("==================================================")
status, sync_res = request_json("POST", f"{BASE_URL}/api/admin/users/{target_id}/sync-storage", token=superadmin_token)
print("Storage sync status:", status, sync_res)

print("\n==================================================")
print("ALL BACKEND VERIFICATIONS COMPLETED SUCCESSFULLY!")
print("==================================================")
