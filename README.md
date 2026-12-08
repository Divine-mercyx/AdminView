# NOLT LMS Admin

A React + TypeScript admin interface prototype for reviewing customer requests (investments and loans), managing staff and system settings, and auditing activity. Data is mocked in the browser; there is no backend in this repository.

## Roles and screens

| Screen | Who can open it |
| --- | --- |
| Dashboard, review queue | All signed-in staff |
| Investments | Everyone except the Credit team |
| Loans | All signed-in staff |
| Settings, Users, Security logs, Form builder | Super Admin only |

Role checks are enforced in `App.tsx` (`renderContent`). The app also shows an "access restricted" screen when a role lacks permission.

## Run locally

Requires Node.js 20 or newer.

```bash
npm ci
npm run dev        # http://localhost:3000
npm run typecheck  # TypeScript, no emit
npm run build      # production build into dist/
```

## Configuration

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
| --- | --- |
| `VITE_INSIGHTS_ENDPOINT` | Optional backend URL that returns the dashboard summary. Without it the AI insights card says it is not configured. |

Only put public values in `VITE_` variables: they are shipped to every browser. Never put an AI provider key there.

## Project layout

- `App.tsx` - application shell, navigation and role checks
- `components/` - one file per screen or widget
- `services/` - calls to external services
- `utils/` - helpers such as CSV export
- `types.ts` - shared types

More design notes live in `architecture.md` and `processflow.md`.
