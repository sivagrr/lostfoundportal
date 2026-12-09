# Mini Lost & Found Portal

A Django REST API and Next.js frontend for reporting, browsing, searching, and resolving lost or found items. Reports, uploads, accounts, flags, and blog posts are stored by Django.

## Tech stack

- Django, Django REST Framework, SQLite
- Next.js, React, TypeScript

## Run the backend

Open a terminal in `backend`:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

API: http://127.0.0.1:8000/api/items/

## Run the frontend

Open a second terminal in `frontend`:

```powershell
npm install
npm run dev
```

App: http://localhost:3000/

Keep both servers running.

## Local data

`/api/items/` now uses Django and the local SQLite database. Signed-in, verified users can report items and upload one photo. Owners can edit, resolve, or delete their reports. Staff can review flags and manage reports in Django admin. `/api/local-items/` remains as a compatibility alias.

Existing local reports remain available. Reports stored only in Blog API Service cannot be recovered while that service returns a payment error. Its old proxy code and historical records remain in the repository, but live requests no longer depend on it.

Staff can create and publish blog posts at `/blog/manage` in the frontend or in Django admin. The frontend editor supports drafts, publishing, unpublishing, images, and deletion. Published posts appear at `/blog`; their data is served by `/api/blog/posts/` and `/api/blog/posts/{slug}/`.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/items/` | List reports |
| POST | `/api/items/` | Create a report |
| GET | `/api/items/{id}/` | View a report |
| PATCH | `/api/items/{id}/` | Update or resolve a report |
| DELETE | `/api/items/{id}/` | Delete a report |
| GET | `/api/items/{id}/matches/` | Suggest opposite-type matches for a Lost or Found item |

Use `?category=lost` or `?category=found` to filter. Use `?search=word` to search title and location.
Use `?item_type=bags` (or `books`, `tools`, `pencil`, `pen`, `clothes`, `keys`, `watches`, `others`) to filter by item hashtag. Choose one hashtag when creating a report. Earlier reports assigned `other` are moved to `others` by the migration.

## Matching

The app suggests open reports of the opposite type when they share a title word of at least three characters, have the same location, or share the same item hashtag (except `others`). These are possible matches, not confirmed matches.

## Database

Run `python manage.py migrate` to create the local SQLite database. Migration files are included in the repository.

## Cloudflare preparation

The Next.js site is configured for Cloudflare Workers with vinext. `frontend/cloudflare.config.ts` names the Worker. Build it with `npm run build:vinext`. The browser calls `/api/` on the same site; the Worker forwards those requests to Django so sessions work without third-party cookies.

Deployment is waiting for a public Django host. Before publishing the Worker, set `DJANGO_BACKEND_URL` to that host's HTTPS origin as a Worker runtime variable. Set `DJANGO_CSRF_TRUSTED_ORIGINS` and `FRONTEND_BASE_URL` on Django to the Cloudflare site origin. Production Django requires PostgreSQL through `DATABASE_URL`, a new `DJANGO_SECRET_KEY`, and persistent image storage through `R2_BUCKET_NAME`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_PUBLIC_DOMAIN`.

For a temporary Render preview, connect this repository as a Blueprint using `render.yaml`. It creates a free Django web service and a free PostgreSQL database. In Render's environment settings, set `DJANGO_CSRF_TRUSTED_ORIGINS` and `FRONTEND_BASE_URL` to the final Cloudflare site origin. The free database expires after 30 days. Uploaded photos on the free web service disappear when it sleeps, restarts, or redeploys; do not use this preview for real reports. Replace `DJANGO_EPHEMERAL_MEDIA=true` with R2 settings before accepting real uploads.

The local SQLite database and uploaded files are not automatically transferred to a future host. Configure SMTP for public email verification; without it, links print only to server logs.
