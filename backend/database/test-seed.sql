-- WebMyDrive Test Database Seed
-- DO NOT RUN ON PRODUCTION!

INSERT INTO `User` (id, name, email, passwordHash, role, isDisabled)
VALUES (1, 'Test Super Admin', 'admin@webmydrive.com', '$2y$10$7Ol57lD7np01ei7K9I8gk.t13qlOOagCiJQ7fMQzN0ZEmzbvs7VqW', 'SUPERADMIN', 0);
