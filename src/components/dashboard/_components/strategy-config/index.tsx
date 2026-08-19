import { StrategyKey } from "../../../../data/recommendation-engine"
import s from "./style.module.css"

const STRATEGIES: { key: StrategyKey; name: string }[] = [
  { key: "BPA", name: "Best Player Available (BPA)" },
  { key: "ADP", name: "ADP Ranking" },
  { key: "SCARCITY", name: "Positional Scarcity" },
  { key: "SOS", name: "Strength of Schedule" },
  { key: "HERO_RB", name: "Hero RB" },
  { key: "ZERO_RB", name: "Zero RB" },
  { key: "HERO_WR", name: "Hero WR" },
]

export interface StrategyConfigProps {
  strategy: StrategyKey
  onStrategyChange: (strategy: StrategyKey) => void
}

export function StrategyConfig({
  strategy,
  onStrategyChange,
}: StrategyConfigProps) {
  return (
    <div className={s.root}>
      <h4 className={s.title}>Personal Strategy Config</h4>
      <div className={s.list}>
        {STRATEGIES.map((strat) => {
          const isActive = strategy === strat.key
          return (
            <label
              key={strat.key}
              className={isActive ? s.optionActive : s.option}
            >
              <input
                type="radio"
                name="strategy"
                checked={isActive}
                onChange={() => onStrategyChange(strat.key)}
              />
              {strat.name}
            </label>
          )
        })}
      </div>
    </div>
  )
}
