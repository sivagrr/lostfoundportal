# Mini Lost & Found Portal

A Django REST API and Next.js frontend for reporting, browsing, searching, and resolving lost or found items.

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

## Matching

For a Found report, the app suggests open Lost reports when they share a title word of at least three characters or have the same location. These are possible matches, not confirmed matches.

## Database

Run `python manage.py migrate` to create the local SQLite database. Migration files are included in the repository.