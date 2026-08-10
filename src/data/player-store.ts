import fs from "fs/promises"
import path from "path"
import type { EnginePlayer } from "./espn-player-map"

const STORE_PATH = path.join(process.cwd(), "espn-player-pool.json")

/** Default TTL: 6 hours — pool/ADP/byes change slowly vs draft picks */
export const PLAYER_POOL_TTL_MS = 6 * 60 * 60 * 1000

export interface PlayerPoolStore {
  fetchedAt: number
  players: Record<number, EnginePlayer>
  /** Per-player UI overlays (watchlist, situations, notes, etc.) */
  customByPlayerId: Record<
    number,
    {
      isWatchlisted?: boolean
      situationTag?:
        "new-situation" | "injury" | "suspension" | "news-event" | "none"
      situationNotes?: string
    }
  >
}

const EMPTY_STORE: PlayerPoolStore = {
  fetchedAt: 0,
  players: {},
  customByPlayerId: {},
}

export async function readPlayerPoolStore(): Promise<PlayerPoolStore> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8")
    const parsed = JSON.parse(raw) as Partial<PlayerPoolStore>
    return {
      fetchedAt: parsed.fetchedAt ?? 0,
      players: parsed.players ?? {},
      customByPlayerId: parsed.customByPlayerId ?? {},
    }
  } catch {
    return { ...EMPTY_STORE, players: {}, customByPlayerId: {} }
  }
}

export async function writePlayerPoolStore(
  store: PlayerPoolStore
): Promise<void> {
  await fs.writeFile(STORE_PATH, JSON.stringify(store, null, 2), "utf-8")
}

export function isPlayerPoolFresh(
  store: PlayerPoolStore,
  ttlMs: number = PLAYER_POOL_TTL_MS
): boolean {
  if (!store.fetchedAt || Object.keys(store.players).length === 0) return false
  return Date.now() - store.fetchedAt < ttlMs
}

/** Replace ESPN pool snapshot; preserve custom overlays. */
export async function saveFetchedPlayerPool(
  players: Record<number, EnginePlayer>
): Promise<PlayerPoolStore> {
  const current = await readPlayerPoolStore()
  const next: PlayerPoolStore = {
    fetchedAt: Date.now(),
    players,
    customByPlayerId: current.customByPlayerId ?? {},
  }
  await writePlayerPoolStore(next)
  return next
}

/** Merge custom fields for one player (watchlist, situation, etc.). */
export async function updatePlayerCustom(
  playerId: number,
  patch: PlayerPoolStore["customByPlayerId"][number]
): Promise<PlayerPoolStore> {
  const current = await readPlayerPoolStore()
  const prev = current.customByPlayerId[playerId] ?? {}
  current.customByPlayerId[playerId] = { ...prev, ...patch }
  await writePlayerPoolStore(current)
  return current
}

/** Replace watchlist flags across the store from a list of player ids. */
export async function syncWatchlist(
  watchlistIds: number[]
): Promise<PlayerPoolStore> {
  const current = await readPlayerPoolStore()
  const wanted = new Set(watchlistIds)

  // Clear old watch flags
  for (const id of Object.keys(current.customByPlayerId)) {
    const numId = Number(id)
    const entry = current.customByPlayerId[numId]
    if (!entry) continue
    if (entry.isWatchlisted && !wanted.has(numId)) {
      const { isWatchlisted: _drop, ...rest } = entry
      if (Object.keys(rest).length === 0) {
        delete current.customByPlayerId[numId]
      } else {
        current.customByPlayerId[numId] = rest
      }
    }
  }

  // Set new watch flags
  for (const id of watchlistIds) {
    const prev = current.customByPlayerId[id] ?? {}
    current.customByPlayerId[id] = { ...prev, isWatchlisted: true }
  }

  await writePlayerPoolStore(current)
  return current
}

/** Merge situation overlays (does not clear unrelated custom fields). */
export async function syncCustomSituations(
  situations: Record<
    number,
    {
      tag?: PlayerPoolStore["customByPlayerId"][number]["situationTag"]
      notes?: string
    }
  >
): Promise<PlayerPoolStore> {
  const current = await readPlayerPoolStore()
  for (const [idStr, sit] of Object.entries(situations)) {
    const id = Number(idStr)
    const prev = current.customByPlayerId[id] ?? {}
    current.customByPlayerId[id] = {
      ...prev,
      ...(sit.tag !== undefined ? { situationTag: sit.tag } : {}),
      ...(sit.notes !== undefined ? { situationNotes: sit.notes } : {}),
    }
  }
  await writePlayerPoolStore(current)
  return current
}

/** Derive watchlist ids + situations map from customByPlayerId. */
export function customToPreferenceShapes(store: PlayerPoolStore): {
  watchlist: number[]
  customSituations: Record<
    number,
    {
      tag: PlayerPoolStore["customByPlayerId"][number]["situationTag"]
      notes: string
    }
  >
} {
  const watchlist: number[] = []
  const customSituations: Record<
    number,
    {
      tag: PlayerPoolStore["customByPlayerId"][number]["situationTag"]
      notes: string
    }
  > = {}

  for (const [idStr, custom] of Object.entries(store.customByPlayerId)) {
    const id = Number(idStr)
    if (custom.isWatchlisted) watchlist.push(id)
    if (custom.situationTag || custom.situationNotes) {
      customSituations[id] = {
        tag: custom.situationTag ?? "none",
        notes: custom.situationNotes ?? "",
      }
    }
  }

  return { watchlist, customSituations }
}
