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

print("--- 1. Login as Superadmin (admin@edgecom.co.in) ---")
status, res = request_json("POST", f"{BASE_URL}/api/auth/login", {
    "email": "admin@edgecom.co.in",
    "password": "Admin123!"
})
admin_token = res.get("token")
print("Superadmin login:", status, "token:", admin_token[:20] if admin_token else "none")

print("\n--- 2. Test GET /api/user/backup-codes ---")
status, bc_res = request_json("GET", f"{BASE_URL}/api/user/backup-codes", token=admin_token)
print("GET backup-codes status:", status, bc_res)

print("\n--- 3. Test POST /api/user/backup-codes/generate ---")
status, gen_res = request_json("POST", f"{BASE_URL}/api/user/backup-codes/generate", token=admin_token)
print("POST generate backup-codes status:", status, gen_res)

print("\n--- 4. Test GET /api/user/drive/trash ---")
status, trash_res = request_json("GET", f"{BASE_URL}/api/user/drive/trash", token=admin_token)
print("GET drive trash status:", status, trash_res)

print("\n--- 5. Test GET /api/user/email/signature ---")
status, sig_res = request_json("GET", f"{BASE_URL}/api/user/email/signature", token=admin_token)
print("GET email signature status:", status, sig_res)

print("\n--- 6. Test GET /api/user/email/forwarding ---")
status, fwd_res = request_json("GET", f"{BASE_URL}/api/user/email/forwarding", token=admin_token)
print("GET email forwarding status:", status, fwd_res)

