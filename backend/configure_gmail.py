"""Set the Gmail app password locally without displaying or committing it."""

from getpass import getpass
from pathlib import Path

from dotenv import set_key


EMAIL = "sagaresiac@gmail.com"
ENV_FILE = Path(__file__).resolve().parent / ".env.local"


def main():
    print(f"Configure Gmail SMTP for {EMAIL}.")
    print("Create an app password for this same Google account first.")
    password = "".join(getpass("Gmail app password (input hidden): ").split())
    if len(password) != 16:
        raise SystemExit("A Gmail app password should contain 16 characters. No settings were changed.")

    values = {
        "SMTP_PASSWORD": password,
        "SMTP_USERNAME": EMAIL,
        "SMTP_FROM_EMAIL": f"Lost & Found <{EMAIL}>",
        "SMTP_PORT": "587",
        "SMTP_USE_TLS": "true",
        "SMTP_USE_SSL": "false",
        "FRONTEND_BASE_URL": "http://localhost:3000",
        "SMTP_HOST": "smtp.gmail.com",
    }
    for key, value in values.items():
        set_key(str(ENV_FILE), key, value)
    print("SMTP settings saved to the Git-ignored backend/.env.local. Restart Django, then request a verification link.")


if __name__ == "__main__":
    main()
