import json
import urllib.request
import urllib.error

BASE_URL = "https://test.webmydrive.com/api"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/json",
    "Content-Type": "application/json",
}

def request(method, path, body=None, token=None):
    url = f"{BASE_URL}{path}"
    headers = dict(HEADERS)
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode('utf-8') if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            res_body = res.read().decode('utf-8')
            return res.status, json.loads(res_body) if res_body else {}
    except urllib.error.HTTPError as e:
        err_body = e.read().decode('utf-8')
        try:
            return e.code, json.loads(err_body)
        except:
            return e.code, {"error": err_body}

def test_flow():
    print("=== Step 1: Login as SUPERADMIN ===")
    status, res = request("POST", "/auth/login", {
        "email": "admin@edgecom.co.in",
        "password": "Admin123!"
    })
    assert status == 200, f"Superadmin login failed: {res}"
    super_token = res["token"]
    print(f"Superadmin logged in successfully! Role: {res['user']['role']}")

    print("\n=== Step 2: Superadmin calls GET /admin/users ===")
    status, res = request("GET", "/admin/users?limit=200", token=super_token)
    assert status == 200, f"getUsers failed: {res}"
    print(f"Total accounts returned: {len(res.get('users', []))}")
    print(f"Caller role: {res.get('callerRole')}")
    print(f"Caller userRights canDeleteUser: {res.get('userRights', {}).get('canDeleteUser')}")

    # Find admin1 and admin2
    admin1 = next((u for u in res["users"] if u.get("email") == "admin1@webmydrive.com"), None)
    admin2 = next((u for u in res["users"] if u.get("email") == "admin2@webmydrive.com"), None)
    assert admin1 is not None, "admin1 not found in users list"
    assert admin2 is not None, "admin2 not found in users list"
    print(f"Found admin1 (ID {admin1['id']}) role: {admin1['role']}")
    print(f"Found admin2 (ID {admin2['id']}) role: {admin2['role']}")
    print(f"admin1 effectiveRights canDeleteUser: {admin1.get('effectiveRights', {}).get('canDeleteUser')}")

    admin1_id = admin1['id']

    print(f"\n=== Step 3: Superadmin inspects GET /admin/users/{admin1_id}/rights ===")
    status, res = request("GET", f"/admin/users/{admin1_id}/rights", token=super_token)
    assert status == 200, f"getUserRights failed: {res}"
    print(f"admin1 customRights: {res.get('customRights')}")
    print(f"admin1 effectiveRights: {res.get('effectiveRights')}")

    print(f"\n=== Step 4: Superadmin restricts admin1 (canDeleteUser=false, canRenameId=false, renewals='none') ===")
    custom_rights = {
        "canEditProfile": True,
        "canRenameId": False,
        "canManageAliases": True,
        "canSetNewPassword": True,
        "canGenerateResetLink": True,
        "canManage2FABackupCodes": True,
        "canDriveBinRecovery": True,
        "canManageSendAs": True,
        "canManageSharedDrives": True,
        "canSuspendUser": True,
        "canForceLogout": True,
        "canDeleteUser": False,
    }
    custom_perms = {
        "dashboard": "full",
        "users": "limited",
        "renewals": "none",
    }
    status, res = request("POST", f"/admin/users/{admin1_id}/rights", {
        "rights": custom_rights,
        "permissions": custom_perms
    }, token=super_token)
    assert status == 200, f"updateUserRights failed: {res}"
    print(f"Update response: {res.get('message')}")
    assert res.get("effectiveRights", {}).get("canDeleteUser") is False
    assert res.get("effectiveRights", {}).get("canRenameId") is False
    assert res.get("effectivePerms", {}).get("renewals") == "none"

    print("\n=== Step 5: Login as ADMIN 1 (admin1@webmydrive.com) ===")
    status, res = request("POST", "/auth/login", {
        "email": "admin1@webmydrive.com",
        "password": "Admin1@WebMyDrive2026!"
    })
    assert status == 200, f"admin1 login failed: {res}"
    admin1_token = res["token"]
    print(f"Admin 1 logged in successfully! Role: {res['user']['role']}")

    print("\n=== Step 6: Verify Admin 1 /auth/me reflects restricted rights ===")
    status, res = request("GET", "/auth/me", token=admin1_token)
    assert status == 200, f"/auth/me failed: {res}"
    user_data = res["user"]
    print(f"Admin 1 /auth/me canDeleteUser: {user_data.get('userRights', {}).get('canDeleteUser')}")
    print(f"Admin 1 /auth/me canRenameId: {user_data.get('userRights', {}).get('canRenameId')}")
    print(f"Admin 1 /auth/me renewals perm: {user_data.get('rolePermissions', {}).get('renewals')}")
    assert user_data.get("userRights", {}).get("canDeleteUser") is False, "canDeleteUser should be False"
    assert user_data.get("userRights", {}).get("canRenameId") is False, "canRenameId should be False"
    assert user_data.get("rolePermissions", {}).get("renewals") == "none", "renewals perm should be 'none'"

    print("\n=== Step 7: Verify Admin 1 calling GET /admin/users receives updated caller userRights ===")
    status, res = request("GET", "/admin/users?limit=50", token=admin1_token)
    assert status == 200, f"Admin 1 getUsers failed: {res}"
    print(f"Admin 1 caller userRights canDeleteUser: {res.get('userRights', {}).get('canDeleteUser')}")
    print(f"Admin 1 caller userRights canRenameId: {res.get('userRights', {}).get('canRenameId')}")
    assert res.get("userRights", {}).get("canDeleteUser") is False
    assert res.get("userRights", {}).get("canRenameId") is False

    print("\n=== Step 8: Test Admin 1 attempting forbidden action: DELETE user ===")
    # Pick a test user or dummy id
    test_user_id = 99999
    status, res = request("DELETE", f"/admin/users/{test_user_id}", token=admin1_token)
    print(f"Delete attempt response: HTTP {status} -> {res}")
    assert status == 403, f"Expected 403 Forbidden, got {status}: {res}"
    assert "Forbidden" in res.get("error", ""), f"Unexpected error message: {res}"
    print("Enforcement Verified: Backend strictly blocked DELETE because canDeleteUser is false!")

    print("\n=== Step 9: Test Admin 1 attempting forbidden action: Rename user ===")
    status, res = request("PATCH", f"/admin/users/{test_user_id}/rename", {"newEmail": "new@webmydrive.com"}, token=admin1_token)
    print(f"Rename attempt response: HTTP {status} -> {res}")
    assert status == 403, f"Expected 403 Forbidden, got {status}: {res}"
    assert "Forbidden" in res.get("error", ""), f"Unexpected error message: {res}"
    print("Enforcement Verified: Backend strictly blocked RENAME because canRenameId is false!")

    print(f"\n=== Step 10: Superadmin restores full rights for Admin 1 ===")
    # Grant all operational rights
    full_rights = {k: True for k in custom_rights}
    status, res = request("POST", f"/admin/users/{admin1_id}/rights", {
        "rights": full_rights,
        "permissions": {
            "dashboard": "full",
            "users": "limited",
            "renewals": "full",
            "changePlan": "full",
        }
    }, token=super_token)
    assert status == 200
    print(f"Restored rights for Admin 1: {res.get('message')}")
    assert res.get("effectiveRights", {}).get("canDeleteUser") is True
    assert res.get("effectiveRights", {}).get("canRenameId") is True

    print("\n=== Step 11: Admin 1 /auth/me after restore ===")
    status, res = request("GET", "/auth/me", token=admin1_token)
    assert status == 200
    assert res["user"].get("userRights", {}).get("canDeleteUser") is True
    assert res["user"].get("userRights", {}).get("canRenameId") is True
    assert res["user"].get("rolePermissions", {}).get("renewals") == "full"
    print("Verification complete: Restored rights immediately reflected for Admin 1!")
    print("\nALL VERIFICATIONS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    test_flow()
