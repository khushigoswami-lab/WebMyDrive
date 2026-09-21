import ftplib
import urllib.request

def run():
    try:
        ftp = ftplib.FTP('test.webmydrive.com')
        ftp.login('wmdtest', 'Support_1123')
        print("Uploading GoogleWorkspaceService.php...")
        ftp.cwd('/public_html/backend/services')
        with open('backend/services/GoogleWorkspaceService.php', 'rb') as f:
            ftp.storbinary('STOR GoogleWorkspaceService.php', f)
            
        print("Uploading UserController.php...")
        ftp.cwd('/public_html/backend/controllers')
        with open('backend/controllers/UserController.php', 'rb') as f:
            ftp.storbinary('STOR UserController.php', f)

        print("Uploading AdminController.php...")
        with open('backend/controllers/AdminController.php', 'rb') as f:
            ftp.storbinary('STOR AdminController.php', f)

        print("Uploading backend/public/index.php...")
        ftp.cwd('/public_html/backend/public')
        with open('backend/public/index.php', 'rb') as f:
            ftp.storbinary('STOR index.php', f)
            
        ftp.quit()
        print("Backend services, controllers, and router upload complete.")
        
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    run()
