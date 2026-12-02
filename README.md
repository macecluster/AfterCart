# AfterCart

Everything after you buy. In one place.

AfterCart organizes consumer purchases, deliveries, returns, refunds and warranty records. The Phase 1 foundation supports English and German and runs locally with synthetic data.

## Start locally

Use Node.js 24 and npm. Open one terminal for the API and another for the web app.

```sh
npm ci
npm run dev:api
```

```sh
npm run dev
```

Open [the homepage](http://localhost:5173) or [the demo dashboard](http://localhost:5173/app/overview?demo=1). Choose full, sparse or empty data in the workspace. The demo and local account workspaces use separate API endpoints.

To exercise local authentication, sign up using a synthetic email and a password of at least 12 characters. In the interactive API terminal, enter `mailbox synthetic@example.test` with that email to retrieve verification or password reset codes. Verify the email in the web form, then sign in. Sessions and verification codes reset when the API restarts. Accounts also reset unless optional SQLite storage is enabled. Auth requests accept the configured loopback development origins on ports 5173, 5174 and 3000.

Run `npm run dev:admin` for the separate [administration app](http://localhost:5174). From the API terminal, grant a verified synthetic account the local administrator role with `grant-admin synthetic@example.test`. Use the same hostname for the web and admin apps so the local session cookie is available. Regular accounts receive a denial from the API.

## Architecture

- `apps/web` contains the responsive React PWA, public pages, onboarding and consumer workspace. The service worker serves a bilingual offline page and does not cache private API responses.
- `apps/admin` contains a separate React administration shell. Administrative modules are placeholders behind the API role check.
- `apps/api` uses standard Request and Response APIs in a Workers-compatible handler. The Node runner adds opt-in local accounts and a tenant-scoped empty workspace store. The Worker entry point has no production auth or private storage bindings.
- `packages/domain` contains typed records, deterministic synthetic email template parsing and order projection, deadline calculation, and refund allocation and matching.
- `packages/ui` and `packages/i18n` share styling, components and localization utilities. Domain code can be reused by native clients.
- `fixtures` contains synthetic purchase, delivery, return, refund and warranty evidence. Policy records are demo inputs and have no authority over real purchases.
- `migrations/0001_foundation.sql` defines the initial SQLite/D1-compatible schema with tenant-qualified foreign keys and idempotency constraints. It is tested in SQLite and is currently separate from the local in-memory API.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:ui
```

Browser tests start the API and both UI servers on ports 8787, 5173 and 5174. Set `AFTERCART_CHROMIUM` to an installed Chromium binary if needed. Screenshots are written to `artifacts/` and uploaded by CI. The tests cover the overview at 390px and 1440px in both themes and across all three demo states, as well as navigation, filtering, onboarding, automatic accessibility checks and admin denial.

## Integration status

Phase 2 begins with a local forwarding simulation. Sign in locally with a verified synthetic account and open **Connections**. Create a test address, choose a sample message, and simulate delivery. Try the shipping confirmation before the order confirmation to see it enter review and then match automatically. Repeat a message to test replay handling. Shipment and retailer-issued refund evidence appears on the order and refund screens. Use **Revoke address** to invalidate the alias and **Dismiss** to remove a review entry. Eligible messages also offer **Correct**. A saved correction creates a purchase with an explicit manual source.

The simulation uses reserved `.invalid` addresses and built-in samples. By default the inbox resets with the local API. To keep synthetic accounts and forwarding records between restarts, stop the local API and run it with a private SQLite file.

```sh
mkdir -p -m 700 .aftercart-local
AFTERCART_LOCAL_DB=.aftercart-local/development.sqlite npm run dev:api
```

Use one API process per database file. Sign in again after restart. The database retains password hashes, account metadata, forwarding aliases, fingerprints and normalized records. Raw messages, sessions and verification challenges are excluded. The fallback extractor is a typed extension point with an output validator, and current callers use deterministic sample parsing. Live email, production storage and external AI remain pending.

Live forwarding requires an independently approved AfterCart sender/receiver domain and inbound provider, provider-signed webhook verification, durable tenant-scoped deduplication and retention controls. Graph needs an AfterCart application registration and delegated Mail.Read review. Gmail needs an AfterCart OAuth application and the applicable Google verification and assessment. Consumer carrier, OpenAI, Resend, banking and Stripe adapters require independently approved AfterCart credentials and terms before activation. Production identity, persistence, legal documents, export/deletion and deployment remain launch gates.

See the [master blueprint](docs/MASTER-BLUEPRINT.md) for product direction and the [API blueprint](architecture/API-SPECIFICATION.md) for future interfaces.
