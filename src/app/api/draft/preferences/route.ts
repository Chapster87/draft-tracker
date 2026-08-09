import { NextResponse } from "next/server"
import fs from "fs/promises"
import path from "path"

const PREFERENCES_PATH = path.join(process.cwd(), "user-draft-preferences.json")

interface PreferencesData {
  strategy: string
  isPpr: boolean
  receptionPoints: number
  numTeams: number
  watchlist: number[]
  customSituations: Record<number, { tag: string; notes: string }>
}

const DEFAULT_PREFS: PreferencesData = {
  strategy: "BPA",
  isPpr: true,
  receptionPoints: 1.0,
  numTeams: 12,
  watchlist: [103, 203],
  customSituations: {}
}

async function readPreferences(): Promise<PreferencesData> {
  try {
    const data = await fs.readFile(PREFERENCES_PATH, "utf-8")
    return JSON.parse(data)
  } catch {
    // If the file doesn't exist, write the defaults and return them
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
    return NextResponse.json(prefs)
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
      strategy: incoming.strategy !== undefined ? incoming.strategy : current.strategy,
      isPpr: incoming.isPpr !== undefined ? incoming.isPpr : current.isPpr,
      receptionPoints: incoming.receptionPoints !== undefined ? incoming.receptionPoints : current.receptionPoints,
      numTeams: incoming.numTeams !== undefined ? incoming.numTeams : current.numTeams,
      watchlist: incoming.watchlist !== undefined ? incoming.watchlist : current.watchlist,
      customSituations: incoming.customSituations !== undefined ? incoming.customSituations : current.customSituations
    }

    await writePreferences(updated)
    return NextResponse.json({ success: true, preferences: updated })
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to save preferences", details: error.message },
      { status: 500 }
    )
  }
}
