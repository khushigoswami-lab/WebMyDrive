import ftplib

ftp = ftplib.FTP('test.webmydrive.com')
ftp.login('wmdtest', 'Support_1123')

backend_files = [
    ('backend/services/GoogleWorkspaceService.php', 'public_html/backend/services/GoogleWorkspaceService.php'),
    ('backend/services/ZohoBooksService.php', 'public_html/backend/services/ZohoBooksService.php'),
    ('backend/services/ConfigService.php', 'public_html/backend/services/ConfigService.php'),
    ('backend/services/ReferralLinkService.php', 'public_html/backend/services/ReferralLinkService.php'),
    ('backend/services/DistributorService.php', 'public_html/backend/services/DistributorService.php'),
    ('backend/controllers/ReferralController.php', 'public_html/backend/controllers/ReferralController.php'),
    ('backend/controllers/UserController.php', 'public_html/backend/controllers/UserController.php'),
    ('backend/controllers/AuthController.php', 'public_html/backend/controllers/AuthController.php'),
    ('backend/controllers/AdminController.php', 'public_html/backend/controllers/AdminController.php'),
    ('backend/controllers/DistributorController.php', 'public_html/backend/controllers/DistributorController.php'),
    ('backend/controllers/DistributorApplicationController.php', 'public_html/backend/controllers/DistributorApplicationController.php'),
    ('backend/controllers/InternalController.php', 'public_html/backend/controllers/InternalController.php'),
    ('backend/controllers/PaymentController.php', 'public_html/backend/controllers/PaymentController.php'),
    ('backend/controllers/InvoiceController.php', 'public_html/backend/controllers/InvoiceController.php'),
    ('backend/cron/process-renewals.php', 'public_html/backend/cron/process-renewals.php'),
    ('backend/cron/delayed_alias_worker.php', 'public_html/backend/cron/delayed_alias_worker.php'),
    ('backend/helpers/Response.php', 'public_html/backend/helpers/Response.php'),
    ('backend/config/database.php', 'public_html/backend/config/database.php'),
    ('backend/config/env.php', 'public_html/backend/config/env.php'),
    ('backend/public/index.php', 'public_html/backend/public/index.php'),
]

print("--- Uploading Backend Files ---")
for local_path, remote_path in backend_files:
    print(f"Uploading {local_path} -> {remote_path}...")
    with open(local_path, 'rb') as f:
        ftp.storbinary(f'STOR {remote_path}', f)

ftp.quit()
print("Backend deployed successfully!")
