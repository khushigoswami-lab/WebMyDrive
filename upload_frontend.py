import ftplib
import urllib.request

def run():
    try:
        ftp = ftplib.FTP('test.webmydrive.com')
        ftp.login('wmdtest', 'Support_1123')
        ftp.cwd('public_html')
        
        print("Uploading unzip2.php...")
        with open('unzip2.php', 'rb') as f:
            ftp.storbinary('STOR unzip2.php', f)
            
        print("Uploading deploy2.zip...")
        with open('deploy2.zip', 'rb') as f:
            ftp.storbinary('STOR deploy2.zip', f)
            
        ftp.quit()
        print("Upload complete. You can run curl to extract.")
        
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    run()
