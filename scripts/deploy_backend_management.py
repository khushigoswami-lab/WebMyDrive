import ftplib

files_to_upload = [
    ('backend/middleware/AuthMiddleware.php', 'public_html/backend/middleware/AuthMiddleware.php'),
    ('backend/controllers/AuthController.php', 'public_html/backend/controllers/AuthController.php'),
    ('backend/controllers/AdminController.php', 'public_html/backend/controllers/AdminController.php'),
    ('backend/public/index.php', 'public_html/backend/public/index.php'),
]

try:
    ftp = ftplib.FTP('test.webmydrive.com')
    ftp.login('wmdtest', 'Support_1123')
    
    for local_path, remote_path in files_to_upload:
        print(f"Uploading {local_path} -> {remote_path}...")
        with open(local_path, 'rb') as f:
            ftp.storbinary(f'STOR {remote_path}', f)
            
    ftp.quit()
    print("Backend management files deployed successfully!")
except Exception as e:
    print(f"Deployment error: {e}")
