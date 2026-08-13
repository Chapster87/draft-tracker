# ESPN Mock Draft connection & simulation testing

**Question:** How can we connect the Next.js server-side polling route to an active ESPN Mock Draft room and run test simulations to verify our adaptive logic?

**Probe date:** 2026-08-12  
**Source league:** `LEAGUE_ID` from `.env` (private; auth required)  
**Auth (verified):** personal cookies `espn_s2` + `SWID` via `getValidCookies` / `espn-cookies.json`

---

## 1. Key finding: mock draft league IDs are temporary

Joining a mock draft room on `fantasy.espn.com` yields a normal league ID in the room URL:

```
https://fantasy.espn.com/football/draft?leagueId=358414044&seasonId=2026&teamId=12&memberId={1E66C793-C33D-4121-ACE8-094B59D09F64}
```

- The `leagueId` param is the mock room's league ID — extractable by copying it from the URL after joining.
- `teamId` is your assigned seat in the mock; `memberId` is your SWID (braces included).
- **The room's league ID dies when the room closes.** Live probe 2026-08-12 of the example ID `358414044` (after the room had ended) returned `LEAGUE_NOT_FOUND_DELETED` from `lm-api-reads`:
  ```json
  {"messages":["This League has been deleted."],"type":"LEAGUE_NOT_FOUND_DELETED"}
  ```
  The poll route currently treats this as a generic 502 — a failure mode to capture (see §5).

## 2. Mock drafts use the same API surface as real leagues

Network traffic from the mock draft room hits the same host/path scheme the production poll route already uses:

```
GET https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/358414044?filter={...}&view=draftInit&view=mSettings
```

- `view=draftInit` is the draft room's initialization view (board/ADP data for the room UI) — not needed by our poll route.
- `view=mSettings` is one of the three views `src/app/api/draft/poll/route.ts` already fetches.
- The `filter` carries player-stats container ids (`002025`, `102026`) — same shape the poll route sends on the players endpoint.

## 3. Auth is verified compatible with mock rooms

- Stored `espn-cookies.json` `swid` (with braces) matches the `memberId` from the mock draft URL above exactly — same identity, same session.
- `src/helpers/auth-helper.ts` is league-agnostic: `getValidCookies(forceRefresh)` returns stored cookies and only re-runs headless login when forced; the poll route builds the browser-like `Cookie` header (`SWID={...}` braces preserved) — consistent with `espn-api.md` guidance.
- No auth changes required to point the poll route at a mock league.

## 4. Poll route verified live (real league, 2026-08-12)

`GET /api/draft/poll` returned `status: success` with:

- 12 `leagueTeams` / `settings.teamCount: 12`, `draftType: SNAKE`
- 304 players in the pool (12 teams × 16 roster + buffer)
- `currentPick = {overallPick: 1, teamId: 11, playerId: -1}` — pre-draft sentinel working
- `defaultTeamId: 12` — env `TEAM_ID` resolved against league teams

The real league happens to be 12 teams with seat 12 — same shape as the mock room URL — so a mock league ID should produce structurally identical output.

## 5. Runbook: live mock draft test (HITL)

1. Join a mock draft room in a browser; copy `leagueId` from the room URL.
2. Set `LEAGUE_ID` to that value (and `TEAM_ID` to the room's `teamId`) in `.env`; restart the dev server.
3. Watch `GET /api/draft/poll` while picks happen — verify `recentPicks` grows and `currentPick` advances.
4. Make picks in the room; confirm the dashboard/recommendation engine react in real time.
5. Observe failure modes to capture:
   - **Connection failures / interval lag** — poll route timeouts or delayed picks.
   - **Auth-expired redirects** — 401 / HTML redirect path already triggers forced cookie refresh in `poll/route.ts`.
   - **Room ended mid-test** — `LEAGUE_NOT_FOUND_DELETED`; currently a generic 502, consider mapping it to an actionable message.

**Open question (needs live mock room):** whether `mTeam` returns sane bot-team data for a mock league (feeds `leagueTeams`, `settings.teamCount`, HUD). Unresolvable by research — must be observed in a live joined room.

## 6. Conclusions for the ticket

- Connecting the poll route to a mock room is a config change (`LEAGUE_ID`), not a code change.
- The live-verify steps (§5) are the remaining work — tracked separately as a `wayfinder:task` ticket, since the mock room's league ID is ephemeral and the test must run while a room is open.
