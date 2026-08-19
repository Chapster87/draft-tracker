"use client"

import {
  useOpponentPredictions,
  type OpponentPredictionsInputs,
} from "../../_hooks/use-opponent-predictions"
import s from "./style.module.css"

export interface PredictionsPanelProps {
  inputs: OpponentPredictionsInputs
  targetTeamId: number
  habitWeight: number
  onHabitWeightChange: (habitWeight: number) => void
}

const TAG_CLASS: Record<string, string> = {
  Reacher: s.tagReacher,
  "On autopilot": s.tagAutopilot,
  "Need-driven": s.tagNeed,
  "Habit-driven": s.tagHabit,
  "Best available": s.tagBest,
  Unknown: s.tagUnknown,
}

function TagChip({ tag, confidence }: { tag: string; confidence: string }) {
  return (
    <span className={`${s.tag} ${TAG_CLASS[tag] ?? s.tagUnknown}`}>
      {tag} · {confidence}
    </span>
  )
}

/** In-draft opponent pick predictions: strategy tags, projected next picks,
 *  likely players for the on-clock seat and the next few seats. */
export function PredictionsPanel({
  inputs,
  targetTeamId,
  habitWeight,
  onHabitWeightChange,
}: PredictionsPanelProps) {
  const data = useOpponentPredictions(inputs)
  const {
    onClock,
    predictions,
    nextPicks,
    pickOrder,
    teamLabels,
    teamNames,
    currentPick,
  } = data

  const heading = (
    <>
      <h4 className={s.heading}>In-Draft Predictions</h4>
      <p className={s.blurb}>
        Live opponent strategy tags, projected next picks, and likely players —
        refreshed from picks so far and each manager's A/B/D tendencies.
      </p>
    </>
  )

  if (!onClock) {
    return (
      <div>
        {heading}
        <div className={s.empty}>
          No draft activity yet — start or resume a draft session, then
          predictions appear here for the team on the clock.
        </div>
      </div>
    )
  }

  const upcoming = data.window.slice(1)
  const top = onClock.prediction.projected[0]
  const others = pickOrder
    .filter((id) => id !== onClock.teamId)
    .sort((a, b) => (nextPicks[a] ?? 0) - (nextPicks[b] ?? 0))

  return (
    <div>
      {heading}

      <div className={s.dial}>
        <label className={s.dialLabel} htmlFor="habit-weight">
          Habit weight <strong>{habitWeight}</strong>
          <span className={s.muted}>0 = needs only · 8 = habit rules</span>
        </label>
        <input
          id="habit-weight"
          type="range"
          min={0}
          max={8}
          step={0.5}
          value={habitWeight}
          onChange={(e) => onHabitWeightChange(Number(e.target.value))}
        />
      </div>

      <div className={s.heroWrap}>
        <div className={s.hero}>
          <div className={s.heroHeader}>
            <div>
              <div className={s.heroKicker}>
                Pick {currentPick} · on the clock
              </div>
              <div className={s.heroTeam}>
                {teamNames[onClock.teamId]}
                {onClock.teamId === targetTeamId ? " (you)" : ""}
              </div>
            </div>
            <TagChip
              tag={onClock.prediction.tag.tag}
              confidence={onClock.prediction.tag.confidence}
            />
          </div>

          <div className={s.heroReasons}>
            {onClock.prediction.tag.reasons.map((r) => (
              <div key={r} className={s.reason}>
                {r}
              </div>
            ))}
          </div>

          <div className={s.projection}>
            <div className={s.sectionLabel}>Projected next pick</div>
            {onClock.prediction.projected.slice(0, 2).map((p) => (
              <div key={p.pos} className={s.projRow}>
                <strong>{p.pos}</strong>
                <span className={s.projScore}>score {p.score.toFixed(1)}</span>
                <span className={s.projReasons}>{p.reasons.join(" · ")}</span>
              </div>
            ))}
          </div>

          <div className={s.likely}>
            <div className={s.sectionLabel}>
              Likely {top?.pos ?? ""} for {teamLabels[onClock.teamId]}
            </div>
            {onClock.likely.note ? (
              <div className={s.note}>{onClock.likely.note}</div>
            ) : null}
            {onClock.likely.top.map((p) => (
              <div key={p.id} className={s.playerRow}>
                <strong>{p.name}</strong>
                <span className={s.muted}>
                  {p.position} · {p.team}
                </span>
                <span className={s.muted}>ADP {p.adp ?? "—"}</span>
              </div>
            ))}
            {onClock.likely.scarcity ? (
              <div className={s.warn}>{onClock.likely.scarcity}</div>
            ) : null}
            {onClock.likely.watch.length > 0 ? (
              <div className={s.watch}>
                <div className={s.sectionLabel}>Reach targets to watch</div>
                {onClock.likely.watch.map((w) => (
                  <div key={w.player.id} className={s.playerRow}>
                    <strong>{w.player.name}</strong>
                    <span className={s.muted}>{w.player.position}</span>
                    <span className={s.muted}>
                      reach +{Math.round(w.reachDelta)}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            {onClock.prediction.flags.length > 0 ? (
              <div className={s.flags}>
                {onClock.prediction.flags.map((f) => (
                  <span key={f} className={s.flag}>
                    {f}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {upcoming.length > 0 ? (
          <div className={s.nextUp}>
            <div className={s.sectionLabel}>Next {upcoming.length} picks</div>
            {upcoming.map((seat) => (
              <div key={seat.pick} className={s.nextCard}>
                <div className={s.nextHeader}>
                  <span className={s.nextPick}>Pick {seat.pick}</span>
                  <strong className={s.nextTeam}>
                    {teamNames[seat.teamId]}
                    {seat.teamId === targetTeamId ? " (you)" : ""}
                  </strong>
                  <TagChip
                    tag={seat.prediction.tag.tag}
                    confidence={seat.prediction.tag.confidence}
                  />
                </div>
                <div className={s.nextReasons}>
                  {seat.prediction.tag.reasons.map((r) => (
                    <span key={r} className={s.muted}>
                      {r}
                    </span>
                  ))}
                </div>
                <div className={s.nextProj}>
                  → {seat.prediction.projected[0]?.pos ?? "—"}
                  <span className={s.muted}>
                    {" "}
                    {seat.prediction.projected[0]?.reasons.join(" · ") ?? ""}
                  </span>
                </div>
                <div className={s.nextPlayers}>
                  {seat.likely.top.map((p) => (
                    <div key={p.id} className={s.playerRow}>
                      <strong>{p.name}</strong>
                      <span className={s.muted}>
                        {p.position} · {p.team}
                      </span>
                      <span className={s.muted}>ADP {p.adp ?? "—"}</span>
                    </div>
                  ))}
                  {seat.likely.scarcity ? (
                    <div className={s.warn}>{seat.likely.scarcity}</div>
                  ) : null}
                  {seat.prediction.flags.map((f) => (
                    <span key={f} className={s.flag}>
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className={s.strip}>
          <div className={s.sectionLabel}>Rest of the field</div>
          <div className={s.stripRow}>
            {others.map((id) => (
              <div key={id} className={s.stripChip} title={teamNames[id]}>
                <span className={s.stripTeam}>{teamLabels[id]}</span>
                <TagChip
                  tag={predictions[id].tag.tag}
                  confidence={predictions[id].tag.confidence}
                />
                <span className={s.muted}>pick {nextPicks[id] ?? "—"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
