import ftplib
import urllib.request

def run():
    try:
        ftp = ftplib.FTP('test.webmydrive.com')
        ftp.login('wmdtest', 'Support_1123')
        ftp.cwd('public_html/backend/controllers')
        
        print("Uploading ReferralController.php...")
        with open('backend/controllers/ReferralController.php', 'rb') as f:
            ftp.storbinary('STOR ReferralController.php', f)

        ftp.cwd('../../public')
        print("Uploading index.php...")
        with open('backend/public/index.php', 'rb') as f:
            ftp.storbinary('STOR index.php', f)
            
        ftp.quit()
        print("Backend upload complete.")
        
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    run()
