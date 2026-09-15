import urllib.request
import urllib.error
import json

BASE_URL = "http://test.webmydrive.com"

def request_json(method, url, payload=None, token=None):
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "*/*",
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
print("Superadmin login status:", status)
admin_token = res.get("token") if isinstance(res, dict) else None

print("\n--- 2. Superadmin fetching user list ---")
status, users_res = request_json("GET", f"{BASE_URL}/api/admin/users?limit=100", token=admin_token)
print("Fetch users status:", status)
users = users_res.get("users", []) if isinstance(users_res, dict) else []
testuser = next((u for u in users if u.get("email") == "testuser@edgecom.co.in"), None)
print("Found testuser in list:", testuser is not None)
if testuser:
    print(f"testuser: id={testuser['id']}, role={testuser['role']}, hasAdminAccess={testuser.get('hasAdminAccess')}")

print("\n--- 3. Testing Toggle Management Access API as Superadmin ---")
if testuser:
    status, toggle_res = request_json(
        "POST",
        f"{BASE_URL}/api/admin/users/{testuser['id']}/toggle-management-access",
        {"enabled": True},
        token=admin_token
    )
    print("Toggle to True status:", status, toggle_res)

print("\n--- 4. Login as Customer User (testuser@edgecom.co.in) ---")
status, user_res = request_json("POST", f"{BASE_URL}/api/auth/login", {
    "email": "testuser@edgecom.co.in",
    "password": "Admin123!"
})
print("Customer user login status:", status)
user_data = user_res.get("user", {}) if isinstance(user_res, dict) else {}
user_token = user_res.get("token") if isinstance(user_res, dict) else None
print(f"Customer user profile: email={user_data.get('email')}, role={user_data.get('role')}, hasAdminAccess={user_data.get('hasAdminAccess')}")

print("\n--- 5. Customer User calling /api/auth/me ---")
status, me_res = request_json("GET", f"{BASE_URL}/api/auth/me", token=user_token)
print("/api/auth/me status:", status)
me_user = me_res.get("user", {}) if isinstance(me_res, dict) else {}
print(f"Me data: hasAdminAccess={me_user.get('hasAdminAccess')}")

print("\n--- 6. Customer User calling /api/user/aliases ---")
status, aliases_res = request_json("GET", f"{BASE_URL}/api/user/aliases", token=user_token)
print("Customer user alias access status:", status, aliases_res)

print("\n--- 7. Verifying index.html serves latest bundles ---")
req = urllib.request.Request(f"{BASE_URL}/index.html", headers={
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "*/*"
})
with urllib.request.urlopen(req) as resp:
    html_content = resp.read().decode('utf-8')
    print("index.html HTTP status:", resp.status)
    print("Contains built JS asset (index-BIGMCJlW.js):", "assets/index-BIGMCJlW.js" in html_content)
    print("Contains built CSS asset (index-B26WSDiV.css):", "assets/index-B26WSDiV.css" in html_content)
