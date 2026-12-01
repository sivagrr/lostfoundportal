# Mini Lost & Found Portal

A Django REST API and Next.js frontend for reporting, browsing, searching, and resolving lost or found items. The portal uses the Blog API Service custom model; older SQLite reports remain accessible through a separate local API.

## Tech stack

- Django, Django REST Framework, Blog API Service, SQLite for older local reports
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

## Use Blog API Service

The `LostFoundItem` custom model in the `lost-found-item` project needs these fields: `title`, `description`, `category`, `item_type`, `location`, `contact_email`, and `is_resolved`. The custom model API is at `https://api.blogapiservice.com/api/v1/custom/lost-found-item/lostfounditem/`.

In Blog API Service, set this model's **Create** and **Update** access to Public if visitors should be able to report and resolve items without signing in. Keep the project API key private. In the backend terminal, set it for that session before starting Django:

```powershell
$env:BLOG_API_KEY = "paste-your-project-api-key-here"
python manage.py runserver
```

With `BLOG_API_KEY` set, Django forwards `/api/items/` requests to Blog API Service and keeps the key out of the frontend. You can instead save the key in `backend/.blog-api-key` (this file is ignored by Git). Without either source, `/api/items/` returns an error instead of silently writing to SQLite. The existing SQLite reports are available at `/api/local-items/`; they are not automatically transferred to Blog API Service. The custom model list API is paginated; the portal reads up to 5,000 reports.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/items/` | List reports |
| POST | `/api/items/` | Create a report |
| GET | `/api/items/{id}/` | View a report |
| PATCH | `/api/items/{id}/` | Update or resolve a report |
| DELETE | `/api/items/{id}/` | Delete a report |
| GET | `/api/items/{id}/matches/` | Suggest Lost items for a Found item |

Use `?category=lost` or `?category=found` to filter. Use `?search=word` to search title and location.
Use `?item_type=bags` (or `books`, `tools`, `pencil`, `pen`, `clothes`, `keys`, `watches`, `others`) to filter by item hashtag. Choose one hashtag when creating a report. Earlier reports assigned `other` are moved to `others` by the migration.

## Matching

For a Found report, the app suggests open Lost reports when they share a title word of at least three characters, have the same location, or share the same item hashtag (except `others`). These are possible matches, not confirmed matches.

## Database

Run `python manage.py migrate` to create the local SQLite database. Migration files are included in the repository.
