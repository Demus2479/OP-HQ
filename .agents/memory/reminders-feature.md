---
name: Reminders Feature
description: How reminders are stored, exposed, and displayed across the app.
---

## Schema
`reminders` table: `id, item_id (nullable FK), title, due_at (timestamptz), notes, completed (bool), created_by, created_at`

## API routes (no codegen — use direct fetch in frontend)
- GET `/api/reminders` — all reminders; supports `?itemId=N` and `?pending=true`
- GET `/api/items/:id/reminders` — item-scoped reminders
- POST `/api/reminders` — `{ itemId?, title, dueAt, notes?, createdBy? }`
- PATCH `/api/reminders/:id` — `{ completed?, title?, dueAt?, notes? }`
- DELETE `/api/reminders/:id` — 204

## Calendar integration
`GET /api/calendar-entries` now UNIONs reminders (incomplete only) as pseudo-events:
- id prefixed with `"r"` (e.g., `"r42"`) to distinguish from real calendar entries
- color `#7c3aed` (purple), title prefixed with 🔔
- `is_reminder: true` column added to both halves of UNION

**Why:** avoids touching calendar frontend — reminders appear automatically as single-day purple bars.

## Notifications
`GET /api/notifications` now uses `Promise.allSettled` (was crashing on missing `annual_leave`/`important_dates` tables).
Reminders due within the next 1 hour or overdue+incomplete appear as `warning`/`urgent` notifications linking to `/reminders`.

## Frontend
- `/reminders` page — groups by Overdue / Today / Upcoming / Completed; standalone "Add Reminder" dialog
- Item drawer "Reminders" tab — inline create form (title pre-filled from item title), list with check-off and delete
- Sidebar nav: Bell icon between Calendar and Invoices
