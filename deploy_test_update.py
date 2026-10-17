import ftplib
import urllib.request
import zipfile
import os

def create_deploy_zip():
    print("Creating deploy2.zip from dist/...")
    if os.path.exists('deploy2.zip'):
        os.remove('deploy2.zip')
    with zipfile.ZipFile('deploy2.zip', 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk('dist'):
            for file in files:
                file_path = os.path.join(root, file)
                arcname = os.path.relpath(file_path, 'dist')
                zipf.write(file_path, arcname)
    print("deploy2.zip created successfully.")

def deploy():
    create_deploy_zip()

    print("Connecting to FTP test.webmydrive.com...")
    ftp = ftplib.FTP('test.webmydrive.com')
    ftp.login('wmdtest', 'Support_1123')

    # 1. Upload Backend files
    print("Uploading backend/helpers/InvoicePdfGenerator.php...")
    ftp.cwd('/public_html/backend/helpers')
    with open('backend/helpers/InvoicePdfGenerator.php', 'rb') as f:
        ftp.storbinary('STOR InvoicePdfGenerator.php', f)

    print("Uploading backend/controllers/AdminController.php...")
    ftp.cwd('/public_html/backend/controllers')
    with open('backend/controllers/AdminController.php', 'rb') as f:
        ftp.storbinary('STOR AdminController.php', f)

    print("Uploading backend/controllers/AuthController.php...")
    with open('backend/controllers/AuthController.php', 'rb') as f:
        ftp.storbinary('STOR AuthController.php', f)

    print("Uploading backend/controllers/PaymentController.php...")
    with open('backend/controllers/PaymentController.php', 'rb') as f:
        ftp.storbinary('STOR PaymentController.php', f)

    print("Uploading backend/controllers/InvoiceController.php...")
    with open('backend/controllers/InvoiceController.php', 'rb') as f:
        ftp.storbinary('STOR InvoiceController.php', f)

    print("Uploading backend/controllers/UserController.php...")
    with open('backend/controllers/UserController.php', 'rb') as f:
        ftp.storbinary('STOR UserController.php', f)

    print("Uploading backend/public/index.php...")
    ftp.cwd('/public_html/backend/public')
    with open('backend/public/index.php', 'rb') as f:
        ftp.storbinary('STOR index.php', f)

    # 2. Upload Frontend files
    print("Uploading account_activate.php, unzip2.php and deploy2.zip to /public_html...")
    ftp.cwd('/public_html')
    with open('account_activate.php', 'rb') as f:
        ftp.storbinary('STOR account_activate.php', f)
    with open('unzip2.php', 'rb') as f:
        ftp.storbinary('STOR unzip2.php', f)
    with open('deploy2.zip', 'rb') as f:
        ftp.storbinary('STOR deploy2.zip', f)

    ftp.quit()
    print("FTP uploads completed.")

    # 3. Trigger unzip
    print("Triggering extraction via http://test.webmydrive.com/unzip2.php...")
    try:
        request = urllib.request.Request(
            "http://test.webmydrive.com/unzip2.php",
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        req = urllib.request.urlopen(request, timeout=30)
        res = req.read().decode('utf-8')
        print("Extraction response:", res)
    except Exception as e:
        print("Error triggering extraction:", e)

    print("Deployment finished!")

if __name__ == '__main__':
    deploy()
