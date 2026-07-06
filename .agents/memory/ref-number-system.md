---
name: Ref Number System
description: How auto-generated ref numbers work for enquiries, quotes, and live projects
---

# Ref Number System

## Format
- Enquiries: `ENQ-YYMM-NNN` (e.g. ENQ-2507-001)
- Quotes: `QTE-YYMM-NNN`
- Live Projects: `PRJ-YYMM-NNN`

## How it works
- `ref_number` TEXT UNIQUE column on `items` table
- Generated server-side in `POST /api/items` by looking up stage boardType, counting existing refs with same prefix+month pattern, incrementing
- Public enquiry form (`public.ts`) also generates ENQ- ref inline
- Quote signing route (`quotes.ts`) generates PRJ- ref for the new live project item, and excludes the source `refNumber` from the spread to avoid UNIQUE violation
- Live project notes include: `Project ref: PRJ-... | Enquiry ref: ENQ-...`

## Frontend
- `refNumber` added to `BUILTIN_COL_CONFIG` in `project-table.tsx`
- Shown first in all boards: "Enquiry No." / "Quote No." / "Project No."
- Rendered as read-only monospaced badge (`font-mono bg-slate-100`)
- Shown in item drawer header as small grey badge above title
- Old items (before this feature) show "—"

**Why:** Users need stable human-readable refs to track work across enquiry→quote→project lifecycle.
