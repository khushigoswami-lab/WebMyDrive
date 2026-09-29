#!/usr/bin/env python3
"""Deploy referral L1/L2 + distributor tier changes to test.webmydrive.com

Credentials come from the environment or a local .env.deploy file (gitignored).
Copy .env.deploy.example → .env.deploy and fill in FTP_USER / FTP_PASS.
"""
from __future__ import annotations

import ftplib
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = ROOT / ".env.deploy"

BACKEND_FILES = [
    "backend/services/ReferralService.php",
    "backend/services/ConfigService.php",
    "backend/services/DistributorService.php",
    "backend/controllers/DistributorController.php",
    "backend/controllers/PaymentController.php",
    "backend/controllers/ReferralController.php",
]


def load_dotenv_file(path: Path) -> None:
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip("'").strip('"')
        if key and key not in os.environ:
            os.environ[key] = value


def ftp_credentials() -> tuple[str, str, str]:
    load_dotenv_file(ENV_FILE)
    host = os.environ.get("FTP_HOST", "test.webmydrive.com")
    user = os.environ.get("FTP_USER", "").strip()
    password = os.environ.get("FTP_PASS", "").strip()
    if not user or not password:
        print(
            "Missing FTP credentials.\n"
            f"  Set FTP_USER and FTP_PASS in the environment, or create {ENV_FILE.name}\n"
            "  (see .env.deploy.example).",
            file=sys.stderr,
        )
        raise SystemExit(1)
    return host, user, password


def ensure_dirs(ftp: ftplib.FTP, remote_path: str) -> None:
    parts = remote_path.strip("/").split("/")
    path = ""
    for part in parts[:-1]:
        path = f"{path}/{part}" if path else part
        try:
            ftp.mkd(path)
        except ftplib.error_perm:
            pass


def upload_file(ftp: ftplib.FTP, local_path: str, remote_path: str) -> None:
    if not os.path.isfile(local_path):
        raise FileNotFoundError(local_path)
    ensure_dirs(ftp, remote_path)
    print(f"  {local_path} -> {remote_path}")
    with open(local_path, "rb") as f:
        ftp.storbinary(f"STOR {remote_path}", f)


def deploy_backend(ftp: ftplib.FTP) -> None:
    print("\n--- Backend ---")
    for path in BACKEND_FILES:
        upload_file(ftp, path, f"public_html/{path}")


def deploy_frontend(ftp: ftplib.FTP) -> None:
    print("\n--- Frontend ---")
    if not os.path.isdir("dist"):
        raise RuntimeError("dist/ missing — run npm run build first")

    upload_file(ftp, "dist/index.html", "public_html/index.html")

    assets_dir = "dist/assets"
    if os.path.isdir(assets_dir):
        for fname in os.listdir(assets_dir):
            local = os.path.join(assets_dir, fname)
            if os.path.isfile(local):
                upload_file(ftp, local, f"public_html/assets/{fname}")


def main() -> int:
    os.chdir(ROOT)
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    host, user, password = ftp_credentials()

    ftp = ftplib.FTP(host)
    ftp.login(user, password)
    print(f"Connected to {host} as {user}")

    try:
        if mode in ("all", "backend"):
            deploy_backend(ftp)
        if mode in ("all", "frontend"):
            deploy_frontend(ftp)
    finally:
        ftp.quit()

    print("\nDeploy complete → https://test.webmydrive.com")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
