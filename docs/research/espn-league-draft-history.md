# ESPN multi-season draft history (manager tendencies)

**Question:** How do we fetch multi-season draft history for this ESPN league so we can compute manager tendencies?

**Probe date:** 2026-08-10  
**League:** `LEAGUE_ID` from `.env` (private; auth required)  
**Corpus decision (locked):** this league only; default last 4–5 seasons; optional full-history experiment  
**Auth (locked):** personal cookies `espn_s2` + `SWID` via `getValidCookies` / `espn-cookies.json`

---

## 1. Endpoints that return completed draft picks

### Recommended host

Use **`lm-api-reads.fantasy.espn.com` only**.

| Host | Result (live probe 2026-08-10) |
|------|--------------------------------|
| `https://lm-api-reads.fantasy.espn.com` | JSON 200 for season-scoped + `leagueHistory` |
| `https://fantasy.espn.com` | **202** with `text/html` for the same paths with our cookie/UA pattern — not usable |

Repo production code already uses the lm-api host (`src/app/api/draft/poll/route.ts`). The prototype in `src/data/espn-client.ts` still points at `fantasy.espn.com/leagueHistory` and should not be trusted as the production path.

### A. Season-scoped league endpoint (primary for recent seasons)

```
GET https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/{SEASON}/segments/0/leagues/{LEAGUE_ID}?view=mDraftDetail
```

Optional multi-view (single response, preferred when also needing managers):

```
?view=mDraftDetail&view=mTeam
```

(`mSettings` also works on the same path; draft order lives under `settings.draftSettings` even with only `mDraftDetail`.)

**Observed availability for this league (season-scoped):**

| Season | HTTP | `draftDetail.drafted` | picks length | Notes |
|--------|------|------------------------|--------------|-------|
| 2026 (current) | 200 | false | 192 | Pre-draft slots; `playerId: -1` |
| 2025–2018 | 200 | true | 192 or 204 | Full completed drafts |
| 2017 | **404** | — | — | `GENERAL_NOT_FOUND` |
| 2016 | **404** | — | — | `GENERAL_NOT_FOUND` |

`status.previousSeasons` on the current league object lists:
`[2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]`.

So season-scoped history is **not** available for every `previousSeasons` entry; older years need `leagueHistory`.

### B. `leagueHistory` (full past seasons, including 2016–2017)

```
GET https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/leagueHistory/{LEAGUE_ID}?view=mDraftDetail
```

**Response shape:** **JSON array**, one object per past season (not the current in-progress season).

Live probe: array length **10**, `seasonId`s **2016–2025**, each with full `draftDetail.picks`.

Filter to one season:

```
.../leagueHistory/{LEAGUE_ID}?seasonId=2024&view=mDraftDetail
```

→ array of length 1 for that season.

Combined views work and are ideal for identity + picks in one payload:

```
.../leagueHistory/{LEAGUE_ID}?view=mDraftDetail&view=mTeam
```

Live probe: ~824 KB for all 10 seasons with picks + teams + members + draft settings. Fine for a one-shot backfill.

### C. Equivalence check

For 2024, season-scoped `mDraftDetail` picks and `leagueHistory?seasonId=2024` picks were **byte-for-byte identical** on `playerId` / `teamId` / `overallPickNumber` / `completeDate`.

### D. Not sufficient alone

| View | Role |
|------|------|
| `mTeam` | Teams + `members` + `primaryOwner`; draft flags only (`drafted`/`inProgress`), **no picks** |
| `mRoster` | End-of-season (or current) roster; only players still on roster with `acquisitionType: "DRAFT"` — **incomplete** vs full draft board |
| `kona_player_info` | Player metadata / ownership; not draft picks |

### Headers (working pattern)

Matches poll route + `docs/research/espn-api.md`:

```http
Cookie: espn_s2=...; SWID=...;
User-Agent: Mozilla/5.0 ... Chrome/120.0.0.0 Safari/537.36
Referer: https://fantasy.espn.com/
Origin: https://fantasy.espn.com
```

`SWID` in stored cookies already includes braces (`{...}`); poll route does **not** add a second pair.

---

## 2. Fields available per pick

### `draftDetail` object

| Field | Type | Notes |
|-------|------|--------|
| `drafted` | boolean | `true` when draft finished |
| `inProgress` | boolean | |
| `completeDate` | number (ms epoch) | Present on most completed seasons; **missing on 2018** in this league |
| `picks` | array | Full board including empty slots only for in-progress drafts |

### Each `picks[]` entry (completed season)

Redacted live example (2025, overall pick 1):

```json
{
  "autoDraftTypeId": 0,
  "bidAmount": 0,
  "id": 1,
  "keeper": false,
  "lineupSlotId": 2,
  "memberId": "{BA5F57AC-…}",
  "nominatingTeamId": 0,
  "overallPickNumber": 1,
  "playerId": 3929630,
  "reservedForKeeper": false,
  "roundId": 1,
  "roundPickNumber": 1,
  "teamId": 2,
  "tradeLocked": false
}
```

| Field | Use for tendencies | Reliability |
|-------|--------------------|-------------|
| `playerId` | Who was taken | Required; `-1` = undrafted slot (pre-draft only) |
| `teamId` | Franchise slot that owns the pick | Always present; **not** stable manager identity (see §3) |
| `overallPickNumber` | Board slot | Always |
| `roundId` / `roundPickNumber` | Round / pick-in-round | Always |
| `lineupSlotId` | Roster slot assigned at draft | Always; **not** pure position (bench=`20` dominates) |
| `keeper` / `reservedForKeeper` | Keeper flag | Always; this league `keeperCount: 0` |
| `bidAmount` | Auction only | Always `0` here (`draftSettings.type: "SNAKE"`) |
| `autoDraftTypeId` | Manual vs auto | Always; see distribution below |
| `memberId` | Account that clicked the pick | **Optional / unreliable** in early years |
| `owningTeamIds` | Seen on older seasons (2016–2018) | Usually `[teamId]` |
| Per-pick timestamp | — | **Not present** |
| ADP / projection | — | **Not present on picks** |

### `autoDraftTypeId` (observed counts)

Not officially documented; treat as enum for filtering autopicks:

| Season | `0` | other ids seen |
|--------|-----|----------------|
| 2025 | 179 | `1`:6, `3`:7 |
| 2024 | 158 | `1`:2, `2`:2, `3`:27, `6`:3 |
| 2018 | 204 | (all manual) |

Practical rule: **`0` ≈ human pick**; non-zero ≈ some auto/assistant path. Useful when scoring “late-round habits” so autopicks don’t pollute a manager profile.

### Companion settings on same payload

Even with `view=mDraftDetail` only:

```json
"settings": {
  "draftSettings": {
    "type": "SNAKE",
    "keeperCount": 0,
    "orderType": "MANUAL",
    "pickOrder": [2, 3, 5, 9, 7, 11, 4, 10, 6, 12, 1, 8]
  }
}
```

`pickOrder` is the round-1 team order (snake proceeds from there).

### Position for a pick

Picks do **not** include `defaultPositionId`. Options:

1. **Join `playerId` → current-season `kona_player_info` pool**  
   Probe: 2024 draft had **180/180** unique playerIds resolvable in the 2026 players pool (IDs are stable). Retired/obscure older players may miss — fall back needed for full history.
2. **`lineupSlotId` as coarse proxy** (QB=0, RB=2, WR=4, TE=6, K=17, bench=20, …) — bench collapses real position; OK only as weak signal.
3. **`mRoster` player blobs** include `defaultPositionId` but only for players still on final rosters — incomplete board.

Repo mapping: `ESPN_POSITION_BY_ID` in `src/data/espn-player-map.ts` (`1 QB, 2 RB, 3 WR, 4 TE, 5 K, 16 DST`).

---

## 3. Manager / team identity across seasons

### What stays stable

| Key | Stable? | Role |
|-----|---------|------|
| `teams[].id` (`teamId`) | **Slot id is stable 1–12 across 2016–2025** | Franchise chair, **not** person |
| `teams[].primaryOwner` (SWID) | **Person key** | Best default manager id |
| `teams[].owners[]` | Co-owner SWIDs | Include when attributing who clicked |
| `members[].id` | SWID | Join to displayName / firstName |
| `teams[].name` / `abbrev` | Changes often | Display only |
| Pick `memberId` | Sometimes = clicker SWID | Do **not** use as sole identity |

### Live continuity (this league, redacted)

- **teamId 1–12** exist every year 2016–2025.
- Several chairs kept the same `primaryOwner` all decade (true franchise continuity).
- Several chairs **changed owner** (e.g. teamId 2, 4, 7, 8).
- Some **owners moved teamIds** (same SWID, different chair) — e.g. owner prefix `6C93AFE4` on team 2 then team 8; `052339F0` on team 7 then team 4.

**Implication for tendencies:** aggregate by **normalized `primaryOwner` SWID** (and/or “manager key”), not by `teamId`. Optionally also emit per-`teamId` franchise profiles if product wants “the chair” rather than “the person.”

### `members[]` join (with `view=mTeam`)

```json
{
  "id": "{6A2BCCFB-…}",
  "displayName": "bill_marnell",
  "firstName": "Bill",
  "lastName": "M."
}
```

`teams[].primaryOwner` matches `members[].id` for display.

### Co-managers and `memberId` on picks

Example (2025, teamId 6):

- `primaryOwner` = owner A  
- `owners` = [A, B]  
- All that team’s draft `memberId`s = **B** (co-owner drafted)

So:

- **Franchise / seat tendencies** → group by `teamId` for that season, label with that season’s `primaryOwner` + name.  
- **Human clicker tendencies** → prefer `memberId` when present and valid.  
- **Default MVP recommendation:** attribute picks to **seasonal `primaryOwner` of `teamId`** (manager of record). Optionally note co-owner click share later.

### `memberId` quality by era

| Era | Observation |
|-----|-------------|
| 2016–2018 | Single bogus/non-member id on essentially all picks — **unusable** |
| 2019+ | Real SWIDs; often match `primaryOwner`, sometimes co-owner / other; some picks omit `memberId` (autopicks) |

Normalize SWID strings: ESPN sometimes omits braces or changes casing on older payloads — compare case-insensitive with braces stripped.

---

## 4. Practical limits

| Topic | Finding |
|-------|---------|
| **Auth** | Private league; cookies required. 401/HTML → refresh via `getValidCookies(true)` pattern in poll route. |
| **Host** | lm-api-reads works; fantasy.espn.com returned 202 HTML in this probe. |
| **Season-scoped range** | 2018–current OK; **2016–2017 only via `leagueHistory`**. |
| **Full history size** | One `leagueHistory?view=mDraftDetail&view=mTeam` ≈ 0.8 MB, 10 seasons — cheap. |
| **Parallelism** | 5 concurrent season-scoped fetches completed in ~200ms with 200s — no throttle observed at this volume. Still serialize or lightly pool (e.g. 3–5) to be polite. |
| **Rate limits** | None observed at draft-history scale; player-pool pulls are heavier (thousands of rows). |
| **Current season** | Include only when `draftDetail.drafted === true` (or filter `playerId !== -1` and require completion). |
| **Pick timestamps** | Only `draftDetail.completeDate` (draft end), not per pick. |
| **Keepers / auction** | This league snake, 0 keepers; fields exist for other formats. |
| **Secrets** | Never commit `espn-cookies.json` / `.env`. |

Discover seasons:

```text
current status.previousSeasons + current seasonId if drafted
```

Do not assume season-scoped works for every previous season — fall back to `leagueHistory`.

---

## 5. Historical ADP (signal B: reach vs ADP)

### On draft payloads

Completed `mDraftDetail` picks **do not** include ADP, auction values, or projections.

### Season-scoped players endpoint

```
GET .../seasons/{SEASON}/players?scoringPeriodId=0&view=kona_player_info
```

(+ optional `X-Fantasy-Filter` as in poll route)

Returns `player.ownership.averageDraftPosition` for many players, **but live probes show this is not trustworthy historical draft-day ADP:**

| Season endpoint | Signal |
|-----------------|--------|
| 2026 (current) | Plausible live ADP (e.g. CMC ~6.6) |
| 2025 | Nearly all ADP **170** — unusable junk/post-season reset |
| 2024 | Values look like **current/recency-skewed** ADP (e.g. Saquon ~3.4 while he went pick 12 in this league’s 2024 draft; CMC ~16 while he went 1.01) — **not** 2024 draft market |
| 2023–2020 | Some low ADPs exist but cannot be validated as frozen draft-day without an external baseline |
| 2019 | Almost no useful ADP (0 or 170) |
| 2018 | Many `9999` sentinels |

`mRoster` ownership blobs show the same skewed ADP pattern.

### Conclusion for signal B

| Approach | Verdict |
|----------|---------|
| ESPN historical `ownership.averageDraftPosition` via season players/roster | **Do not use for past seasons** without external validation |
| Current-season ADP for **in-progress** draft | OK (existing poll path) |
| External historical ADP (FantasyPros, etc. by season) | Needed if reach-vs-ADP is in MVP |
| **Relative / within-league proxies** (no external ADP) | Viable now: e.g. pick vs rest-of-league positional run, pick vs season snake “expected value,” early-round position mix only |

**MVP recommendation:** ship signals **A** (early-round mix) and **D** (late-round habits) from draft history alone; treat **B** as blocked on a historical ADP source or redefine as relative-reach.

---

## Redacted payload shapes

### Season-scoped completed draft (object)

```json
{
  "draftDetail": {
    "completeDate": 1755913805079,
    "drafted": true,
    "inProgress": false,
    "picks": [ /* see pick example above */ ]
  },
  "gameId": 1,
  "id": 1560136,
  "seasonId": 2025,
  "segmentId": 0,
  "settings": {
    "draftSettings": {
      "type": "SNAKE",
      "pickOrder": [2, 3, 5, 9, 7, 11, 4, 10, 6, 12, 1, 8]
    }
  },
  "status": {
    "previousSeasons": [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024],
    "isActive": true
  }
}
```

### `leagueHistory` (array)

```json
[
  {
    "seasonId": 2016,
    "draftDetail": { "drafted": true, "completeDate": 1472996611197, "picks": [/* 204 */] },
    "teams": [
      {
        "id": 1,
        "abbrev": "…",
        "name": "…",
        "primaryOwner": "{6A2BCCFB-…}",
        "owners": ["{6A2BCCFB-…}"]
      }
    ],
    "members": [
      { "id": "{6A2BCCFB-…}", "displayName": "…", "firstName": "…" }
    ],
    "settings": { "draftSettings": { "type": "SNAKE", "pickOrder": [/* 12 ids */] } }
  }
]
```

### Team identity slice (`view=mTeam`)

```json
{
  "seasonId": 2025,
  "teams": [
    {
      "id": 1,
      "abbrev": "LFG",
      "name": "Let's Go Baby Noodle",
      "primaryOwner": "{6A2BCCFB-…}",
      "owners": ["{6A2BCCFB-…}"]
    }
  ],
  "members": [
    { "id": "{6A2BCCFB-…}", "displayName": "bill_marnell", "firstName": "Bill" }
  ]
}
```

---

## Recommended fetch plan

### Goals

- Default: **last 4–5 completed seasons** (e.g. if current is 2026 pre-draft → 2021–2025 or 2022–2025).
- Toggle: **full history** (all `previousSeasons`, including 2016–2017 via history API).
- Cache (already decided elsewhere): **local JSON, lazy-fill missing seasons** — shape recommendation only below.

### Endpoint strategy

```text
1. GET season-scoped current:
   /seasons/{current}/segments/0/leagues/{id}?view=mSettings
   → status.previousSeasons, seasonId, draft completion for current

2. Build target season list:
   default: last N from previousSeasons (and current if drafted)
   full:    all previousSeasons (+ current if drafted)

3. Partition targets:
   - seasons >= 2018 (or any that season-scoped returns 200): 
       GET /seasons/{y}/segments/0/leagues/{id}?view=mDraftDetail&view=mTeam
   - seasons that 404 season-scoped (here 2016–2017), or opportunistic bulk:
       GET /leagueHistory/{id}?view=mDraftDetail&view=mTeam
       or /leagueHistory/{id}?seasonId={y}&view=mDraftDetail&view=mTeam

4. Optional one-shot backfill:
   single leagueHistory multi-view call for all past seasons (~0.8MB),
   then season-scoped only for updates / current year.
```

**Prefer season-scoped for default 4–5** (matches production host/path mental model, easy per-season cache keys).  
**Use `leagueHistory` for full-history toggle and for years that 404.**

### Parallelism

- Default N=5: `Promise.all` over five season-scoped URLs (observed fine) **or** one `leagueHistory` filtered client-side.
- Full history: **one** `leagueHistory` multi-view call simplest; avoid 10 heavy player-pool calls.

### Failure modes

| Failure | Handling |
|---------|----------|
| 401 / HTML login | Refresh cookies once; retry |
| 404 season-scoped | Retry that year via `leagueHistory?seasonId=` |
| `drafted !== true` | Skip season for tendencies (or mark incomplete) |
| Empty picks | Skip / error that season |
| Partial cache | Lazy-fill only missing `seasonId`s |
| Player position miss | Store pick without pos; resolve later from pool/roster |

### Minimal fields to persist (per season cache file)

Suggested path pattern (implementer-owned):  
`data/draft-history/{leagueId}/{seasonId}.json`

```ts
type SeasonDraftCache = {
  leagueId: string
  seasonId: number
  fetchedAt: string // ISO
  source: "season-scoped" | "leagueHistory"
  draft: {
    drafted: boolean
    completeDate?: number
    type?: string // SNAKE | AUCTION
    pickOrder: number[]
  }
  members: Array<{
    id: string // SWID normalized
    displayName?: string
    firstName?: string
  }>
  teams: Array<{
    teamId: number
    abbrev?: string
    name?: string
    primaryOwner: string
    owners: string[]
  }>
  picks: Array<{
    overallPickNumber: number
    roundId: number
    roundPickNumber: number
    teamId: number
    playerId: number
    lineupSlotId?: number
    keeper?: boolean
    autoDraftTypeId?: number
    memberId?: string // clicker if present
    // denormalized for tendencies (filled at fetch or resolve pass):
    primaryOwner?: string
    position?: "QB" | "RB" | "WR" | "TE" | "DST" | "K"
  }>
}
```

Index file optional: `data/draft-history/{leagueId}/index.json` listing present `seasonId`s + `fetchedAt`.

### Position resolve pass

After picks land:

1. Map `playerId` → position via existing/current `kona_player_info` pool (reuse player-store ideas).  
2. For misses on older seasons, optional `leagueHistory?view=mRoster&seasonId=` or season `mRoster` (partial).  
3. Do **not** block pick storage on position.

### Tendencies wiring (given locked MVP signals)

| Signal | Data needed | Ready from ESPN history? |
|--------|-------------|---------------------------|
| **A** early-round mix | picks + position + roundId + primaryOwner | **Yes** |
| **B** reach vs ADP | picks + **historical ADP by player-season** | **No** (ESPN ADP unusable historically) |
| **D** late-round habits | picks + roundId + position + autoDraft filter + primaryOwner | **Yes** |

Default window 4–5 seasons is enough for A/D; full-history toggle is free via `leagueHistory` for profile-shift experiments.

### Auth reuse

Mirror `src/app/api/draft/poll/route.ts`:

- `getValidCookies(false)` → cookie header  
- Chrome UA  
- On auth failure, `getValidCookies(true)` once  

`LEAGUE_ID` from `process.env.LEAGUE_ID`.

---

## Gaps / risks

1. **Historical ADP (signal B)** — largest product gap; need external ADP or relative-reach redesign.  
2. **`fantasy.espn.com` host** — flaky/202 in probe; don’t depend on it.  
3. **Season-scoped 404 for earliest years** — must implement `leagueHistory` fallback.  
4. **`teamId` ≠ manager** — owner changes and chair moves will mis-attribute if ignored.  
5. **`memberId` pre-2019 garbage** — ignore for identity in early history.  
6. **Co-owners** — primaryOwner attribution ≠ always the clicker.  
7. **No per-pick timestamps** — can’t model speed/hesitation.  
8. **Position coverage** — excellent for recent boards via current player pool; full 2016 history may need extra resolve.  
9. **Cookie expiry** — same operational risk as live draft poll.  
10. **Undocumented enums** (`autoDraftTypeId`) — filter conservatively (`=== 0` human).  
11. **Prototype client** (`src/data/espn-client.ts`) uses wrong host and assumes `response.data[0]` without lm-api — fine as experiment, not production truth.

---

## Sources

| Claim | Source |
|-------|--------|
| Season-scoped mDraftDetail path + auth headers | Live probes 2026-08-10; `docs/research/espn-api.md`; `src/app/api/draft/poll/route.ts` |
| Pick parsing (`playerId`, `overallPickNumber`, `teamId`, `-1`) | `src/app/api/draft/poll/route.ts`; live completed-season payloads |
| `previousSeasons` 2016–2025 | Live `mSettings`/`mDraftDetail` 2026; also `settings.json` snapshot in repo |
| Season-scoped 2018–2025 OK; 2016–2017 404 | Live lm-api probes 2026-08-10 |
| `leagueHistory` array 2016–2025 with full picks | Live `lm-api-reads.../leagueHistory/{id}?view=mDraftDetail` |
| `seasonId` query filters history | Live probe `?seasonId=2024` → length 1 |
| fantasy.espn.com → 202 HTML | Live probe same paths/cookies |
| Scoped ≡ history picks (2024) | Live equality check |
| teamId vs primaryOwner continuity | Live `mTeam` / history `mTeam` across 2016–2025 |
| memberId era quality + co-owner example | Live pick vs team join |
| ADP unusable historically | Live `kona_player_info` + mRoster ownership vs actual 2024/2025 boards |
| Position map | `src/data/espn-player-map.ts` |
| Parallel fetch ~200ms ×5 | Live probe |
| Cookie helper | `src/helpers/auth-helper.ts` |

---

## Bottom line

Fetch completed drafts from **`lm-api-reads.fantasy.espn.com`** using **`view=mDraftDetail&view=mTeam`**, season-scoped for recent years and **`leagueHistory`** for bulk/full history and pre-2018. Persist picks + seasonal `primaryOwner` maps in per-season local JSON. Build tendencies A/D immediately; **do not trust ESPN for historical ADP** until an external source or relative metric is chosen.
