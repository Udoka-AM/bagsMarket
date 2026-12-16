# Details

> ## ⛔ Project closed — 16 December 2026
>
> Development stopped here. Not because the build went wrong — the code is
> sound and CI was green on the final commit — but because the market it targets
> turned out not to be there.
>
> **Why.** Bags earned about **$120,000 in fees over the trailing 30 days**,
> ranking **#18 of 261 launchpads** tracked by DefiLlama and holding **0.18% of
> the category**. pump.fun holds 52.1% at $34.4M. Bags' November 2026 fees were
> **1.4% of its own August 2025 peak**, against 25.6% for pump.fun over the same
> stretch — and a launchpad called Montra, which barely existed months earlier,
> earned 44× Bags' fees in the same window. So this is not a memecoin-cycle
> downturn that a better tool could ride out; the category is healthy and new
> entrants are winning. It is a Bags-specific collapse in distribution, which no
> third-party analytics or tooling layer can fix.
>
> A market-intelligence product needs a market with activity to read. At 0.18%
> share there is not enough signal to be intelligent about, and no plausible
> revenue on the other side of it.
>
> **What was considered and rejected.** A pivot to a treasury / fee-routing
> layer on top of Bags' fee-share primitive — their genuinely best tech. Killed
> by the same arithmetic: capturing a tenth of every fee stream on the entire
> protocol would be roughly $12K/month. The same product built
> launchpad-agnostic, against pump.fun and newer entrants, remains viable — but
> that is a different project and shares almost no code with this one beyond
> the claim lifecycle.
>
> **What is worth keeping.** The claim lifecycle in `apps/api/src/bags/` and the
> `BagsPort` interface are the reusable parts; the port boundary was written so
> the SDK's Meteora types never spread, which also means it ports cleanly to
> another launchpad. The ES256 JWKS verification, the fail-closed CORS, the
> BullMQ durable-row-before-queue pattern, and the lockfile discipline in
> `scripts/lock-*.sh` are all transferable and were each learned the hard way —
> see Traps below before repeating any of them elsewhere.
>
> **What this is not.** Nothing here is blocked, broken, or half-migrated. The
> outstanding items in the Outstanding section are genuinely unstarted, not
> abandoned mid-flight.
>
> **Running the tests.** Both suites are integration suites and need a database:
> `npm test` fails fast with `TEST_DATABASE_URL is not set` on a cold checkout.
> The sequence is `docker compose up -d postgres`, then `TEST_DATABASE_URL`
> pointing at `localhost:54322` (see `packages/db/README.md`), then `npm test`.
> This was *not* re-verified on 16 Dec 2026 — Docker was not running on the
> machine and the project was being closed, so the last known-green run is CI on
> commit `cd54f9b`. Treat "56 tests pass" as true as of that commit, not as of
> today.
>
> See **Loose ends at close** at the bottom of this file for the actions that
> still need a human.

Working context for bagsMarkets: what exists, why it was built that way, and the
traps that have already caught us once. Written so a new session — or a new
engineer — can pick this up without re-deriving anything.

For the phased plan see [docs/build-plan.md](docs/build-plan.md). For decisions
with their trade-offs see [docs/architecture.md](docs/architecture.md).

---

## Where things stand

| Phase | Status |
| --- | --- |
| 0 — Foundation | complete |
| 1 — Product shell | complete |
| 2 — Core data model | complete (seed landed in Phase 3) |
| 3 — Bags and Solana | auth, Bags reads, and balances done; transactions outstanding |
| 4 — Market intelligence | GitHub developer signals and watchlists done; market feeds (DexScreener/Birdeye) and trend detection outstanding |
| 6 — Automation and ops | job runtime, retries, dead-letter, recurring schedule done; observability and audit logging outstanding |
| 7 — Hardening | rate limiting, CORS fail-closed, startup guards, runbook, CAPTCHA done; web smoke test outstanding |

**Live infrastructure:** Supabase project `pmfcbbkjxlkggaixpkth` (us-east-1),
GitHub `el-uno/bagsMarket`, CI green on `main`.

**Repo location:** `~/dev/bagsMarkets`. This matters — see *iCloud* below.

---

## Shape of the system

```
browser ──wallet sign-in──> Supabase Auth
   │                             │
   │ session cookie              │ JWKS
   ▼                             ▼
Next.js server components ──> NestJS API ──> Supabase Postgres (Drizzle)
                                   ├──────> Bags SDK
                                   └──────> Helius RPC
```

The browser touches Supabase for **authentication only**. Every read and write
of application data goes through the API. `packages/db` is server-side only;
`packages/types` holds the wire contracts and is safe for the browser.

### Layout

| Path | Contents |
| --- | --- |
| `src/` | Next.js web app |
| `apps/api/` | NestJS service |
| `packages/db/` | Drizzle schema, migrations, seed |
| `packages/types/` | API contracts, dependency-free |

---

## Endpoints

| Route | Auth | Returns |
| --- | --- | --- |
| `GET /health` | public | liveness |
| `GET /me` | required | profile + wallets; **creates both on first call** |
| `GET /launches` | required | caller's launches |
| `GET /positions` | required | Bags claimable fee positions + `source` |
| `GET /balances` | required | SOL balance per owned wallet |
| `GET /jobs` | required | caller's jobs plus system-owned ones |
| `POST /jobs/reconcile-claims` | required | queues a reconciliation pass |
| `GET /signals` | required | latest reading per watched repository |
| `GET /watchlist` | required | caller's watchlist |
| `POST /watchlist` | required | follow a repository |
| `DELETE /watchlist/:id` | required | unfollow |
| `GET /claims` | required | caller's claims |
| `POST /claims` | required | starts a claim, returns unsigned transactions |
| `POST /claims/:id/signature` | required | records the signature the wallet produced |

Every authenticated endpoint resolves the wallet from **our own records**, never
from the request. A caller cannot ask for data belonging to an address they have
not proven ownership of.

---

## Decisions worth not re-litigating

### Tokens are verified against JWKS, not the JWT secret

Supabase signs access tokens with rotating asymmetric keys (**ES256**) published
at `/auth/v1/.well-known/jwks.json`. `SUPABASE_JWT_SECRET` is the legacy
symmetric secret and does **not** verify them — reaching for it is the obvious
wrong turn. The API checks issuer *and* the `authenticated` audience.

**The audience check is load-bearing.** Supabase's anon and service-role keys are
valid JWTs from the same issuer, and service-role bypasses RLS. Without that
check either would be accepted as a user session. There is a test for it, and it
has been confirmed to fail when the check is removed.

### Profiles are created on first authenticated request

Supabase creates `auth.users` at sign-in and knows nothing about our `profiles`
table. Rather than a trigger on a table we do not own, `GET /me` inserts the
profile and the signing wallet, with `ON CONFLICT DO NOTHING` for the burst of
requests a client fires right after sign-in.

The `(app)` layout calls `/me` on every authenticated page load, so **no route
into the app can leave a user without a profile**. This is not incidental — the
first version shipped without that call and sign-in silently produced no profile.

### Ownership is enforced twice

Every domain row carries `profile_id`.

1. **The API filters by the authenticated profile.** This is the control that
   must be correct.
2. **RLS policies are the backstop** for anything reaching the database another
   way.

The API connects with a privileged role and **bypasses RLS entirely**, so a
missing `where profile_id = …` is not caught by the database. RLS protects
against a leaked anon key or a future direct-from-browser query, not against our
own bugs.

`jobs` deliberately has no RLS policy: rows can be system-owned
(`profile_id IS NULL`), and RLS-enabled-with-no-policy denies all access to
unprivileged roles. Supabase's linter flags this forever; it is correct.

### Amounts are strings, everywhere

Lamports and token amounts are u64 and exceed `Number.MAX_SAFE_INTEGER`. They are
`numeric(40,0)` in Postgres, strings on the wire, and formatted via `BigInt`.

The Bags SDK types lamports as a JS `number`, so anything above ~9.007e15 has
**already** lost precision before it reaches us. We convert at the boundary to
avoid compounding it.

### `lamports: null` ≠ `"0"`

A null balance means *we could not find out*. Zero means *the wallet is empty*.
Showing an empty wallet to someone who has funds is worse than showing nothing,
so the two stay distinct through the API and the UI. There is a test for it.

### Bags sits behind a port

`@bagsfm/bags-sdk` takes the API key as a **required constructor argument** —
without one there is nothing to inject at all. So the SDK lives behind a
`BagsPort` interface with two adapters chosen at startup:

| Condition | Adapter | `source` |
| --- | --- | --- |
| `BAGS_API_KEY` **and** `HELIUS_RPC_URL` set | live SDK | `"bags"` |
| either missing | fixture | `"fixture"` |

Every response carries `source`, and the dashboard shows a banner when it is
`"fixture"`. **Invented numbers must never read as real ones.**

### There is no "list my launches" in the Bags SDK

Checked every service. The wallet-centric read is
`fee.getAllClaimablePositions(wallet)` — *fee positions, not launches*. The
`launches` table therefore cannot be filled by asking Bags what a user owns; it
needs a different source (the creation flow, or indexing by mint). `/launches`
currently reads only our own table.

### The API never signs and never broadcasts

`POST /claims` hands **unsigned** transactions to the browser; the user's wallet
signs and sends them, and the signature comes back to `POST
/claims/:id/signature`. Private keys never leave the wallet, and the API never
holds authority to move funds.

The claim row is written **before** the transactions go out, so an abandoned
claim still leaves a trace. Recording only on success would lose exactly the
attempts worth seeing — the ones that failed partway.

Two guards, both mutation-tested:

- **One pending claim per mint.** Without it a double-click produces two rows
  racing to record the same on-chain event.
- **A claim id is not a capability.** Writes are scoped to the caller, so holding
  someone else's claim id is not enough to write to it.

`claims.tx_signature` is unique, so replaying a signature is rejected by the
database rather than quietly recording one event twice.

### `claims.launch_id` is nullable

The schema originally assumed every claim belonged to a launch we knew about.
Bags reports claimable fees **per mint**, and we only have launch rows for
launches created here — so most claims have no launch to point at. Migration
`0004` drops the NOT NULL rather than inventing a placeholder launch.

### Balance caching is in-memory, not Redis

The dashboard is force-dynamic, so every load would otherwise hit Helius, which
bills per request. A 15-second in-process cache removes almost all of that at no
cost in dependencies.

**Its limit is real:** per-process and lost on restart, so it stops helping the
moment the API runs more than one instance. That is when it becomes Redis —
already in `docker-compose.yml` for the purpose.

---

## Traps

### Two DNS traps on this machine

The Supabase **pooler hostname** intermittently fails `getaddrinfo` while
`dns.resolve4` returns it fine — the same split that made the IPv6 direct host
unusable. The Postgres driver uses `getaddrinfo`, so migrations fail with
ENOTFOUND even though the host is healthy.

Workaround that keeps Drizzle as the single migration authority: run the
programmatic migrator inside a container, which has its own resolver.

```bash
docker run --rm --dns 8.8.8.8 -v "$PWD":/repo -w /repo \
  -e DIRECT_URL="$DIRECT_URL" node:24-slim node migrate-in-container.mjs
```

Separately, `api.dexscreener.com` does not resolve from the sandbox this project
is developed in, which is why market-price ingestion is not built yet: it could
be written but never verified.

### iCloud will corrupt `node_modules`

The repo used to live in `~/Documents`, which iCloud syncs
(`CloudDocs/Documents` is a symlink straight to it). iCloud duplicated files
inside `node_modules` — **592 entries** like `@types/ws 3` — and deleted others
outright. Symptoms: `tsc` hanging forever, `Cannot find type definition file for
'ws 3'`, modules vanishing mid-run.

Deleting `node_modules` and running `npm ci` reproduced the **identical** 592
duplicates, which is what proved it was not install debris.

**Keep this repo out of `~/Documents` and `~/Desktop`.** `~/Downloads` is not
synced, but `~/dev` is the better home.

Every `tsconfig.json` now pins `types` explicitly rather than auto-including
everything under `node_modules/@types`. Good practice regardless, and it makes
compilation independent of stray entries.

### The lock file is platform-sensitive

npm records optional native binaries only for the platform that resolved them, so
a lock built on macOS can be missing what Linux CI needs — and it still works
locally, which is what makes it quiet. This broke CI twice: `@emnapi/*` (via
`@img/sharp-wasm32`, from Next) and `@rolldown/binding-linux-x64-gnu` (from
vitest).

`npm run lock:check` catches this locally — it runs first in CI too, so a pruned
lock gives a clear message rather than an `EUSAGE` dump. Run it before pushing
any dependency change.

A normal `npm install <pkg>` **preserves** the multi-platform entries, so routine
work is fine. When `lock:check` fails, or CI reports `Missing: … from lock file`
or `Cannot find native binding`:

```bash
npm run lock:refresh
```

Three details in that script each cost a failed CI run when missed: it uses
`node:24-slim` (glibc, not Alpine's musl), deletes the lock first (otherwise npm
keeps the pruned tree), and resolves in a temp directory with **no
`node_modules`** in scope (otherwise it prunes straight back to the host
platform).

Never fix it by deleting `package-lock.json` and running `npm install` on macOS —
that *is* the cause.

### Adding a table means editing two files

`drizzle-kit` does not generate extensions, triggers, or RLS. A new table needs a
policy added to the hand-written migration **and** an entry in
`migrations/meta/_journal.json`. A table with RLS left off is an open table.

### Never edit schema in the Supabase dashboard

Drizzle is the schema authority. Dashboard changes are invisible to it, and the
next `db:migrate` will disagree with the database.

### The API cannot run serverless

The BullMQ worker lives in the API process, so the API must be a long-lived
container — Railway, Fly, Render. On Vercel functions it would serve requests
happily and process no jobs at all, which is the kind of failure nobody notices
until claims stop settling.

`apps/api/Dockerfile` builds it. Node runs as PID 1 so SIGTERM reaches it
directly.

### Shutdown has to be explicit, twice over

`app.enableShutdownHooks()` is required or Nest never calls
`onApplicationShutdown` at all — the handlers existed for a while and had simply
never run.

Then each handler has to actually close something. An open Postgres pool or
Redis socket keeps the Node event loop alive, and BullMQ additionally holds a
*blocking* connection while waiting for work. Before this was fixed the
container ignored SIGTERM for 20 seconds and was SIGKILLed (exit 137), cutting
off whatever was mid-write. It now exits 0 in under a second.

### Signals are shared; watchlists are personal

`signal_snapshots` carries **no `profile_id`**. A public repository's star count
is the same fact for everyone, so storing it per follower would multiply both
rows and GitHub API calls by the number of people watching. Ingestion fetches per
*distinct* ref, not per watchlist entry.

Ownership lives on `watchlist_items`, and `listSignals` builds its result from
the caller's watchlist — so a user never sees a signal for something they do not
follow, even though the snapshot row has no owner. That mapping is the security
control, not the `inArray` filter beside it, which is only an optimisation. Both
facts are mutation-tested.

`signal_snapshots` therefore gets no RLS policy, for the same reason as `jobs`.

### A repo that cannot be read is skipped, not zeroed

`fetchRepository` returns null on a 404, a rename that will not resolve, or a
network error. Writing zeros instead would render as a project that died
overnight, and one dead repo would otherwise fail the whole ingestion run.

`metrics: null` on a signal means *nothing has been captured yet* — the same
distinction as `lamports: null` versus `"0"`.

### The claim lifecycle is closed

`claims.reconcile` runs on a BullMQ schedule (default every 5 minutes,
`RECONCILE_EVERY_MINUTES`). Without it a claim records its signature and nothing
ever looks at the chain again, so it stays `pending` forever.

`upsertJobScheduler` is idempotent on the scheduler id, so every API instance
converges on one schedule rather than N.

Scheduler-originated runs arrive with no `jobRowId`, because nothing called
`enqueue()` for them. The worker creates the durable row itself, so a scheduled
run is as visible on the Workflows page as a user-triggered one.

Verified unattended against live Redis: a run appeared on its own ~35s after
boot, system-owned (`profile_id IS NULL`), and reached `succeeded`.

### The claim button is disabled on fixture data

The fixture adapter returns a *structurally real* transaction — a zero-lamport
self-transfer — so serialisation and the browser's deserialisation are genuinely
exercised. Signing it would pay a network fee to move nothing, so the button is
disabled whenever `source` is `"fixture"`.

**Known limitation:** `claims` stores one signature, so a multi-transaction claim
records only the first, and reconciliation reflects that one. Every claim seen so
far is single-transaction.

### Redis is a queue, Postgres is the history

BullMQ owns scheduling, retries and backoff in Redis. The `jobs` table is the
durable record: it survives a Redis flush and is what the Workflows page reads.
Redis is deliberately disposable.

The row is written **before** the queue entry. A job that ran before its record
existed would have nothing to update; a row with no queue entry is merely a job
that never started — visible and recoverable.

`failed` and `dead` are different states on purpose. `failed` will be retried;
`dead` means the attempt budget is spent and nothing further happens without a
person. A queue that only says "failed" cannot tell you what still needs a human.

Verified against live Redis: a real job goes `queued → succeeded` in about two
seconds, and a job whose handler throws goes `failed/1 → failed/2 → dead/3` with
the error preserved and `finished_at` set only once it is genuinely dead.

**The worker runs in the API process.** A separate `apps/worker` is the right
shape and matters as soon as a job is slow enough to compete with request
handling, or the two need scaling apart. The seam is the handler map in
`jobs.worker.ts` — moving out means a new entrypoint, not a rewrite.

### Redis runs on port 63790, not 6379

`docker-compose.yml` maps it there deliberately. Port 6379 on this machine
belongs to **another project's Redis** (`arc-redis`), and `REDIS_URL` originally
pointed at it — bagsMarkets jobs would have been written into an unrelated
project's queue.

### The API test suite is hermetic

`NODE_ENV=test` makes `AppModule` ignore `.env` *files*, but ambient
`process.env` still reaches ConfigModule. The suite therefore deletes
`REDIS_URL`, `BAGS_API_KEY` and `HELIUS_RPC_URL` before booting the app.

Without that, a developer who sources `.env.local` and then runs the tests points
them at live Redis and the real Bags API — nine tests fail, and the failures look
like code bugs rather than a leaked environment. That happened once.

### Rate limiting keys on IP, not profile

Per-profile limits would be better — a shared NAT throttles unrelated users
together, and one account rotating addresses evades an IP limit. It is not
reachable here: the throttler runs as an `APP_GUARD`, and global guards execute
**before** route-level ones, so `AuthGuard` has not attached `req.user` yet.

Reading the token in the throttler without verifying it would be worse than
useless — `sub` would be attacker-controlled, so anyone could mint a fresh
bucket per request by editing it.

Defaults are 30 per 10s and 200 per 60s, both configurable by env.

The guard also emits a plain **`Retry-After`**. Named throttlers make the library
emit `Retry-After-burst` / `Retry-After-sustained`, which no standard client,
proxy, or SDK retry logic reads.

### Three conditions refuse to boot

Each exists because of a real mistake, and each fails at startup rather than in
production:

1. `CORS_ORIGINS` unset in production.
2. `CORS_ORIGINS` containing `localhost` in production — almost always a copied
   `.env` rather than an intent.
3. `NEXT_PUBLIC_SOLANA_CLUSTER` disagreeing with the network `HELIUS_RPC_URL`
   points at.

All three are verified by actually running the built API and confirming it
refuses to start.

### The advertised cluster must match the RPC

`NEXT_PUBLIC_SOLANA_CLUSTER` is what the UI shows; `HELIUS_RPC_URL` is where
transactions execute. These were mismatched — UI said `devnet`, RPC was
**mainnet** — which is cosmetic while everything is read-only and expensive once
funds move.

Both now say mainnet, and `BagsModule` **throws at startup** if they disagree
again. Failing to boot is the correct response: the alternative is signing real
transactions on a network the UI is not showing.

### Migrations connect through the pooler

The direct host `db.<ref>.supabase.co` is **IPv6-only**, and many resolvers —
including this Mac's and CI's — will not return AAAA records to `getaddrinfo`.

- `DIRECT_URL` → session pooler, port **5432** (supports DDL)
- `DATABASE_URL` → transaction pooler, port **6543** (why `prepare: false` exists)

### `auth.users` is not ours

Supabase owns it. `drizzle-kit` will emit `CREATE SCHEMA "auth"` in any migration
that first references it; those statements were removed by hand from `0000` and
the snapshot records the table as already present. If a future migration emits
auth DDL again, delete it before applying.

---

## Testing

```bash
docker compose up -d postgres
npm test
```

**32 tests, both against a real Postgres with the real migrations applied.**

- `packages/db` — 12 RLS policy tests. Verified to fail: disabling RLS on
  `launches` breaks five of them, including a cross-tenant delete that succeeds
  when RLS is off.
- `apps/api` — 20 integration tests booting the whole Nest app. Tokens are
  **real ES256, signed against a local JWKS**, not stubbed — that is what makes
  the wrong-audience case expressible. Verified to fail against three deliberate
  mutations (audience check, wallet recording, ownership filter).

`NODE_ENV=test` makes `AppModule` ignore `.env` files, so the suite cannot run
against the real Supabase project by accident.

**Known gap:** nothing covers the web app calling the API. That is exactly the
shape of the `/me` bug that shipped — endpoint correct, nothing invoking it.
Closing it needs a browser-level smoke test.

---

## Commands

```bash
npm run api:dev        # API on :4000 — must be running or (app) pages error
npm run dev            # web on :3000
npm test               # both suites (needs the postgres container)
npm run db:seed        # fixtures; safe to re-run
npm run db:migrate     # apply migrations (needs DIRECT_URL)
npm run lock:refresh   # only when CI fails on npm ci
```

Seed rows use deterministic ids in the `5eed…` range and the script deletes
exactly those before re-inserting, so it **cannot touch a row it did not
create** and three runs leave the same state as one.

---

## Outstanding

**hCaptcha is wired but needs a hostname.** The widget renders and gates the
sign-in button, but hCaptcha warns *"local host detected"* until `localhost` is
added to the site's allowed hostnames in the hCaptcha dashboard. Verification
will fail locally until it is.

Tokens are single-use and expire in roughly two minutes, so the widget resets on
every failed attempt — otherwise a second try fails on a spent token and the
error blames the wallet for a CAPTCHA problem. The **secret** lives only in the
Supabase dashboard; Supabase verifies the token server-side, so this repo has no
use for it and must never contain it.

**Before any public deployment.** Rate limiting, CORS fail-closed, and the
startup guards are done — see [docs/runbook.md](docs/runbook.md). **CAPTCHA is
not**, and it is the one that matters most: Web3 accounts carry no email or
phone, so signup is free to automate. It cannot be wired until CAPTCHA is
enabled in the Supabase dashboard, because the client needs the site key that
only exists then.

**Credentials to rotate.** The database password, Bags key, Helius key, and a
GitHub token all passed through a chat transcript in plain text. Nothing is
exposed — `.env.local` is gitignored and verified — but rotation is cheap.

**Stale iCloud copy.** A `bagsMarkets` folder may still exist in iCloud Drive from
before the move, holding source and a `.env.local` full of live keys. Worth
deleting.

**Unfinished work.** Launch creation and fee-sharing transactions are the rest of
Phase 3; claiming is built but **the real broadcast is unverified** — it needs a
wallet with an actual claimable position, which the signed-in wallet does not
have. SPL token balances are not read, only SOL. `/jobs` is not scoped to a
profile. No deployment exists.

---

## Loose ends at close

Recorded 16 December 2026. These need a human; none of them block reading or
running the code.

### 1. Two lockfiles now coexist

Commit `309b377` ("Add SocialModule with JSON helpers for RapidAPI responses",
clement <clementakhimien25@gmail.com>, 11 Sep 2026) was fast-forwarded into
`main` on 16 Dec 2026. It adds `apps/api/src/social/` — a RapidAPI client,
parsers, controller and service — and **a `bun.lock` of 2,620 lines** alongside
the existing `package-lock.json`.

**This does not break CI.** The workflow runs `npm run lock:check` then `npm ci`
and never reads `bun.lock`. The actual risk is narrower: `bun.lock` is committed
and not gitignored, so anyone who runs `bun install` resolves dependencies from
a file CI never validates, and the two will drift apart silently. That is a
confusion trap for the next person, not a live failure.

**Still open:** whether the SocialModule is wanted now the project is closed, and
whether `bun.lock` should be deleted or the repo should commit to bun. Nothing
forces the decision — it is recorded here so it is not mistaken for intent.

That commit also adds `RAPIDAPI_KEY` to `.env.example` — a fifth credential to
account for in the revocation list below, if it was ever populated locally.

### 2. Credentials to rotate or revoke

The database password, the Bags API key, the Helius key, and a GitHub token all
passed through a chat transcript in plain text. Nothing is exposed — `.env.local`
is gitignored and that was verified — but with the project closed, **revoking is
better than rotating**. The GitHub token is the highest-reach of the four and was
never confirmed rotated.

### 3. Hosted infrastructure still running

The Supabase project is still live and still billing if it is on a paid tier.
Pausing it preserves the schema and the six migrations; deleting it does not.
Given the migrations are all committed under `packages/db/migrations/`, the
schema is reproducible either way — but **pause rather than delete** unless the
data is certainly unwanted.

### 4. CAPTCHA left enforced

Bot protection is enabled in the Supabase dashboard while the local site key is
empty, and hCaptcha rejects `localhost` outright. **Local sign-in does not work
and will not until it is turned off.** Anyone who clones this and tries to sign
in will hit that wall first, with a misleading error.

### 5. Stale iCloud copy

A `bagsMarkets` folder may still exist in iCloud Drive from before the move to
`~/dev`, holding source and a `.env.local` full of live keys. iCloud corrupting
`node_modules` is what forced the move. Worth deleting — and it matters more now
that the keys in it are being revoked rather than rotated.
