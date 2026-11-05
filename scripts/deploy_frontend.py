import os
import ftplib

def deploy_frontend():
    print("Connecting to test.webmydrive.com FTP...")
    ftp = ftplib.FTP('test.webmydrive.com', timeout=60)
    ftp.login('wmdtest', 'Support_1123')
    
    # 1. Upload index.html
    print("Uploading dist/index.html -> public_html/index.html...")
    with open('dist/index.html', 'rb') as f:
        ftp.storbinary('STOR public_html/index.html', f)
        
    # 2. Upload assets (JS & CSS bundles)
    assets_dir = 'dist/assets'
    if os.path.exists(assets_dir):
        for fname in os.listdir(assets_dir):
            local_path = os.path.join(assets_dir, fname)
            if os.path.isfile(local_path):
                remote_path = f"public_html/assets/{fname}"
                print(f"Uploading {local_path} -> {remote_path}...")
                with open(local_path, 'rb') as f:
                    ftp.storbinary(f"STOR {remote_path}", f)
                    
    # 3. Upload root UI assets (images, icons, robots.txt) from dist
    dist_dir = 'dist'
    for fname in os.listdir(dist_dir):
        local_path = os.path.join(dist_dir, fname)
        if os.path.isfile(local_path) and fname != 'index.html':
            remote_path = f"public_html/{fname}"
            print(f"Uploading {local_path} -> {remote_path}...")
            with open(local_path, 'rb') as f:
                ftp.storbinary(f"STOR {remote_path}", f)
                
    ftp.quit()
    print("Frontend successfully deployed to test.webmydrive.com!")

if __name__ == '__main__':
    deploy_frontend()
