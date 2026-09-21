import ftplib
import os

def delete_dir(ftp, remote_dir):
    try:
        ftp.cwd(remote_dir)
        files = ftp.nlst()
        for f in files:
            if f in ('.', '..'): continue
            try:
                ftp.delete(f)
            except:
                delete_dir(ftp, f)
                try:
                    ftp.rmd(f)
                except: pass
        ftp.cwd('..')
    except: pass

def upload_dir(ftp, local_dir, remote_dir):
    print(f"Uploading {local_dir} to {remote_dir}")
    try:
        ftp.mkd(remote_dir)
    except ftplib.error_perm:
        pass # Directory exists
    
    ftp.cwd(remote_dir)
    
    for item in os.listdir(local_dir):
        if item in ('.git', 'node_modules', '.env.example', 'composer.lock', 'package-lock.json', 'vendor'):
            continue # skip large/unneeded directories
        local_path = os.path.join(local_dir, item)
        if os.path.isfile(local_path):
            with open(local_path, 'rb') as f:
                ftp.storbinary(f'STOR {item}', f)
        elif os.path.isdir(local_path):
            upload_dir(ftp, local_path, item)
            ftp.cwd('..')

def run():
    try:
        ftp = ftplib.FTP('test.webmydrive.com')
        ftp.login('wmdtest', 'Support_1123')
        print("Connected.")
        
        ftp.cwd('public_html')
        print("Cleaning public_html...")
        files = ftp.nlst()
        for f in files:
            if f in ('.', '..', '.well-known', 'cgi-bin'): continue
            print("Deleting", f)
            try:
                ftp.delete(f)
            except:
                delete_dir(ftp, f)
                try:
                    ftp.rmd(f)
                except: pass
        
        print("Uploading dist...")
        for item in os.listdir('dist'):
            local_path = os.path.join('dist', item)
            if os.path.isfile(local_path):
                with open(local_path, 'rb') as f:
                    ftp.storbinary(f'STOR {item}', f)
            elif os.path.isdir(local_path):
                upload_dir(ftp, local_path, item)
                ftp.cwd('..')
                
        print("Uploading .htaccess...")
        with open('deploy.htaccess', 'rb') as f:
            ftp.storbinary('STOR .htaccess', f)
            
        print("Uploading backend...")
        upload_dir(ftp, 'backend', 'backend')
        
        ftp.quit()
        print("Deployment complete.")
    except Exception as e:
        print(f"FTP Error: {e}")

if __name__ == "__main__":
    run()
