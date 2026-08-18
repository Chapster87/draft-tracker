import { NextResponse } from "next/server"
import type { DraftState } from "@data/draft-state"
import type { DraftSessionMode } from "@data/draft-session"
import {
  autopickCurrentSeat,
  getSessionInfo,
  pauseDraftSession,
  recordDraftPick,
  resetDraftSession,
  resumeDraftSession,
  startDraftSession,
  stopDraftSession,
} from "@data/draft-session"

/** Current draft-session state (for the draft session controls). */
export async function GET() {
  return NextResponse.json((await getSessionInfo()) ?? { active: false })
}

type SessionAction =
  | { action: "start"; mode: DraftSessionMode }
  | { action: "pause" | "resume" | "reset" | "stop" }
  | { action: "record"; playerId: number }
  | { action: "autopick" }

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<SessionAction>

  switch (body.action) {
    case "start": {
      if (await getSessionInfo()) {
        return NextResponse.json(
          { error: "A draft session is already active — stop it first" },
          { status: 400 }
        )
      }
      const mode: DraftSessionMode = body.mode === "manual" ? "manual" : "mock"
      // Seed from the live poll (fetches ESPN with the session cookies); the
      // session manager falls back to a synthetic seed if the fetch fails.
      const origin = new URL(req.url).origin
      await startDraftSession(mode, async () => {
        const res = await fetch(`${origin}/api/draft/poll`)
        if (!res.ok) {
          throw new Error(`Poll failed with status ${res.status}`)
        }
        return (await res.json()) as DraftState
      })
      return NextResponse.json(await getSessionInfo())
    }

    case "record": {
      const playerId = Number(body.playerId)
      if (!Number.isFinite(playerId)) {
        return NextResponse.json(
          { error: "Provide { action: 'record', playerId }" },
          { status: 400 }
        )
      }
      const result = await recordDraftPick(playerId)
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }
      return NextResponse.json(await getSessionInfo())
    }

    case "autopick": {
      const result = await autopickCurrentSeat()
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 })
      }
      return NextResponse.json(await getSessionInfo())
    }

    case "pause":
      await pauseDraftSession()
      return NextResponse.json(await getSessionInfo())

    case "resume":
      await resumeDraftSession()
      return NextResponse.json(await getSessionInfo())

    case "reset":
      await resetDraftSession()
      return NextResponse.json(await getSessionInfo())

    case "stop":
      await stopDraftSession()
      return NextResponse.json({ active: false })

    default:
      return NextResponse.json(
        {
          error:
            "Provide { action: start | record | autopick | pause | resume | reset | stop }",
        },
        { status: 400 }
      )
  }
}
