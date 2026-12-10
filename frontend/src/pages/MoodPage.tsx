import { CharacterRefreshNotice } from '../components/alex/CharacterRefreshNotice'
import type { Character, MoodType } from '../types/api'
import { moodLabels } from '../utils/character'

interface MoodPageProps {
  character: Character | null
  characterRefreshing: boolean
  characterRefreshError: string | null
  error: string | null
  loading: boolean
  onRetry: () => void
  onRetryCharacterRefresh: () => void
}

function clampEnergy(energy: number): number {
  return Math.min(100, Math.max(0, energy))
}

function formatMoodLogTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return 'Time unavailable'
  }

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Tokyo',
  }).format(date)
}

function MoodLabel({ mood }: { mood: MoodType }) {
  return (
    <span className="inline-flex items-center gap-2 border border-accent/25 bg-accent/5 px-3 py-1.5 text-xs text-accent">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
      {moodLabels[mood]}
    </span>
  )
}

function EnergyMeter({
  energy,
  label,
}: {
  energy: number
  label: string
}) {
  const value = clampEnergy(energy)

  return (
    <div
      aria-label={`${label}: ${value}%`}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={value}
      className="h-2 overflow-hidden bg-panel"
      role="meter"
    >
      <div
        className="h-full bg-accent/75 transition-[width]"
        style={{ width: `${value}%` }}
      />
    </div>
  )
}

export function MoodPage({
  character,
  characterRefreshing,
  characterRefreshError,
  error,
  loading,
  onRetry,
  onRetryCharacterRefresh,
}: MoodPageProps) {
  if (loading) {
    return (
      <div
        aria-label="Loading Alex’s mood"
        className="flex min-h-0 flex-1 items-center justify-center gap-3 text-sm text-muted"
        role="status"
      >
        <span className="size-4 animate-spin rounded-full border border-accent/30 border-t-accent" />
        Reading Alex’s mood…
      </div>
    )
  }

  if (error) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="font-editorial text-3xl text-paper">Mood unavailable</p>
        <p className="max-w-md text-sm leading-6 text-muted">{error}</p>
        <button
          className="rounded-full border border-line px-4 py-2 text-xs text-paper transition-colors hover:border-accent/60"
          onClick={onRetry}
          type="button"
        >
          Try again
        </button>
      </section>
    )
  }

  if (!character) {
    return (
      <section className="flex min-h-0 flex-1 items-center justify-center px-6 text-center">
        <div>
          <h1 className="font-editorial text-3xl text-paper">
            No mood data yet
          </h1>
          <p className="mt-3 text-sm text-muted">
            Alex’s mood is not available.
          </p>
        </div>
      </section>
    )
  }

  const currentEnergy = clampEnergy(character.energy)
  const currentMoodLog = character.moodHistory.find(
    (entry) =>
      entry.mood === character.currentMood &&
      clampEnergy(entry.energy) === currentEnergy,
  )

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-7 md:px-8 md:py-9">
      <div className="mx-auto w-full max-w-[900px]">
        <CharacterRefreshNotice
          error={characterRefreshError}
          onRetry={onRetryCharacterRefresh}
          refreshing={characterRefreshing}
        />
        <div className="mb-8 flex items-center justify-between">
          <div>
            <p className="font-mono text-[9px] tracking-[0.2em] text-muted">
              DAILY STATE
            </p>
            <h1 className="mt-3 font-editorial text-4xl text-paper md:text-5xl">
              Mood
            </h1>
          </div>
          <p className="text-right font-mono text-[9px] tracking-[0.14em] text-muted/55">
            {character.name.toUpperCase()}
            <br />
            {character.city.toUpperCase()}
          </p>
        </div>

        <section
          aria-label="Alex’s current mood"
          className="grid gap-8 border-y border-line py-7 md:grid-cols-[minmax(0,1.2fr)_minmax(220px,0.8fr)] md:gap-12 md:py-9"
        >
          <div>
            <p className="font-mono text-[9px] tracking-[0.18em] text-accent/75">
              RIGHT NOW
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <h2 className="font-editorial text-4xl leading-none text-paper md:text-6xl">
                {moodLabels[character.currentMood]}
              </h2>
              <MoodLabel mood={character.currentMood} />
            </div>
            <div className="mt-6 border-l border-accent/45 pl-4">
              <p className="font-mono text-[9px] tracking-[0.16em] text-muted">
                WHAT’S BEHIND IT
              </p>
              <p className="mt-2 max-w-lg text-sm leading-6 text-paper/75">
                {currentMoodLog?.reason.trim() ||
                  'No reason has been recorded for Alex’s current mood.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-center border-t border-line pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
            <div className="mb-3 flex items-baseline justify-between">
              <p className="font-mono text-[9px] tracking-[0.18em] text-muted">
                ENERGY
              </p>
              <p className="font-editorial text-3xl text-paper">
                {currentEnergy}
                <span className="ml-1 text-base text-muted">%</span>
              </p>
            </div>
            <EnergyMeter energy={currentEnergy} label="Current energy" />
            <p className="mt-3 text-xs leading-5 text-muted">
              Current energy level from Alex’s character record.
            </p>
          </div>
        </section>

        <section className="pt-8 md:pt-10">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[9px] tracking-[0.18em] text-accent/75">
                RECORDED CHANGES
              </p>
              <h2 className="mt-2 font-editorial text-2xl text-paper md:text-3xl">
                Mood history
              </h2>
            </div>
            <span className="font-mono text-[9px] text-muted/55">
              {character.moodHistory.length} ENTRIES
            </span>
          </div>

          {character.moodHistory.length > 0 ? (
            <ol className="border-t border-line">
              {character.moodHistory.map((entry) => {
                const energy = clampEnergy(entry.energy)

                return (
                  <li
                    className="grid gap-4 border-b border-line py-5 md:grid-cols-[minmax(130px,0.8fr)_minmax(180px,1fr)_minmax(180px,1.2fr)] md:items-center md:gap-6"
                    key={entry.id}
                  >
                    <div>
                      <MoodLabel mood={entry.mood} />
                      <p className="mt-2 font-mono text-[9px] text-muted">
                        {formatMoodLogTime(entry.createdAt)}
                      </p>
                    </div>
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-mono text-[9px] tracking-[0.12em] text-muted">
                          ENERGY
                        </span>
                        <span className="font-mono text-xs text-paper/80">
                          {energy}%
                        </span>
                      </div>
                      <EnergyMeter
                        energy={energy}
                        label={`Historical energy on ${formatMoodLogTime(entry.createdAt)}`}
                      />
                    </div>
                    <p className="text-sm leading-6 text-paper/70">
                      {entry.reason.trim() || 'No reason was recorded.'}
                    </p>
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className="border-t border-line py-6 text-sm leading-6 text-muted">
              No mood changes have been recorded yet.
            </p>
          )}
          <p className="mt-4 text-[10px] leading-5 text-muted/55">
            Showing the five most recent mood records available from Alex’s
            profile.
          </p>
        </section>
      </div>
    </div>
  )
}
