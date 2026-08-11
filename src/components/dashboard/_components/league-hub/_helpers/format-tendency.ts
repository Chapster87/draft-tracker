import type { FantasyPosition } from "../../../../../data/draft-history"
import type {
  ManagerTendencyProfile,
  TendencySignalA,
  TendencySignalB,
  TendencySignalD,
  TendencySignalStatus,
} from "../../../../../data/tendencies"

export type TendencyLineKey = "A" | "B" | "D"

export type FormattedTendencyLine = {
  key: TendencyLineKey
  title: string
  text: string
  status: TendencySignalStatus | "missing"
}

const TITLES: Record<TendencyLineKey, string> = {
  A: "Early-round mix",
  B: "Reach vs ADP",
  D: "Late-round habits",
}

function pct(share: number): string {
  return `${Math.round(share * 100)}%`
}

function picksLabel(n: number): string {
  const rounded = Math.abs(n) < 10 ? Number(n.toFixed(1)) : Math.round(n)
  const abs = Math.abs(rounded)
  const unit = abs === 1 ? "pick" : "picks"
  return `${abs} ${unit}`
}

/** Positive delta = drafted earlier than board ADP. */
function describeReach(delta: number): string {
  const mag = Math.abs(delta)
  if (mag < 1.5) return "usually drafts right around board ADP"
  if (delta > 0) {
    if (mag >= 8)
      return `tends to reach a lot (about ${picksLabel(delta)} ahead of ADP)`
    if (mag >= 3)
      return `tends to reach (about ${picksLabel(delta)} ahead of ADP)`
    return `slight reacher (about ${picksLabel(delta)} ahead of ADP)`
  }
  if (mag >= 8)
    return `very patient — often waits (about ${picksLabel(delta)} later than ADP)`
  if (mag >= 3)
    return `patient drafter (about ${picksLabel(delta)} later than ADP)`
  return `slight value hunter (about ${picksLabel(delta)} later than ADP)`
}

function mixPhrase(
  topPositions: FantasyPosition[],
  positionShare: Partial<Record<FantasyPosition, number>>,
  limit = 3
): string | null {
  const tops = topPositions.slice(0, limit)
  if (tops.length === 0) return null

  if (tops.length === 1) {
    const pos = tops[0]
    return `mostly ${pos} (${pct(positionShare[pos] ?? 0)})`
  }

  const lead = tops.slice(0, 2)
  const leadNames = lead.join(" and ")
  const detail = tops
    .map((pos) => `${pos} ${pct(positionShare[pos] ?? 0)}`)
    .join(", ")

  // e.g. "heavy on RB and WR (RB 48%, WR 31%, TE 12%)"
  const weight = (positionShare[tops[0]] ?? 0) >= 0.4 ? "heavy on" : "leans"
  return `${weight} ${leadNames} (${detail})`
}

function coverageNote(status: TendencySignalStatus): string {
  return status === "partial" ? " Some picks are missing position data." : ""
}

export function formatSignalA(
  a: TendencySignalA | null | undefined
): FormattedTendencyLine {
  if (!a || a.status === "empty" || a.scoredPicks <= 0) {
    return {
      key: "A",
      title: TITLES.A,
      text: "Not enough early-round history to scout yet.",
      status: a?.status ?? "empty",
    }
  }

  const mix = mixPhrase(a.topPositions, a.positionShare)
  const text = mix
    ? `Early board ${mix}.${coverageNote(a.status)}`
    : `Early rounds look mixed across positions.${coverageNote(a.status)}`

  return { key: "A", title: TITLES.A, text: text.trim(), status: a.status }
}

export function formatSignalB(
  b: TendencySignalB | null | undefined
): FormattedTendencyLine {
  if (!b || b.status === "empty" || b.meanReachDelta == null) {
    return {
      key: "B",
      title: TITLES.B,
      text: "No board ADP match yet — reach vs value is unavailable.",
      status: b?.status ?? "empty",
    }
  }

  let text = describeReach(b.meanReachDelta) + "."

  if (
    b.meanEarlyRoundReachDelta != null &&
    Math.abs(b.meanEarlyRoundReachDelta - b.meanReachDelta) >= 2
  ) {
    if (b.meanEarlyRoundReachDelta > b.meanReachDelta + 1.5) {
      text += ` More aggressive early (${picksLabel(b.meanEarlyRoundReachDelta)} ahead of ADP on average).`
    } else if (b.meanEarlyRoundReachDelta < b.meanReachDelta - 1.5) {
      text += ` Calmer early (about ${picksLabel(b.meanEarlyRoundReachDelta)} later than ADP).`
    } else {
      text += ` Early rounds: ${describeReach(b.meanEarlyRoundReachDelta)}.`
    }
  }

  if (b.status === "partial") {
    text += " Based on partial ADP coverage."
  }

  return { key: "B", title: TITLES.B, text, status: b.status }
}

export function formatSignalD(
  d: TendencySignalD | null | undefined
): FormattedTendencyLine {
  if (!d || d.status === "empty" || d.eligiblePicks <= 0) {
    return {
      key: "D",
      title: TITLES.D,
      text: "Not enough late-round history to scout yet.",
      status: d?.status ?? "empty",
    }
  }

  const parts: string[] = []

  // Late skill mix — K/DST timing called out separately below
  const skillTops = (d.topPositions ?? []).filter(
    (p) => p === "QB" || p === "RB" || p === "WR" || p === "TE"
  )
  const mix = mixPhrase(skillTops, d.positionShare ?? {}, 3)
  if (mix) {
    parts.push(`Late picks ${mix}`)
  }

  if (d.handcuffCount > 0) {
    parts.push(
      d.handcuffCount === 1
        ? "took 1 handcuff"
        : `took ${d.handcuffCount} handcuffs`
    )
  }

  if (d.meanKRound != null) {
    parts.push(`usually grabs K around rd ${Math.round(d.meanKRound)}`)
  }
  if (d.meanDstRound != null) {
    parts.push(`DST around rd ${Math.round(d.meanDstRound)}`)
  }

  if (d.autoDraftLateRate != null && d.autoDraftLateRate >= 0.15) {
    parts.push(`autopilots about ${pct(d.autoDraftLateRate)} of late picks`)
  }

  if (parts.length === 0) {
    return {
      key: "D",
      title: TITLES.D,
      text: "Late sample is too thin to summarize cleanly.",
      status: d.status,
    }
  }

  let text = parts[0]!.charAt(0).toUpperCase() + parts[0]!.slice(1)
  if (parts.length === 2) {
    text += `, and ${parts[1]}.`
  } else if (parts.length > 2) {
    text +=
      "; " +
      parts.slice(1, -1).join("; ") +
      "; and " +
      parts[parts.length - 1] +
      "."
  } else {
    text += "."
  }

  if (d.status === "partial") {
    text += " Some late picks are missing position data."
  }

  return { key: "D", title: TITLES.D, text, status: d.status }
}

/** Three scannable lines for a manager card (missing profile → empty lines). */
export function formatTendencyLines(
  profile: ManagerTendencyProfile | null | undefined
): FormattedTendencyLine[] {
  if (!profile) {
    return (["A", "B", "D"] as const).map((key) => ({
      key,
      title: TITLES[key],
      text: "No tendency profile for this seat yet.",
      status: "missing" as const,
    }))
  }

  return [
    formatSignalA(profile.A),
    formatSignalB(profile.B),
    formatSignalD(profile.D),
  ]
}
