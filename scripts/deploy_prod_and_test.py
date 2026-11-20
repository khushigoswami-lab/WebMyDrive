import ftplib
import os

backend_files = [
    ('backend/config/database.php', 'public_html/backend/config/database.php'),
    ('backend/services/GoogleWorkspaceService.php', 'public_html/backend/services/GoogleWorkspaceService.php'),
    ('backend/services/ZohoCreatorService.php', 'public_html/backend/services/ZohoCreatorService.php'),
    ('backend/services/SalesEntryService.php', 'public_html/backend/services/SalesEntryService.php'),
    ('backend/services/AuditService.php', 'public_html/backend/services/AuditService.php'),
    ('backend/controllers/AdminController.php', 'public_html/backend/controllers/AdminController.php'),
    ('backend/controllers/UserController.php', 'public_html/backend/controllers/UserController.php'),
    ('backend/controllers/AuthController.php', 'public_html/backend/controllers/AuthController.php'),
    ('backend/controllers/DistributorController.php', 'public_html/backend/controllers/DistributorController.php'),
    ('backend/public/index.php', 'public_html/backend/public/index.php'),
]

targets = [
    ('Test', 'test.webmydrive.com', 'wmdtest', 'Support_1123'),
    ('Prod', 'webmydrive.com', 'wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~'),
]

for name, host, user, pw in targets:
    print(f"\n--- Deploying to {name} ({host}) ---")
    ftp = ftplib.FTP(host, timeout=30)
    ftp.login(user, pw)
    
    # 1. Upload backend files
    for local, remote in backend_files:
        if os.path.exists(local):
            with open(local, 'rb') as f:
                ftp.storbinary(f'STOR {remote}', f)
    print(f"Uploaded backend files to {name}.")

    # 2. Upload index.html
    if os.path.exists('dist/index.html'):
        with open('dist/index.html', 'rb') as f:
            ftp.storbinary('STOR public_html/index.html', f)
        print(f"Uploaded index.html to {name}.")

    # 3. Upload assets/
    if os.path.exists('dist/assets'):
        for a in os.listdir('dist/assets'):
            local_path = os.path.join('dist/assets', a)
            remote_path = f'public_html/assets/{a}'
            with open(local_path, 'rb') as f:
                ftp.storbinary(f'STOR {remote_path}', f)
            print(f"Uploaded {remote_path} to {name}.")

print("\nDeployment complete to all environments!")
