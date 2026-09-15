import ftplib

ftp = ftplib.FTP('test.webmydrive.com')
ftp.login('wmdtest', 'Support_1123')
ftp.cwd('public_html')
print("Listing of public_html:")
ftp.dir()

ftp.quit()
