# API v1
Authenticated tenant-scoped JSON, cursor pagination, ISO dates, integer minor units, structured errors, idempotency keys on mutations.
GET /v1/overview; GET /v1/orders; GET /v1/orders/:id; PATCH /v1/orders/:id; GET /v1/shipments; GET /v1/returns; POST /v1/returns; GET /v1/refunds; POST /v1/refunds/:id/allocations; GET /v1/policies; GET /v1/deadlines; GET /v1/documents; POST /v1/imports; GET /v1/imports/:id; GET /v1/connections; POST /v1/connections/:provider/authorize; GET /v1/oauth/:provider/callback; DELETE /v1/connections/:id; POST /v1/support/drafts; GET /v1/export; DELETE /v1/account.
Inbound email and carrier webhooks authenticated separately; validate signatures, replay protection. Admin policy draft/review/publish endpoints require admin role and audit. No automatic external sending or return initiation without explicit user approval.

## Phase 1 implementation

The local API exposes health, synthetic demo retrieval, local email/password session endpoints, and authenticated overview, order detail, shipment, return and refund reads. The admin endpoint requires the platform admin role. Local auth uses an interactive terminal mailbox and in-memory sessions. Payment allocations, imports, exports and other mutations above are planned.


## Phase 2 local forwarding

`GET /v1/forwarding` reads the verified session workspace’s address and review queue. `POST /v1/forwarding` accepts local-origin JSON actions `create`, `revoke`, `simulate` with a fixture name, `dismiss` with a review ID, and `correct` with a review ID and validated purchase fields. The browser cannot provide trust metadata. The local API projects only matched events into authenticated order, shipment and refund reads. A refund email alone never supplies received-payment evidence.
