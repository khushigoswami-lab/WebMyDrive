import ftplib
import urllib.request

def run():
    try:
        ftp = ftplib.FTP('test.webmydrive.com')
        ftp.login('wmdtest', 'Support_1123')
        print("Connected.")
        
        ftp.cwd('public_html')
        
        print("Uploading unzip.php...")
        with open('unzip.php', 'rb') as f:
            ftp.storbinary('STOR unzip.php', f)
            
        print("Uploading deploy.zip...")
        with open('deploy.zip', 'rb') as f:
            ftp.storbinary('STOR deploy.zip', f)
            
        ftp.quit()
        print("Upload complete. Triggering extraction...")
        
        req = urllib.request.urlopen("http://test.webmydrive.com/unzip.php", timeout=60)
        print("Response:", req.read().decode('utf-8'))
        
        print("Deployment finished successfully!")
    except Exception as e:
        print(f"Deployment Error: {e}")

if __name__ == "__main__":
    run()
