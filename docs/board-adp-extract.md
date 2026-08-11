# Board ADP extract (signal B)

Offline pipeline that pulls **12-team PPR ADP** from Fantasy Football Calculator and writes local per-season tables: ESPN `playerId` → board ADP.

Source API (year varies):

```
https://fantasyfootballcalculator.com/api/v1/adp/ppr?teams=12&year=2025&position=all
```

Ticket: [Historical Board ADP Extract Pipeline](https://github.com/Chapster87/draft-tracker/issues/29).  
Earlier ESPN cheat-sheet PDF approach was superseded by this FFC JSON feed.

## Prerequisites

1. **Node deps** — `npm install` (or pnpm) from repo root.
2. **ESPN cookies** — `npm run login` so `espn-cookies.json` exists (gitignored). Used only to join FFC rows → ESPN `playerId` via the season player directory.

No PDF tools required.

## Regenerate

```bash
# All seasons 2018–2026
npm run extract-board-adp

# One season
npm run extract-board-adp -- --season=2024
```

## Outputs

| Path                               | Tracked?        | Purpose                          |
| ---------------------------------- | --------------- | -------------------------------- |
| `data/board-adp/{season}.json`     | No (gitignored) | Derived `boardAdpByPlayerId` map |
| `data/board-adp/overrides.json`    | **Yes**         | Manual listRank→playerId joins   |
| `data/board-adp/example/2024.json` | Yes             | Shape template                   |

Shape (see example template):

```json
{
  "seasonId": 2024,
  "source": "ffc-ppr-12team",
  "extractedAt": "…",
  "meta": { "type": "PPR", "teams": 12, "total_drafts": 1371 },
  "boardAdpByPlayerId": { "3117251": 1.4 },
  "skipped": [{ "listRank": 12, "name": "…", "reason": "unmatched" }]
}
```

- **boardAdp** is FFC’s float ADP (not integer rank).
- **skipped** is operator feedback only; tendency compute uses `boardAdpByPlayerId` and ignores unmapped picks (no invented floor ADP).

## Join rules

- Auto-join: normalized **name + team + position** → ESPN directory for that season.
- FFC `DEF` / `PK` map to ESPN `DST` / `K`; defense display names are rewritten to ESPN `"Ravens D/ST"` style via team abbrev.
- If team misses (FA / trade drift), fall back to unique **name + position** only.
- **Fail closed** on zero or multiple matches.
- Overrides: `overrides.json` → `bySeasonRank[seasonId][listRank] = playerId` (FFC list order, 1-based; applied first; survives re-extract).

When the script prints skips, add ranks to `overrides.json`, re-run, and commit only the overrides file.

## Do not

- Commit derived `data/board-adp/{season}.json`.
- Call FFC or parse boards at app runtime — Hub/tendencies read local JSON only.
- Use ESPN `ownership.averageDraftPosition` for historical board ADP.
