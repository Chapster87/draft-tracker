"use client"

import s from "./style.module.css"

const STAT_MAP: Record<string, { name: string; group: string }> = {
  "3": { name: "Passing Yards", group: "Passing" },
  "4": { name: "Passing TDs", group: "Passing" },
  "56": { name: "Passing Yards", group: "Passing" },
  "57": { name: "Passing TDs", group: "Passing" },
  "101": { name: "Passing TDs", group: "Passing" },
  "121": { name: "Passing TDs", group: "Passing" },
  "123": { name: "Passing INTs", group: "Passing" },
  "132": { name: "Passing INTs", group: "Passing" },
  "133": { name: "Passing INTs", group: "Passing" },
  "134": { name: "Passing INTs", group: "Passing" },
  "135": { name: "Passing INTs", group: "Passing" },
  "136": { name: "Passing INTs", group: "Passing" },
  "24": { name: "Rushing Yards", group: "Rushing" },
  "25": { name: "Rushing TDs", group: "Rushing" },
  "38": { name: "Rushing Yards", group: "Rushing" },
  "102": { name: "Rushing TDs", group: "Rushing" },
  "124": { name: "Rushing Fumbles", group: "Rushing" },
  "125": { name: "Rushing Fumbles", group: "Rushing" },
  "26": { name: "Receptions", group: "Receiving" },
  "42": { name: "Receiving Yards", group: "Receiving" },
  "43": { name: "Receiving TDs", group: "Receiving" },
  "53": { name: "Receptions", group: "Receiving" },
  "103": { name: "Receiving TDs", group: "Receiving" },
  "19": { name: "Interceptions", group: "Team Defense" },
  "63": { name: "Defensive TDs", group: "Team Defense" },
  "88": { name: "Blocked Kicks", group: "Team Defense" },
  "89": { name: "Safeties", group: "Team Defense" },
  "90": { name: "Blocked Kicks", group: "Team Defense" },
  "91": { name: "Team Sack", group: "Team Defense" },
  "92": { name: "Defensive 2PT Return", group: "Team Defense" },
  "93": { name: "Defensive TDs", group: "Team Defense" },
  "104": { name: "Defensive TDs", group: "Team Defense" },
  "106": { name: "Interceptions", group: "Team Defense" },
  "80": { name: "Fumble Recoveries", group: "Team Defense" },
  "109": { name: "Fumble Forced", group: "Team Defense" },
  "129": { name: "Defensive TDs", group: "Team Defense" },
  "201": { name: "Defensive TDs", group: "Team Defense" },
  "206": { name: "Interceptions", group: "Team Defense" },

  "72": { name: "Fumbles Lost", group: "General" },
  "130": { name: "Fumble Recoveries", group: "General" },
  "85": { name: "Punt Return TDs", group: "Special Teams" },
  "86": { name: "Kickoff Return TDs", group: "Special Teams" },
  "198": { name: "Kickoff Return TDs", group: "Special Teams" },
}

const IDP_STAT_IDS = new Set(["95", "96", "97", "98", "99", "209"])

interface ScoringDropdownProps {
  scoringRules: Record<string, number> | undefined
}

export function ScoringDropdown({ scoringRules }: ScoringDropdownProps) {
  if (!scoringRules) return null

  const rules = Object.entries(scoringRules)
    .filter(([statId, points]) => points !== 0 && !IDP_STAT_IDS.has(statId))
    .map(([statId, points]) => ({
      ...STAT_MAP[statId],
      statId,
      points,
    }))
    .filter((rule) => rule.name)

  if (rules.length === 0) return null

  const groups = rules.reduce(
    (acc, rule) => {
      const group = rule.group || "Other"
      if (!acc[group]) acc[group] = []
      acc[group].push(rule)
      return acc
    },
    {} as Record<string, typeof rules>
  )

  return (
    <details className={s.root}>
      <summary className={s.summary}>Scoring rules</summary>
      <div className={s.panel}>
        {Object.entries(groups).map(([group, groupRules]) => (
          <div key={group} className={s.group}>
            <h4 className={s.groupTitle}>{group}</h4>
            {groupRules.map((rule, i) => (
              <div key={i} className={s.rule}>
                <span>{rule.name}</span>
                <span className={s.points}>{rule.points} pts</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </details>
  )
}
