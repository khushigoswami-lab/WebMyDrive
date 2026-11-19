import ftplib
import urllib.request
import zipfile
import os

def run():
    print("Creating deploy2.zip from dist/...")
    if os.path.exists('deploy2.zip'):
        os.remove('deploy2.zip')
    with zipfile.ZipFile('deploy2.zip', 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk('dist'):
            for file in files:
                file_path = os.path.join(root, file)
                arcname = os.path.relpath(file_path, 'dist')
                zipf.write(file_path, arcname)
    print("deploy2.zip created.")

    print("Connecting to FTP...")
    ftp = ftplib.FTP('webmydrive.com', timeout=30)
    ftp.login('wmdtest', 'Support_1123')
    ftp.cwd('/public_html')

    print("Uploading unzip2.php...")
    with open('unzip2.php', 'rb') as f:
        ftp.storbinary('STOR unzip2.php', f)

    print("Uploading deploy2.zip...")
    with open('deploy2.zip', 'rb') as f:
        ftp.storbinary('STOR deploy2.zip', f)

    ftp.quit()
    print("FTP upload done.")

    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    }

    for domain in ["https://webmydrive.com/unzip2.php", "https://test.webmydrive.com/unzip2.php"]:
        try:
            print(f"Triggering {domain}...")
            req = urllib.request.Request(domain, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as response:
                print(f"Response from {domain}:", response.read().decode('utf-8'))
        except Exception as e:
            print(f"Error triggering {domain}: {e}")

if __name__ == '__main__':
    run()
