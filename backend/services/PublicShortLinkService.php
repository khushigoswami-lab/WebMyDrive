<?php
/**
 * PublicShortLinkService — Generates and resolves 6-character public payment/renewal links
 * (e.g. https://webmydrive.com/renew/a7K9mP).
 */

declare(strict_types=1);

class PublicShortLinkService
{
    private const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    private const CODE_LENGTH = 6;
    private static bool $tableEnsured = false;

    public static function ensureTable(): void
    {
        if (self::$tableEnsured) {
            return;
        }
        Database::execute(
            "CREATE TABLE IF NOT EXISTS `PublicShortLink` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `code` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
                `userId` INT NOT NULL,
                `isReactivate` TINYINT(1) NOT NULL DEFAULT 0,
                `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY `uniq_psl_code` (`code`),
                KEY `idx_psl_user` (`userId`, `isReactivate`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
        );
        try {
            Database::execute(
                "ALTER TABLE `PublicShortLink` MODIFY COLUMN `code` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL"
            );
        } catch (Throwable $e) {
            // Ignore if already VARCHAR(64) or insufficient DDL privileges
        }
        self::$tableEnsured = true;
    }

    public static function getOrCreateCode(int $userId, bool $isReactivate = false): string
    {
        if ($userId <= 0) {
            throw new InvalidArgumentException('Invalid userId for short link');
        }
        self::ensureTable();

        $reactivateFlag = $isReactivate ? 1 : 0;
        $existing = Database::queryOne(
            'SELECT `code` FROM `PublicShortLink` WHERE `userId` = :uid AND `isReactivate` = :r ORDER BY `id` DESC LIMIT 1',
            [':uid' => $userId, ':r' => $reactivateFlag]
        );
        if ($existing && !empty($existing['code']) && strlen((string) $existing['code']) === self::CODE_LENGTH) {
            return (string) $existing['code'];
        }

        $maxIdx = strlen(self::ALPHABET) - 1;
        $now = date('Y-m-d H:i:s');

        for ($attempt = 0; $attempt < 30; $attempt++) {
            $code = '';
            for ($i = 0; $i < self::CODE_LENGTH; $i++) {
                $code .= self::ALPHABET[random_int(0, $maxIdx)];
            }
            try {
                Database::execute(
                    'INSERT INTO `PublicShortLink` (`code`, `userId`, `isReactivate`, `createdAt`)
                     VALUES (:code, :uid, :r, :now)',
                    [
                        ':code' => $code,
                        ':uid'  => $userId,
                        ':r'    => $reactivateFlag,
                        ':now'  => $now,
                    ]
                );
                return $code;
            } catch (Throwable $e) {
                // Retry on unique code collision
                if (stripos($e->getMessage(), 'Duplicate') === false && stripos($e->getMessage(), '1062') === false) {
                    throw $e;
                }
            }
        }

        throw new RuntimeException('Could not allocate unique renewal link token');
    }

    /**
     * @return array{userId: int, isReactivate: bool}|null
     */
    public static function resolveCode(string $code): ?array
    {
        $code = trim($code);
        if ($code === '' || strlen($code) > 64 || !preg_match('/^[0-9A-Za-z]+$/', $code)) {
            return null;
        }
        self::ensureTable();

        $row = Database::queryOne(
            'SELECT `userId`, `isReactivate` FROM `PublicShortLink` WHERE `code` = :c LIMIT 1',
            [':c' => $code]
        );
        if (!$row) {
            return null;
        }

        return [
            'userId'       => (int) $row['userId'],
            'isReactivate' => (bool) $row['isReactivate'],
        ];
    }

    public static function buildShortUrl(int $userId, bool $isReactivate = false, ?string $baseUrl = null): string
    {
        $base = $baseUrl !== null && $baseUrl !== ''
            ? rtrim($baseUrl, '/')
            : ((defined('SITE_URL') && SITE_URL !== '') ? rtrim(SITE_URL, '/') : 'https://webmydrive.com');
        $code = self::getOrCreateCode($userId, $isReactivate);
        $prefix = $isReactivate ? '/reactivate/' : '/renew/';
        return $base . $prefix . $code;
    }
}
