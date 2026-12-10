import type { Character } from '../../types/api'
import { moodLabels } from '../../utils/character'
import { AlexPortrait } from './AlexPortrait'

interface AlexHeaderProps {
  character: Character | null
}

export function AlexHeader({ character }: AlexHeaderProps) {
  return (
    <header className="flex min-h-[76px] items-center justify-between border-b border-line px-5 py-3 md:min-h-[88px] md:px-8">
      <div className="flex min-w-0 items-center gap-3 md:gap-4">
        <div className="size-11 shrink-0 overflow-hidden rounded-full border border-line bg-panel xl:hidden">
          <AlexPortrait compact />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-editorial text-[25px] leading-none tracking-tight text-paper md:text-[30px]">
              {character?.name ?? 'Alex'}
            </h1>
            <span className="hidden border-l border-line pl-2 font-mono text-[10px] tracking-[0.12em] text-muted sm:inline">
              {character
                ? `${character.age} · ${character.city.toUpperCase()}`
                : 'TOKYO'}
            </span>
          </div>
          <p className="mt-1.5 flex items-center gap-2 text-[11px] text-muted">
            <span className="size-1.5 rounded-full bg-accent" />
            {character
              ? `${moodLabels[character.currentMood]} mood`
              : 'Personal chat'}
            {character && (
              <span className="text-muted/60">
                · {character.energy}% energy
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="text-right">
        <p className="font-mono text-[9px] tracking-[0.16em] text-muted/60">
          DAILY ENTRY
        </p>
        <p className="mt-1 text-[11px] text-muted">TOKYO · JAPAN</p>
      </div>
    </header>
  )
}
