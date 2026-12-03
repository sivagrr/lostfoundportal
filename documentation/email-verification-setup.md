# Email verification setup

The portal creates inactive accounts, emails a single-use link that expires after 24 hours, and activates an account when the link is opened. The login page can request another link after a one-minute cooldown.

## Local SMTP setup

1. Set up an SMTP sender. For Gmail, turn on 2-Step Verification and create an app password. Use that app password rather than your normal account password.
2. For the configured `sagaresiac@gmail.com` sender, run `.\\.venv\\Scripts\\python.exe configure_gmail.py` from `backend`. Enter the app password at the hidden prompt. The script saves it in `backend/.env.local`, which is ignored by Git. The app password must belong to this same Google account. Spaces displayed between groups of characters are removed automatically. For another SMTP provider, use `backend/.env.example` as a template instead.
3. Restart the Django server so it reads the new settings. From the `backend` directory, run `.\\.venv\\Scripts\\python.exe manage.py runserver` in PowerShell, or use the active virtual environment's `python manage.py runserver`.
4. Sign up with an email address you can access. Open the message's verification link, then log in.
5. For an account created earlier, enter its username on the login page and click **Resend verification link**. Check the inbox and spam folder. A new link can be requested one minute after the previous one.

Without `SMTP_HOST`, Django prints verification links in its server terminal for local testing. The UI reports which mode is active. If SMTP rejects a message, signup returns an error and does not leave a new inactive account behind.

For another SMTP provider, replace the host, port, TLS or SSL setting, username, password, and sender address with values supplied by that provider. Set `FRONTEND_BASE_URL` to the public site origin when deploying.
