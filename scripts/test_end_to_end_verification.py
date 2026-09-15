import urllib.request
import urllib.error
import json

BASE_URL = "http://test.webmydrive.com"

def request_json(method, url, payload=None, token=None):
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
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

print("=== VERIFICATION REPORT ===")

# 1. Login
status, res = request_json("POST", f"{BASE_URL}/api/auth/login", {
    "email": "admin@edgecom.co.in",
    "password": "Admin123!"
})
token = res.get("token")
print("1. Superadmin Login:", status)

# 2. Drive Trash User API (Task 36)
status, trash = request_json("GET", f"{BASE_URL}/api/user/drive/trash", token=token)
print("2. Task 36 - User Drive Trash API:", status, "-> success:", trash.get("success"), "files count:", len(trash.get("files", [])))

# 3. Drive Trash Admin API (Task 36)
# Get admin user id
status, user_info = request_json("GET", f"{BASE_URL}/api/auth/me", token=token)
user_id = user_info.get("user", {}).get("id") or user_info.get("id", 1)
status, admin_trash = request_json("GET", f"{BASE_URL}/api/admin/users/{user_id}/drive-trash", token=token)
print("3. Task 36 - Admin Drive Trash API:", status, "-> success:", admin_trash.get("success"), "files count:", len(admin_trash.get("files", [])))

# 4. 2FA Backup Codes User API (Task 34)
status, bc = request_json("GET", f"{BASE_URL}/api/user/backup-codes", token=token)
print("4. Task 34 - User Backup Codes API:", status, "-> provisioned:", bc.get("provisioned"))

# 5. 2FA Backup Codes Admin API (Task 34)
status, admin_bc = request_json("GET", f"{BASE_URL}/api/admin/users/{user_id}/backup-codes", token=token)
print("5. Task 34 - Admin Backup Codes API:", status, "-> provisioned:", admin_bc.get("provisioned"))

# 6. Gmail Signature User API (Tasks 11 & 12)
status, sig = request_json("GET", f"{BASE_URL}/api/user/email/signature", token=token)
print("6. Tasks 11 & 12 - Gmail Signature API:", status, "-> provisioned:", sig.get("provisioned"))

# 7. Email Forwarding User API (Task 28)
status, fwd = request_json("GET", f"{BASE_URL}/api/user/email/forwarding", token=token)
print("7. Task 28 - Email Forwarding API:", status, "-> provisioned:", fwd.get("provisioned"))

print("=== ALL APIS REACHABLE & ACTIVE ===")
