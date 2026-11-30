# ThreatOps dashboard

This is the React ThreatOps UI, separate from `compliance_platform/`. See the workspace [frontend engineering guide](../docs/audiences/frontend.md) and [backend/frontend alignment reference](BACKEND_FRONTEND_ALIGNMENT.md).

## Current build status

This folder contains a Vite configuration and `index.html`, while `package.json` scripts invoke Next.js for `dev` and `build`, and Vite for `preview`. `next.config.mjs` also exists. Resolve this mismatch and designate the supported runtime before standardizing local commands or production deployment. Do not assume `bun run build` or `bun run dev` validates the Vite app.

Once the frontend owner selects the intended toolchain, update the package scripts and CI together, then verify install, lint, build, preview/start, health, proxy, and backend integration from a clean checkout.

## Implementation map

- `src/views/`: dashboard and domain views.
- `src/api/`: authenticated HTTP API client, endpoint modules, and realtime client.
- `src/adapters/`: API response to UI data mapping.
- `src/app/`: route shell and API/auth/health proxy handlers.
- `src/components/`: reusable page states, layout, and UI.

## Backend integration and safety

Use the shared `src/api/client.js` boundary and adapters. Tenant context and authorization are server-owned; do not construct tenant scope from browser-controlled values. Render empty, permission-denied, unavailable, and error states distinctly; do not fill backend failures with synthetic security data.

The current source includes a WebSocket client for tenant-scoped invalidation messages. Use authenticated HTTP calls to refetch resource data. Confirm WebSocket authentication, proxy upgrades, Redis Pub/Sub, and multi-tenant isolation in deployment tests; code presence is not end-to-end verification.

## Readiness

The workspace contains a dated pipeline report and an AWS proposal; neither is a frontend release approval. Production release requires a selected build toolchain, real tenant-scoped data integration, auth/contract/error-state tests, secure public configuration, and an owned deployment/rollback process.
