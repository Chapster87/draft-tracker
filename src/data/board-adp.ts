import fs from "fs/promises"
import path from "path"

export type BoardAdpSource = "ffc-ppr-12team" | "espn-ppr-top-300"

export interface SeasonBoardAdpMeta {
  type?: string
  teams?: number
  rounds?: number
  total_drafts?: number
  start_date?: string
  end_date?: string
}

export interface SeasonBoardAdp {
  seasonId: number
  source: BoardAdpSource | string
  extractedAt: string
  meta?: SeasonBoardAdpMeta
  /** ESPN playerId (string keys) → board ADP. */
  boardAdpByPlayerId: Record<string, number>
  skipped?: Array<{
    listRank?: number
    rank?: number
    name: string
    team: string
    position: string
    boardAdp?: number
    reason: string
  }>
}

function seasonPath(seasonId: number): string {
  return path.join(process.cwd(), "data", "board-adp", `${seasonId}.json`)
}

/** Read one extracted season table, or null if missing. */
export async function readSeasonBoardAdp(
  seasonId: number
): Promise<SeasonBoardAdp | null> {
  try {
    const raw = await fs.readFile(seasonPath(seasonId), "utf-8")
    return JSON.parse(raw) as SeasonBoardAdp
  } catch {
    return null
  }
}

/**
 * ESPN playerId → board ADP for a season.
 * Empty object when the extract file is absent (caller treats as no board data).
 */
export async function readBoardAdpMap(
  seasonId: number
): Promise<Record<number, number>> {
  const season = await readSeasonBoardAdp(seasonId)
  if (!season?.boardAdpByPlayerId) return {}

  const out: Record<number, number> = {}
  for (const [idStr, adp] of Object.entries(season.boardAdpByPlayerId)) {
    const id = Number(idStr)
    const value = Number(adp)
    if (!Number.isFinite(id) || !Number.isFinite(value)) continue
    out[id] = value
  }
  return out
}

/** List season ids that have a local extract file. */
export async function listBoardAdpSeasonIds(): Promise<number[]> {
  const dir = path.join(process.cwd(), "data", "board-adp")
  try {
    const names = await fs.readdir(dir)
    return names
      .filter((n) => /^\d+\.json$/.test(n))
      .map((n) => Number(n.replace(/\.json$/, "")))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b)
  } catch {
    return []
  }
}
