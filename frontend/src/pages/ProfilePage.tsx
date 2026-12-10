import type { ReactNode } from 'react'
import type { Character } from '../types/api'
import { moodLabels } from '../utils/character'
import { AlexPortrait } from '../components/alex/AlexPortrait'
import { CharacterRefreshNotice } from '../components/alex/CharacterRefreshNotice'

interface ProfilePageProps {
  character: Character | null
  characterRefreshing: boolean
  characterRefreshError: string | null
  loading: boolean
  error: string | null
  onRetryCharacterRefresh: () => void
  onRetry: () => void
}

interface ProfileSectionProps {
  eyebrow: string
  title: string
  children: ReactNode
}

function ProfileSection({
  eyebrow,
  title,
  children,
}: ProfileSectionProps) {
  return (
    <section className="border-t border-line py-7 md:py-8">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <div>
          <p className="font-mono text-[9px] tracking-[0.18em] text-accent/75">
            {eyebrow}
          </p>
          <h2 className="mt-2 font-editorial text-2xl text-paper md:text-3xl">
            {title}
          </h2>
        </div>
      </div>
      {children}
    </section>
  )
}

function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm leading-6 text-muted">
      {children}
    </p>
  )
}

function formatEventDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeZone: 'Asia/Tokyo',
  }).format(date)
}

export function ProfilePage({
  character,
  characterRefreshing,
  characterRefreshError,
  loading,
  error,
  onRetryCharacterRefresh,
  onRetry,
}: ProfilePageProps) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-7 md:px-8 md:py-9">
      <div className="mx-auto w-full max-w-[900px]">
        <CharacterRefreshNotice
          error={characterRefreshError}
          onRetry={onRetryCharacterRefresh}
          refreshing={characterRefreshing}
        />
        <div className="mb-7 flex items-center justify-between">
          <p className="font-mono text-[9px] tracking-[0.2em] text-muted">
            CHARACTER FILE
          </p>
          <p className="font-mono text-[9px] tracking-[0.14em] text-muted/55">
            AFTERHOURS / 01
          </p>
        </div>

        {loading ? (
          <div
            aria-label="Loading Alex's profile"
            className="flex min-h-[45vh] items-center justify-center gap-3 text-sm text-muted"
            role="status"
          >
            <span className="size-4 animate-spin rounded-full border border-accent/30 border-t-accent" />
            Opening Alex’s profile…
          </div>
        ) : error ? (
          <div className="flex min-h-[45vh] flex-col items-center justify-center gap-4 text-center">
            <h1 className="font-editorial text-3xl text-paper">
              Profile unavailable
            </h1>
            <p className="max-w-md text-sm leading-6 text-muted">{error}</p>
            <button
              className="rounded-full border border-line px-4 py-2 text-xs text-paper transition-colors hover:border-accent/60"
              onClick={onRetry}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : !character ? (
          <div className="flex min-h-[45vh] items-center justify-center text-center">
            <div>
              <h1 className="font-editorial text-3xl text-paper">
                No profile yet
              </h1>
              <p className="mt-3 text-sm text-muted">
                Alex’s profile is not available.
              </p>
            </div>
          </div>
        ) : (
          <>
            <section className="grid gap-6 border-b border-line pb-8 md:grid-cols-[minmax(180px,250px)_1fr] md:gap-9 md:pb-10">
              <div className="aspect-[4/5] max-h-[360px] overflow-hidden border border-line bg-panel">
                <AlexPortrait />
              </div>
              <div className="flex flex-col justify-end">
                <p className="font-mono text-[9px] tracking-[0.2em] text-accent">
                  {character.city.toUpperCase()} · {character.country.toUpperCase()}
                </p>
                <h1 className="mt-3 font-editorial text-5xl leading-none tracking-tight text-paper md:text-7xl">
                  {character.name}
                </h1>
                <p className="mt-4 text-sm text-muted">
                  {character.age} years old
                </p>
                <div className="mt-6 max-w-xl border-l border-accent/45 pl-4">
                  {character.biography.trim() ? (
                    <p className="text-sm leading-7 text-paper/80">
                      {character.biography}
                    </p>
                  ) : (
                    <EmptyState>No biography has been added yet.</EmptyState>
                  )}
                </div>
              </div>
            </section>

            <ProfileSection eyebrow="WHO SHE IS" title="Character">
              {character.personality.trim() ? (
                <p className="max-w-3xl text-sm leading-7 text-paper/80">
                  {character.personality}
                </p>
              ) : (
                <EmptyState>No character description has been added yet.</EmptyState>
              )}
            </ProfileSection>

            <div className="grid gap-8 md:grid-cols-2 md:gap-10">
              <ProfileSection eyebrow="THINGS SHE LOVES" title="Interests">
                {character.interests.length > 0 ? (
                  <ul className="flex flex-wrap gap-2">
                    {character.interests.map((interest) => (
                      <li
                        className="border border-line px-3 py-2 text-xs text-paper/80"
                        key={interest}
                      >
                        {interest}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState>No interests have been added yet.</EmptyState>
                )}
              </ProfileSection>

              <ProfileSection eyebrow="LITTLE ROUTINES" title="Habits">
                {character.habits.length > 0 ? (
                  <ul className="space-y-3">
                    {character.habits.map((habit) => (
                      <li
                        className="flex gap-3 text-sm leading-6 text-paper/80"
                        key={habit}
                      >
                        <span
                          aria-hidden="true"
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-accent/70"
                        />
                        {habit}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState>No habits have been added yet.</EmptyState>
                )}
              </ProfileSection>
            </div>

            <ProfileSection eyebrow="HER CIRCLE" title="Friends">
              {character.friends.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {character.friends.map((friend) => (
                    <article
                      className="border border-line bg-panel/60 p-5"
                      key={friend.id}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-editorial text-2xl text-paper">
                          {friend.name}
                        </h3>
                        <span className="pt-1 font-mono text-[9px] tracking-[0.12em] text-accent/75">
                          {friend.relationship.toUpperCase()}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {friend.age} years old
                      </p>
                      {friend.biography.trim() ? (
                        <p className="mt-4 text-sm leading-6 text-paper/75">
                          {friend.biography}
                        </p>
                      ) : (
                        <p className="mt-4 text-sm leading-6 text-muted">
                          No biography has been added yet.
                        </p>
                      )}
                      {friend.personality.trim() && (
                        <p className="mt-3 border-t border-line pt-3 text-xs leading-5 text-muted">
                          {friend.personality}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState>No friends have been added to Alex’s profile yet.</EmptyState>
              )}
            </ProfileSection>

            <ProfileSection eyebrow="RECENT CHAPTERS" title="Life events">
              {character.lifeEvents.length > 0 ? (
                <ol className="space-y-0">
                  {character.lifeEvents.map((event) => (
                    <li
                      className="relative border-l border-line pb-7 pl-5 last:pb-0"
                      key={event.id}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -left-[4px] top-1 size-[7px] rounded-full bg-accent"
                      />
                      <p className="font-mono text-[9px] tracking-[0.12em] text-muted">
                        {formatEventDate(event.eventDate)}
                      </p>
                      <h3 className="mt-2 font-editorial text-xl text-paper">
                        {event.title}
                      </h3>
                      {event.description.trim() ? (
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-paper/75">
                          {event.description}
                        </p>
                      ) : (
                        <p className="mt-2 text-sm text-muted">
                          No details have been added for this event.
                        </p>
                      )}
                      {(event.moodEffect || event.energyEffect !== 0) && (
                        <p className="mt-3 font-mono text-[9px] tracking-[0.1em] text-accent/70">
                          {event.moodEffect
                            ? `${moodLabels[event.moodEffect]} mood`
                            : ''}
                          {event.moodEffect && event.energyEffect !== 0
                            ? ' · '
                            : ''}
                          {event.energyEffect !== 0
                            ? `${event.energyEffect > 0 ? '+' : ''}${event.energyEffect} energy`
                            : ''}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <EmptyState>No life events have been recorded yet.</EmptyState>
              )}
            </ProfileSection>
          </>
        )}
      </div>
    </div>
  )
}
