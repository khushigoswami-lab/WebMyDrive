import ftplib
import urllib.request
import zipfile
import os
import ssl

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
}

print("1. Creating deploy_bundle.zip from dist/...")
if os.path.exists('deploy_bundle.zip'):
    os.remove('deploy_bundle.zip')

with zipfile.ZipFile('deploy_bundle.zip', 'w', zipfile.ZIP_DEFLATED) as zipf:
    for root, dirs, files in os.walk('dist'):
        for file in files:
            file_path = os.path.join(root, file)
            arcname = os.path.relpath(file_path, 'dist')
            zipf.write(file_path, arcname)

unzip_php = """<?php
$zip = new ZipArchive;
if ($zip->open('deploy_bundle.zip') === TRUE) {
    $zip->extractTo(__DIR__ . '/');
    $zip->close();
    @unlink('deploy_bundle.zip');
    echo 'EXTRACTED_OK';
} else {
    echo 'EXTRACTION_FAILED';
}
?>"""

with open('unzip_bundle.php', 'w') as f:
    f.write(unzip_php)

backend_files = [
    ('backend/config/database.php', 'public_html/backend/config/database.php'),
    ('backend/services/GoogleWorkspaceService.php', 'public_html/backend/services/GoogleWorkspaceService.php'),
    ('backend/controllers/AdminController.php', 'public_html/backend/controllers/AdminController.php'),
    ('backend/controllers/DistributorController.php', 'public_html/backend/controllers/DistributorController.php'),
    ('backend/public/index.php', 'public_html/backend/public/index.php'),
]

targets = [
    ('Test', 'test.webmydrive.com', 'wmdtest', 'Support_1123', 'https://test.webmydrive.com/unzip_bundle.php'),
    ('Prod', 'webmydrive.com', 'wmdadmin', '!<n^%M1!^Zd_B|B!K&g?~', 'https://webmydrive.com/unzip_bundle.php'),
]

for name, host, user, pw, trigger_url in targets:
    print(f"\n--- Deploying to {name} ({host}) ---")
    ftp = ftplib.FTP(host, timeout=30)
    ftp.login(user, pw)
    
    # Upload backend files
    for local, remote in backend_files:
        with open(local, 'rb') as f:
            ftp.storbinary(f'STOR {remote}', f)
    print(f"Uploaded backend files to {name}.")

    # Upload frontend bundle
    with open('unzip_bundle.php', 'rb') as f:
        ftp.storbinary('STOR public_html/unzip_bundle.php', f)
    with open('deploy_bundle.zip', 'rb') as f:
        ftp.storbinary('STOR public_html/deploy_bundle.zip', f)
    print(f"Uploaded frontend bundle to {name}.")
    ftp.quit()

    try:
        req = urllib.request.Request(trigger_url, headers=headers)
        with urllib.request.urlopen(req, context=ctx, timeout=30) as r:
            print(f"Extraction response from {trigger_url}: {r.read().decode('utf-8')}")
    except Exception as e:
        print(f"Error triggering extraction on {trigger_url}: {e}")

    # Remove unzip_bundle.php from server
    try:
        ftp = ftplib.FTP(host, timeout=30)
        ftp.login(user, pw)
        ftp.delete('public_html/unzip_bundle.php')
        ftp.quit()
    except Exception as e:
        pass

if os.path.exists('deploy_bundle.zip'): os.remove('deploy_bundle.zip')
if os.path.exists('unzip_bundle.php'): os.remove('unzip_bundle.php')
print("\nDeployment to both Test and Prod completed!")
