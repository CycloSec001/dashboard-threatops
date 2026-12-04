# ThreatOps dashboard

This is the React ThreatOps UI, separate from `compliance_platform/`. See the workspace [frontend engineering guide](../docs/audiences/frontend.md) and [backend/frontend alignment reference](BACKEND_FRONTEND_ALIGNMENT.md).

## Current build status

Next.js is the supported runtime: `dev`, `build`, `start`, and `preview` all use Next.js. The Vite configuration and `index.html` are legacy and are not used by these scripts.

The browser uses same-origin API routes, which proxy requests to `BACKEND_URL` from the Next.js server. Set `BACKEND_URL` to an address reachable from that server; do not set browser-facing `NEXT_PUBLIC_API_BASE_URL` to a loopback address in hosted deployments. For local development, start the API gateway on port 8010 before signing in.

Realtime uses the authenticated `WS /api/v1/realtime` endpoint. The browser defaults to the current origin; if the frontend ingress does not forward WebSocket upgrades to the Engines gateway, set `NEXT_PUBLIC_REALTIME_URL` to the gateway's `ws://` or `wss://` endpoint and configure that ingress path. Realtime messages only invalidate resources; data is refetched through the authenticated HTTP API.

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
