import os
import ftplib

def deploy_frontend():
    ftp = ftplib.FTP('test.webmydrive.com')
    ftp.login('wmdtest', 'Support_1123')
    
    # Upload index.html
    print("Uploading dist/index.html -> public_html/index.html...")
    with open('dist/index.html', 'rb') as f:
        ftp.storbinary('STOR public_html/index.html', f)
        
    # Upload assets
    assets_dir = 'dist/assets'
    for fname in os.listdir(assets_dir):
        local_path = os.path.join(assets_dir, fname)
        if os.path.isfile(local_path):
            remote_path = f"public_html/assets/{fname}"
            print(f"Uploading {local_path} -> {remote_path}...")
            with open(local_path, 'rb') as f:
                ftp.storbinary(f"STOR {remote_path}", f)
                
    ftp.quit()
    print("Frontend successfully deployed to test.webmydrive.com!")

if __name__ == '__main__':
    deploy_frontend()
