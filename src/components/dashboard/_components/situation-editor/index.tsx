import { Player } from "../../../../data/recommendation-engine"
import s from "./style.module.css"

export interface SituationEditorProps {
  playerName: string | null
  editTag: Player["situationTag"]
  editNotes: string
  onTagChange: (tag: Player["situationTag"]) => void
  onNotesChange: (notes: string) => void
  onSave: () => void
  onCancel: () => void
}

export function SituationEditor({
  playerName,
  editTag,
  editNotes,
  onTagChange,
  onNotesChange,
  onSave,
  onCancel,
}: SituationEditorProps) {
  return (
    <div className={s.root}>
      <h4 className={s.title}>Situation & News Editor</h4>
      {playerName === null ? (
        <p className={s.hint}>
          💡 Click any player&apos;s name in the tables or cards to edit their
          notes, transfer situation, or injury status.
        </p>
      ) : (
        <div className={s.form}>
          <p className={s.editing}>Editing: {playerName}</p>

          <label className={s.field}>
            <span className={s.fieldLabel}>Situation Tag:</span>
            <select
              className={s.select}
              value={editTag}
              onChange={(e) =>
                onTagChange(e.target.value as Player["situationTag"])
              }
            >
              <option value="none">None (Standard)</option>
              <option value="new-situation">New Situation / Transfer</option>
              <option value="injury">Injury (Caution)</option>
              <option value="suspension">Suspension (Penalty)</option>
              <option value="news-event">News Event / Hype</option>
            </select>
          </label>

          <label className={s.field}>
            <span className={s.fieldLabel}>Custom Notes:</span>
            <textarea
              className={s.textarea}
              value={editNotes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="e.g. Traded; WR1 on team."
            />
          </label>

          <div className={s.actions}>
            <button type="button" className={s.saveButton} onClick={onSave}>
              Save
            </button>
            <button type="button" className={s.cancelButton} onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
