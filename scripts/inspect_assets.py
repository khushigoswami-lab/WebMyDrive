import ftplib

ftp = ftplib.FTP('test.webmydrive.com')
ftp.login('wmdtest', 'Support_1123')
ftp.cwd('public_html/assets')
print("Listing of public_html/assets:")
ftp.dir()
ftp.quit()
