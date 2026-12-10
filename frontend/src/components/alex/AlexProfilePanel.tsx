import type { Character } from '../../types/api'
import { moodLabels } from '../../utils/character'
import { AlexPortrait } from './AlexPortrait'

interface AlexProfilePanelProps {
  character: Character | null
}

export function AlexProfilePanel({ character }: AlexProfilePanelProps) {
  return (
    <aside className="hidden min-h-0 flex-col border-l border-line bg-panel/30 px-5 py-6 xl:flex">
      <div className="mb-4 flex items-center justify-between">
        <span className="font-mono text-[9px] tracking-[0.2em] text-muted">
          CHARACTER FILE
        </span>
        <span className="font-mono text-[9px] text-muted/50">01</span>
      </div>
      <div className="portrait-stage relative min-h-0 flex-1 overflow-hidden border border-line bg-panel">
        <AlexPortrait />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 via-ink/25 to-transparent px-5 pb-5 pt-20">
          <p className="font-mono text-[9px] tracking-[0.2em] text-accent">
            TOKYO, JAPAN
          </p>
          <p className="mt-1 font-editorial text-3xl text-paper">
            {character?.name ?? 'Alex'}
          </p>
          {character && (
            <p className="mt-1 text-xs text-paper/60">
              {character.age} · {character.city}
            </p>
          )}
        </div>
        <span className="pointer-events-none absolute right-3 top-3 border border-white/15 bg-ink/50 px-2 py-1 font-mono text-[8px] tracking-[0.12em] text-white/70">
          PORTRAIT / 01
        </span>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[9px] tracking-[0.18em] text-muted">
            CURRENT MOOD
          </span>
          <span className="text-xs text-paper">
            {character ? moodLabels[character.currentMood] : '—'}
          </span>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="font-mono text-[9px] tracking-[0.18em] text-muted">
            ENERGY
          </span>
          <span className="font-mono text-[10px] text-paper">
            {character ? `${character.energy}%` : '—'}
          </span>
        </div>
        <div
          aria-label={
            character ? `Energy ${character.energy}%` : 'Energy unavailable'
          }
          className="mt-2 h-1 overflow-hidden bg-panel"
          role="meter"
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={character?.energy ?? 0}
        >
          <div
            className="h-full bg-accent/75 transition-[width]"
            style={{ width: `${character?.energy ?? 0}%` }}
          />
        </div>
      </div>
      <p className="mt-5 font-mono text-[8px] leading-5 tracking-[0.12em] text-muted/45">
        PERSONAL DIGITAL DIARY
        <br />
        AN OPEN PAGE IN TOKYO
      </p>
    </aside>
  )
}
