import ftplib
import sys

def run():
    try:
        ftp = ftplib.FTP('test.webmydrive.com')
        ftp.login('wmdtest', 'Support_1123')
        print("FTP Connection successful!")
        ftp.cwd('public_html')
        ftp.retrlines('LIST')
        ftp.quit()
    except Exception as e:
        print(f"FTP Error: {e}")

if __name__ == "__main__":
    run()
