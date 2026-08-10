import { NextResponse } from "next/server"
import fs from "fs/promises"
import path from "path"
import {
  customToPreferenceShapes,
  readPlayerPoolStore,
  syncCustomSituations,
  syncWatchlist,
} from "../../../../data/player-store"

const PREFERENCES_PATH = path.join(process.cwd(), "user-draft-preferences.json")

/** Strategy / league prefs only — player overlays live in espn-player-pool.json */
interface PreferencesData {
  strategy: string
  isPpr: boolean
  receptionPoints: number
  numTeams: number
}

const DEFAULT_PREFS: PreferencesData = {
  strategy: "BPA",
  isPpr: true,
  receptionPoints: 1.0,
  numTeams: 12,
}

async function readPreferences(): Promise<PreferencesData> {
  try {
    const data = await fs.readFile(PREFERENCES_PATH, "utf-8")
    const parsed = JSON.parse(data) as Partial<PreferencesData>
    return {
      strategy: parsed.strategy ?? DEFAULT_PREFS.strategy,
      isPpr: parsed.isPpr ?? DEFAULT_PREFS.isPpr,
      receptionPoints: parsed.receptionPoints ?? DEFAULT_PREFS.receptionPoints,
      numTeams: parsed.numTeams ?? DEFAULT_PREFS.numTeams,
    }
  } catch {
    await writePreferences(DEFAULT_PREFS)
    return DEFAULT_PREFS
  }
}

async function writePreferences(prefs: PreferencesData): Promise<void> {
  await fs.writeFile(PREFERENCES_PATH, JSON.stringify(prefs, null, 2), "utf-8")
}

export async function GET() {
  try {
    const prefs = await readPreferences()
    const playerStore = await readPlayerPoolStore()
    const { watchlist, customSituations } =
      customToPreferenceShapes(playerStore)

    return NextResponse.json({
      ...prefs,
      watchlist,
      customSituations,
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to read preferences", details: error.message },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  try {
    const incoming = await request.json()
    const current = await readPreferences()

    const updated: PreferencesData = {
      strategy:
        incoming.strategy !== undefined ? incoming.strategy : current.strategy,
      isPpr: incoming.isPpr !== undefined ? incoming.isPpr : current.isPpr,
      receptionPoints:
        incoming.receptionPoints !== undefined
          ? incoming.receptionPoints
          : current.receptionPoints,
      numTeams:
        incoming.numTeams !== undefined ? incoming.numTeams : current.numTeams,
    }

    await writePreferences(updated)

    if (incoming.watchlist !== undefined) {
      await syncWatchlist(incoming.watchlist as number[])
    }
    if (incoming.customSituations !== undefined) {
      await syncCustomSituations(
        incoming.customSituations as Parameters<typeof syncCustomSituations>[0]
      )
    }

    const playerStore = await readPlayerPoolStore()
    const { watchlist, customSituations } =
      customToPreferenceShapes(playerStore)

    return NextResponse.json({
      success: true,
      preferences: {
        ...updated,
        watchlist,
        customSituations,
      },
    })
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to save preferences", details: error.message },
      { status: 500 }
    )
  }
}
