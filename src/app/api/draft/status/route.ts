import { NextResponse } from "next/server"
import fs from "fs/promises"
import path from "path"

const COOKIE_PATH = path.join(process.cwd(), "espn-cookies.json")

export async function GET() {
  try {
    const stats = await fs.stat(COOKIE_PATH)
    const content = await fs.readFile(COOKIE_PATH, "utf-8")
    const cookies = JSON.parse(content) as { espn_s2: string; swid: string }

    // Mask the sensitive session token
    const maskedS2 = cookies.espn_s2
      ? `${cookies.espn_s2.substring(0, 10)}... [${cookies.espn_s2.length} chars]`
      : "Missing"

    return NextResponse.json({
      status: "Authenticated",
      swid: cookies.swid || "Missing",
      espn_s2: maskedS2,
      lastUpdated: stats.mtime.toLocaleString(),
    })
  } catch (error) {
    return NextResponse.json({
      status: "Unauthenticated",
      error: "No cached cookies found.",
    })
  }
}
