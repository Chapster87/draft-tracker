# Recommendation Engine: Player Data Integration Summary

This document summarizes the changes made to integrate live ESPN player data into the recommendation engine, ensuring we move away from `MOCK_PLAYERS` while maintaining system stability.

## Core Data Integration Logic

The primary mechanism for integrating live data is the mapping layer in `evaluatePlayers` (within `src/app/_data/recommendation-engine.ts`).

### 1. The Transformation Layer

We replaced the dependency on hardcoded mock players with a dynamic mapping process that transforms the live API response structure into the `Player` interface expected by the engine.

**Key transformation pattern:**

- **Positions:** Mapping numeric position IDs (`defaultPositionId`) to standard codes (`QB`, `RB`, `WR`, etc.).
- **Data Enrichment:** While the live API provided basic player details, the recommendation engine required additional fields (`projectedPoints`, `sosRating`, `tier`) which were defaulted or derived to prevent runtime crashes when live data was missing these metrics.

### 2. State & Data Fetching

In the component state (e.g., `RecommendationPrototype`), the data flow was structured as follows:

- **`livePlayers` State:** Initialized as `Record<number, any> | null`.
- **Effect Hook:** The component fetches live data from `/api/draft/poll` on mount.
- **Fallback Logic:** Components check for the presence of `livePlayers`. If `null`, they fallback to `MOCK_PLAYERS` to ensure the draft simulation doesn't fail to render during initial load or API downtime.

### 3. Engine Compatibility

To make the `evaluatePlayers` function compatible with both sources, the logic was refined to handle:

- **Dynamic Identification:** Using player `id` as the primary key for lookups in both `livePlayers` and `MOCK_PLAYERS`.
- **Type Safety:** Using type guards (e.g., `(p): p is Player => !!p`) to ensure that filtering logic doesn't introduce `undefined` objects into the recommendation calculations.

## ESPN API Endpoints

The following endpoints were used to pull data:

- **Draft Details**: `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mDraftDetail`
- **Team Names**: `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mTeam`
- **Scoring Settings**: `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/segments/0/leagues/${LEAGUE_ID}?view=mSettings`
- **Player Pool**: `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/2026/players?view=players_wl`

## What Worked Well

- **Graceful Fallbacks:** The pattern of `livePlayers?.[id] || MOCK_PLAYERS.find(...)` proved highly resilient for UI rendering.
- **Async Preference Updates:** The pattern of optimistic UI updates combined with POST requests to `/api/draft/preferences` effectively decoupled UI responsiveness from server latency.

## Recommendations for Re-creation

- **Keep Data Transformation at the Edge:** Perform the mapping from "raw API player" to "engine player" as close to the API consumption point as possible, rather than spreading transformation logic across multiple components.
- **Formalize the "Live Player" Interface:** Instead of using `any` for live players, define a `RawPlayer` interface that matches the ESPN API response structure to catch breaking changes in the API early.
- **Centralize Constants:** Any mappings (like `defaultPositionId` to `QB/RB/WR`) should be stored in a central config file rather than hardcoded in the `evaluatePlayers` function.
