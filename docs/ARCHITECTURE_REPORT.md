# El 7al: architecture report

Date: 10 December 2026. Based on reading the code in the working tree (including uncommitted changes) and on the test run of 9 December. No load test was run. Findings marked **(read)** come from reading the code and were not reproduced. No application code was changed.

## 1. Verdict

El 7al is a **modular monolith in a monorepo**: one API, one web app, one mobile app and one shared package. That is the right shape for its size. Domain events, the guarded mission state machine and the end-to-end lifecycle test (162 checks) are solid foundations.

The weak points are not the overall design. They are a few **writes that are not protected against two things happening at once** (some touch money), **matching rules that are only half applied**, and **logic copied between web and mobile that has started to drift**.

### Fix first

| # | Problem | Impact | Size |
|---|---|---|---|
| 1 | Approving a transfer overwrites the wallet balance | A commission can be lost | Small |
| 2 | Accept, cancel and expiry update the mission without checking its status | A cancelled job can come back, or an accepted one can be cancelled | Small |
| 3 | Accepting does not check that the artisan is free, eligible or accepted the fees | One artisan can hold two jobs; fee terms are not enforced | Small |
| 4 | The artisan's work radius is saved but never used | Artisans get requests outside the zone they chose | Small |
| 5 | Web signs the user out when the network drops during session renewal | Random sign-outs on weak connections | Small |
| 6 | Web texts still describe the old commission model | Artisans are told something wrong about money | Small |

## 2. System overview

```mermaid
flowchart LR
  subgraph Clients
    M[Mobile app<br/>Expo / React Native]
    W[Web app<br/>React + Vite]
  end
  subgraph VPS[One VPS, Docker Compose]
    C[Caddy<br/>HTTPS + static web]
    subgraph API[Node process]
      R[Fastify REST]
      S[Socket.IO]
      Q[BullMQ worker]
    end
    PG[(PostgreSQL)]
    RD[(Redis)]
    MO[(MinIO files)]
  end
  EXT[Expo push, SMTP,<br/>Sentry]
  OSM[OpenStreetMap tiles,<br/>Nominatim, OSRM]

  M -->|REST + WebSocket| C
  W -->|REST + WebSocket| C
  C --> R
  C --> S
  C --> MO
  R --> PG
  R --> RD
  R --> MO
  S --> PG
  S --> RD
  Q --> RD
  Q --> PG
  API --> EXT
  M -.-> OSM
  W -.-> OSM
```

## 3. Folder structure

```
El7AL/
├── apps/
│   ├── backend/                 API and real-time server
│   │   ├── prisma/              schema.prisma + 6 migrations
│   │   └── src/
│   │       ├── server.ts        plugins, error handler, route registration, shutdown
│   │       ├── config/          business rules (fees, billing week), db, security, monitoring
│   │       ├── modules/         admin, auth, dispute, geo, mission, notifications,
│   │       │                    system, upload, user, wallet
│   │       ├── events/          in-process domain events (publish / subscribe)
│   │       ├── websockets/      socket gateway and room rules
│   │       ├── queues/          offer expiry (BullMQ)
│   │       ├── services/        redis, storage, mail, push, sessions, codes
│   │       ├── utils/           auth guards, geo maths, sanitising, file signature
│   │       └── scripts/         bootstrap, admin reset, lifecycle test
│   ├── mobile/
│   │   ├── app/                 screens by file path (expo-router): (auth), (tabs), admin, pay
│   │   └── src/
│   │       ├── features/        admin, auth, categories, chat, history, home, map,
│   │       │                    missions, notifications, profile, wallet
│   │       ├── providers/       app-wide socket listener, location sharing, loading overlay
│   │       ├── services/        http client, socket client, secure storage, monitoring
│   │       ├── navigation/      routes, reset and back handling
│   │       └── shared/          UI kit, theme, translations (fr, en, ar), stores
│   └── web/
│       └── src/                 pages, layouts, components, hooks, store, services, lib (texts)
├── packages/shared/             enums, socket event contract, fees, privacy policy
├── deploy/                      production compose, Caddy, backup scripts
├── docker/, docker-compose.yml  local services
├── .github/workflows/           CI, deploy, uptime
└── docs/
```

## 4. Tech stack

| Layer | Technology |
|---|---|
| Language | TypeScript everywhere, about 49,000 lines |
| API | Node, Fastify 5, JSON schema and Zod validation, Swagger, Pino, Prometheus metrics |
| Real time | Socket.IO 4 |
| Data | PostgreSQL 16 through Prisma 5, Redis 7 (location index, locks, codes, refresh tokens), MinIO (files) |
| Jobs | BullMQ (one queue: offer expiry) |
| Auth | JWT access token (1 h) and single-use refresh token (30 d), Argon2 passwords, e-mail codes |
| Mobile | Expo SDK 54, React Native 0.81, React 19, expo-router, Zustand, Axios |
| Web | React 18, Vite, React Router, Zustand, Tailwind, Leaflet, Three.js |
| Delivery | GitHub Actions, Docker Compose on one VPS, Caddy, EAS Build and Submit |

## 5. Third-party integrations

| Service | Used for | Called by | Note |
|---|---|---|---|
| Expo Push (then FCM / APNs) | Phone notifications | Backend | The iPhone push key is not set up yet |
| SMTP (Gmail or other) | Verification and reset codes | Backend | Falls back to logging the code when not configured |
| Sentry | Error reports | All three apps | Off unless a DSN is set; mobile has none yet |
| OpenStreetMap tiles | Maps | Web, mobile | Public servers with a usage policy |
| Nominatim | Address from coordinates | Web, mobile (directly) | Public, strictly rate limited, no cache |
| OSRM demo server | Route line on the live map | Mobile | A demo server, not meant for production |
| unpkg | Leaflet script for the in-app map | Mobile web view | The map needs this CDN at run time (integrity-checked) |
| GitHub Actions, EAS | CI, deploy, store builds | Tooling | |

## 6. Database

```mermaid
erDiagram
  User ||--o| ClientProfile : has
  User ||--o| ProviderProfile : has
  ClientProfile ||--o{ Mission : requests
  ProviderProfile |o--o{ Mission : performs
  Category ||--o{ Mission : classifies
  ProviderProfile ||--o{ ProviderCategory : offers
  Category ||--o{ ProviderCategory : in
  Mission ||--o{ ChatMessage : contains
  Mission ||--o| Review : receives
  Mission ||--o{ Dispute : raises
  ClientProfile ||--o{ Review : writes
  ProviderProfile ||--o{ Review : gets
  ProviderProfile ||--o{ WalletCharge : owes
  ProviderProfile ||--o{ TopupTransaction : pays
```

`Setting` is a standalone key/value table (currently El 7al's bank account).

**Mission states**

```mermaid
stateDiagram-v2
  [*] --> BROADCASTED : client requests
  BROADCASTED --> ACCEPTED : artisan accepts
  BROADCASTED --> CANCELLED : 60 s expiry or client
  ACCEPTED --> EN_ROUTE
  ACCEPTED --> ARRIVED
  EN_ROUTE --> ARRIVED : within 100 m
  ARRIVED --> IN_PROGRESS
  IN_PROGRESS --> DUAL_CONFIRM : artisan states the amount
  DUAL_CONFIRM --> COMPLETED : client confirms, commission charged
  ACCEPTED --> CANCELLED
  CANCELLED --> BROADCASTED : relaunch if never accepted
```

Any unfinished mission can be cancelled by either participant, not only from the states drawn.

**Money model.** `WalletCharge` records what each completed job costs (30 TND, plus 15 on the first). `TopupTransaction` records bank transfers. `ProviderProfile.walletBalance` is a stored running total; a negative value is debt. Only overdue debt blocks an artisan.

**Observations**
- Money columns are `Decimal` with no declared precision, and the code converts them to JavaScript numbers.
- `walletBalance` is stored and nothing checks it against charges and transfers.
- `ChatMessage.senderId`, `Dispute.reporterId`, `TopupTransaction.validatedBy` and `WalletCharge.missionId` have no foreign key.
- `Mission` stores latitude and longitude as plain numbers. The database image is PostGIS, but PostGIS is not used.
- The statuses `CREATED` and `SUSPENDED_LOW_BALANCE` are leftovers: new missions start as `BROADCASTED`, and no automatic rule sets the suspension.

**Outside PostgreSQL**
- **Redis:** `geo:providers:active` (who can be offered work), mission lock, offered / declined / chosen sets (15 min), e-mail codes, refresh tokens, offer-expiry queue. Production persists it to disk.
- **MinIO:** `avatars/` is public; `documents/` and `receipts/` are private and signed for 15 minutes in admin responses only.

## 7. State management

**Mobile (Zustand)**

| Store | Holds |
|---|---|
| `useAuthStore` | session, tokens (secure storage), role, availability |
| `useMissionStore` | active mission, search, offer, status, ETA, position, review |
| `useChatStore` | unread counts |
| `useNotificationStore` | in-app notification list and toasts |
| `useWalletSignal` | "reload the wallet" signal |
| language, theme, loading | interface state |

**Web (Zustand):** auth, provider (online state), notifications, language, theme.

Server data has **no cache layer**. Screens fetch with Axios into local state, and socket events patch the stores. React Query is installed on mobile and its provider is mounted, but no query uses it.

Two consequences:
- The mission state exists twice, on the server and as a copy built from events. A missed event is only repaired by refetching.
- Because there is no cache, the same data is fetched several times. On the artisan home page, `/missions/history` was requested repeatedly in one page load during testing.

## 8. Data flows

### 8.1 A normal call

```
Screen → hook → feature api file → Axios (adds token, renews on 401)
       → Caddy → Fastify (rate limit → schema → authenticate)
       → route → service → Prisma / Redis
       → stripSecrets (and signed file links for admins) → JSON → store or local state
```

### 8.2 Request to acceptance

```mermaid
sequenceDiagram
  participant C as Client app
  participant API
  participant DB as PostgreSQL
  participant R as Redis
  participant A as Artisan app
  C->>API: POST /missions/request
  API->>DB: create mission (BROADCASTED)
  API->>R: who is within 25 km
  API->>DB: keep available, right trade, free, not blocked (max 20)
  API-->>A: socket mission:new_offer + push
  API->>R: schedule expiry (60 s)
  A->>API: POST /missions/:id/accept
  API->>R: lock mission
  API->>DB: assign artisan
  API-->>C: socket mission:accepted + push
  API-->>A: socket mission:accepted
```

Services call `publish(...)`; [notification.listener.ts](../apps/backend/src/modules/notifications/notification.listener.ts) decides who gets which socket event and push. An artisan who connects or goes online during a search is offered it again, 1.5 s after connecting. This explains the "same offer received twice" item in the 9 December test report: it is a deliberate re-send, without a second push.

### 8.3 Steps and completion
Each step is a REST call. `advance()` in [mission.progress.ts](../apps/backend/src/modules/mission/mission.progress.ts) changes the status only from allowed states, inside the update itself. Completion charges the commission in the same transaction.

### 8.4 Location and chat
- **Location:** every GPS fix sends `PUT /geo/provider/location`; on the way it also emits `provider:location_update` (every 4 s while moving). The server updates Redis, computes distance and ETA, and streams `location:stream` to the client.
- **Chat:** `chat:send` goes over the socket only, with no acknowledgement. The gateway saves the message and broadcasts `chat:receive`.

## 9. Findings

### 9.1 Correctness and concurrency

| ID | Finding | Where | Fix |
|---|---|---|---|
| A1 | **Lost money update.** `approveTopup` reads the balance, then writes `balance + received`. A job completed in between is overwritten. **(read)** | [admin.finance.service.ts](../apps/backend/src/modules/admin/admin.finance.service.ts) | `increment`, and update the transfer only while it is still `PENDING`, in one transaction |
| A2 | **Unguarded status writes.** Accept, cancel and the expiry worker read the status, then update by id only. The Redis lock covers accept against accept, not against cancel or expiry. **(read)** | [mission.service.ts](../apps/backend/src/modules/mission/mission.service.ts), [mission.queue.ts](../apps/backend/src/queues/mission.queue.ts) | Use `updateMany` with a status condition, as `advance()` does |
| A3 | **Accept checks too little.** No check that the artisan has no ongoing job, was offered this one, has the trade, or accepted the fee terms. | `acceptMission` | Re-run the matching rules at accept time |
| A4 | **Work radius ignored.** Matching uses the request radius (25 km); `radiusKm` of the artisan is never read. The late-offer path does the same. | [mission.matching.ts](../apps/backend/src/modules/mission/mission.matching.ts) | Filter by each artisan's radius |
| A5 | **Two searches at once.** "Already has an active search" is check-then-create. A double submit can create two. **(read)** | `requestMission` | Partial unique index, or a per-client lock |
| A6 | **Expiry after relaunch.** The timer job id is reused. While an older job is still waiting, the queue ignores the new one, so a relaunched search can expire early. **(read)** | `scheduleMissionTimeout` | Remove the old job first |
| A7 | The timeout is 60 s, but the comment and the stored reason say 90 s, and the reason is in English. | same | One constant, translated reason |
| A8 | Chat is accepted on finished and cancelled missions. | socket gateway | Check the status |
| A9 | **No resync after the phone sleeps or reconnects.** The mobile job state is reloaded when the home or tracking screen loads, or on pull to refresh, but not when the app returns to the foreground or the socket reconnects. Events sent meanwhile are missed and the screen shows an old step. **(read)** | [useActiveMissionSync.ts](../apps/mobile/src/features/missions/hooks/useActiveMissionSync.ts), [socket.client.ts](../apps/mobile/src/services/socket/socket.client.ts) | Reload the current job on foreground and on reconnect |

### 9.2 Bottlenecks

| ID | Finding | Effect as use grows |
|---|---|---|
| B1 | **Everything is one process:** API, sockets and the queue worker. Socket state (`missionEtaMap`, `nearNotified`, account status cache) is in memory and there is no Socket.IO Redis adapter. | A second API copy would not work correctly. The two ETA collections are also never emptied |
| B2 | **History is used to find the current mission.** There is no "active mission" endpoint, so apps load up to 50 missions with 20 messages each, from several places. | Slower screens and heavier database load for every long-time user |
| B3 | Admin lists (users, missions, disputes, pending artisans) have no pagination. | The admin screens will become slow, then time out |
| B4 | One query per item: `isBlocked` per candidate and `standingOf` per pending transfer. | Slower request creation |
| B5 | The candidate list is cut to 20 by rating **before** blocked artisans are removed; distance does not rank. | A nearby artisan can be left out |
| B6 | Several database queries per GPS fix (HTTP and socket). | The largest steady load |
| B7 | The global limit is 300 requests per minute **per IP**. A live trip sends about 30 location messages per minute, about half over HTTP, plus normal traffic. | Users sharing a mobile-carrier IP may get refused **(read)** |
| B8 | Deploys build on the production server and restart the single container, which runs migrations at start. | Short outage and load spike on every deploy |
| B9 | Public map services (Nominatim, OSRM demo) are called directly from phones and browsers. | Throttling or blocking; no fallback under your control |
| B10 | Ratings are recalculated by loading all of an artisan's reviews. | Minor; use an aggregate |

A load balancer would not help today: the server was healthy when checked, and B1 means copies cannot be added yet. B2, B3 and B6 come first.

### 9.3 Tight coupling

| ID | Finding |
|---|---|
| C1 | The socket gateway does business work itself: saves chat, computes ETA, sends push, calls mission code. It bypasses the domain events used elsewhere. |
| C2 | Services import the gateway directly (`mission.chat`, `admin.users`), so they depend on the transport. |
| C3 | Mobile `useAuthStore` and `socket.client` import each other (Metro warns about this cycle). The HTTP client also depends on the auth store. |
| C4 | Mobile `home` imports from `missions` 24 times, and `missions` imports back from `home`. The two are one feature in practice. |
| C5 | `server.ts` and `db.ts` do work on import (load env, connect), and the queue worker starts on import. Hard to test parts alone. |
| C6 | Some UI calls the network itself: web `RequestComposer` and `AddressField`, mobile `HistoryModal`. This breaks the rule in `ARCHITECTURE.md`. |
| C7 | `geo.routes.ts` holds database calls and rules in the route layer. |

### 9.4 Duplicate logic

| ID | Duplicated | Consequence |
|---|---|---|
| D1 | HTTP client and session renewal, web and mobile | **Already drifted:** mobile keeps the session on a network error; [web](../apps/web/src/services/session.ts) returns `null` and signs the user out |
| D2 | Commission texts hard-coded in web copy files | **Already wrong:** "30 TND taken automatically at closing"; the real rule is 30 + 15 first, then weekly transfer |
| D3 | Texts in four places: mobile locales, web `useTranslation`, nine web `*Copy.ts` files, and French strings in the server (push, chat lines, errors) | English and Arabic users get French or English messages |
| D4 | Mission status rules and labels repeated in about a dozen client files; the mobile store declares its own status list instead of the shared one | A new status means many edits |
| D5 | Socket event handling, notification store, offer popup and map code written twice | Behaviour differs between web and mobile |
| D6 | Reverse geocoding written in three places | Three places to change if the provider changes |
| D7 | "Who can receive an offer" written twice (`findCandidateProviders`, `availableArtisan`) and missing from accept | Source of A3 and A4 |

Moving the API types, status rules, session renewal and fee texts into `packages/shared` would remove most of D1, D2 and D4.

### 9.5 Security, quality and operations
- The web Content-Security-Policy is report-only. If enforced as written, it would block address lookup, because Nominatim is not in `connect-src`.
- Identity-document upload is open without login (rate limited). Files from abandoned sign-ups are not cleaned up.
- Mobile has no automated tests; web has one test file. The server lifecycle test is the main safety net.
- `ARCHITECTURE.md` says every money movement is a ledger entry with a method (`CASH`). No such field exists.
- Backup scripts exist in `deploy/`. I could not check from the code whether they are scheduled on the server.

## 10. Suggested order

1. **Money and mission safety:** A1, A2, A3, A5. Add a lifecycle check for each.
2. **Visible mistakes:** A4, D1, D2.
3. **Performance:** an active-mission endpoint (B2), pagination (B3), fewer writes per GPS fix (B6), per-user rate limit (B7).
4. **Cleanup:** shared package for types and status rules (D4), move chat and location logic out of the gateway (C1), remove unused React Query or adopt it.
5. **Only when one server is not enough:** Redis adapter, separate worker, shared in-memory state (B1).
