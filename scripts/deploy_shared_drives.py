import os
import ftplib

ftp = ftplib.FTP('test.webmydrive.com')
ftp.login('wmdtest', 'Support_1123')

backend_files = [
    ('backend/services/GoogleWorkspaceService.php', 'public_html/backend/services/GoogleWorkspaceService.php'),
    ('backend/controllers/UserController.php', 'public_html/backend/controllers/UserController.php'),
    ('backend/public/index.php', 'public_html/backend/public/index.php'),
]

print("--- Uploading Backend Files ---")
for local_path, remote_path in backend_files:
    print(f"Uploading {local_path} -> {remote_path}...")
    with open(local_path, 'rb') as f:
        ftp.storbinary(f'STOR {remote_path}', f)

print("--- Uploading Frontend ---")
with open('dist/index.html', 'rb') as f:
    ftp.storbinary('STOR public_html/index.html', f)

assets_dir = 'dist/assets'
for fname in os.listdir(assets_dir):
    local_path = os.path.join(assets_dir, fname)
    if os.path.isfile(local_path):
        remote_path = f"public_html/assets/{fname}"
        print(f"Uploading {local_path} -> {remote_path}...")
        with open(local_path, 'rb') as f:
            ftp.storbinary(f"STOR {remote_path}", f)

ftp.quit()
print("All files deployed successfully!")
