import s from "./style.module.css"

export interface LeagueScoringProps {
  isPpr: boolean
  receptionPoints: number
  numTeams: number
  onChange: (fields: {
    isPpr?: boolean
    receptionPoints?: number
    numTeams?: number
  }) => void
}

export function LeagueScoring({
  isPpr,
  receptionPoints,
  numTeams,
  onChange,
}: LeagueScoringProps) {
  return (
    <div className={s.root}>
      <h4 className={s.title}>League Scoring Weighting</h4>
      <div className={s.fields}>
        <label className={s.checkLabel}>
          <input
            type="checkbox"
            checked={isPpr}
            onChange={(e) => {
              const val = e.target.checked
              onChange({
                isPpr: val,
                receptionPoints: val ? 1.0 : 0.0,
              })
            }}
          />
          Enable PPR Scoring
        </label>

        {isPpr && (
          <div className={s.nestedField}>
            <span className={s.fieldLabel}>Points Per Reception:</span>
            <select
              className={s.select}
              value={receptionPoints}
              onChange={(e) =>
                onChange({ receptionPoints: parseFloat(e.target.value) })
              }
            >
              <option value="1.0">1.0 (Full PPR)</option>
              <option value="0.5">0.5 (Half PPR)</option>
              <option value="1.5">1.5 (TE Premium)</option>
            </select>
          </div>
        )}

        <div className={s.field}>
          <span className={s.fieldLabel}>Number of Teams:</span>
          <input
            className={s.input}
            type="number"
            min={8}
            max={16}
            value={numTeams}
            onChange={(e) =>
              onChange({ numTeams: parseInt(e.target.value) || 12 })
            }
          />
        </div>
      </div>
    </div>
  )
}
