import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useState,
  type FormEvent,
} from 'react'
import { usePreferences } from '../hooks/usePreferences'
import type { UserPreferences } from '../types/api'

interface SettingsPageProps {
  userId: string | null
  sessionLoading: boolean
  sessionError: string | null
  onRetrySession: () => void
  onDirtyChange: (dirty: boolean) => void
}

export interface SettingsPageHandle {
  save: () => Promise<'saved' | 'failed' | 'busy'>
  discard: () => boolean
}

interface PreferenceDraft {
  initiativeLevel: number
  humorLevel: number
  preferredTopics: string[]
}

function hasUnsavedChanges(
  preferences: UserPreferences | null,
  draft: PreferenceDraft | null,
  pendingTopic = '',
): boolean {
  if (!preferences || !draft) {
    return false
  }

  const preferenceChanged =
    draft.initiativeLevel !== preferences.initiativeLevel ||
    draft.humorLevel !== preferences.humorLevel ||
    draft.preferredTopics.length !== preferences.preferredTopics.length ||
    draft.preferredTopics.some(
      (topic, index) => topic !== preferences.preferredTopics[index],
    )
  const topic = pendingTopic.trim()
  const newTopicPending =
    topic.length > 0 &&
    !draft.preferredTopics.some(
      (savedTopic) => savedTopic.toLowerCase() === topic.toLowerCase(),
    )

  return preferenceChanged || newTopicPending
}

function toDraft(preferences: UserPreferences): PreferenceDraft {
  return {
    initiativeLevel: preferences.initiativeLevel,
    humorLevel: preferences.humorLevel,
    preferredTopics: [...preferences.preferredTopics],
  }
}

function formatUpdatedAt(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return 'Update time unavailable'
  }

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function PreferenceSlider({
  id,
  label,
  description,
  value,
  min,
  max,
  onChange,
  disabled,
}: {
  id: string
  label: string
  description: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  disabled: boolean
}) {
  return (
    <div className="border-b border-line py-6 last:border-b-0">
      <div className="flex items-start justify-between gap-5">
        <div>
          <label className="text-sm text-paper" htmlFor={id}>
            {label}
          </label>
          <p className="mt-1 max-w-lg text-xs leading-5 text-muted">
            {description}
          </p>
        </div>
        <output
          className="shrink-0 font-mono text-sm text-accent"
          htmlFor={id}
        >
          {value}
          <span className="text-muted">/{max}</span>
        </output>
      </div>
      <input
        className="mt-5 h-1.5 w-full cursor-pointer accent-accent"
        disabled={disabled}
        id={id}
        max={max}
        min={min}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        type="range"
        value={value}
      />
      <div
        aria-hidden="true"
        className="mt-1 flex justify-between font-mono text-[9px] text-muted/60"
      >
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  )
}

export const SettingsPage = forwardRef<
  SettingsPageHandle,
  SettingsPageProps
>(function SettingsPage(
  {
    userId,
    sessionLoading,
    sessionError,
    onRetrySession,
    onDirtyChange,
  },
  ref,
) {
  const {
    error,
    load,
    loading,
    notice,
    preferences,
    reset,
    saving,
    update,
  } = usePreferences(userId)
  const [editedDraft, setEditedDraft] = useState<{
    source: UserPreferences
    value: PreferenceDraft
  } | null>(null)
  const [topicInput, setTopicInput] = useState('')
  const [topicError, setTopicError] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const draft = preferences
    ? editedDraft?.source === preferences
      ? editedDraft.value
      : toDraft(preferences)
    : null
  const isDirty = hasUnsavedChanges(preferences, draft, topicInput)

  const saveDraft = useCallback(async () => {
    if (!draft || !preferences) {
      return 'failed'
    }

    const topic = topicInput.trim()
    const draftToSave =
      topic &&
      !draft.preferredTopics.some(
        (savedTopic) => savedTopic.toLowerCase() === topic.toLowerCase(),
      )
        ? { ...draft, preferredTopics: [...draft.preferredTopics, topic] }
        : draft

    if (!hasUnsavedChanges(preferences, draftToSave)) {
      return 'saved'
    }

    if (saving) {
      return 'busy'
    }

    const didSave = await update(draftToSave)
    if (didSave) {
      setTopicInput('')
      setTopicError(null)
      onDirtyChange(false)
      return 'saved'
    }
    return 'failed'
  }, [draft, onDirtyChange, preferences, saving, topicInput, update])

  const discardDraft = useCallback(() => {
    if (saving) {
      return false
    }

    setEditedDraft(null)
    setTopicInput('')
    setTopicError(null)
    onDirtyChange(false)
    return true
  }, [onDirtyChange, saving])

  useImperativeHandle(
    ref,
    () => ({ save: saveDraft, discard: discardDraft }),
    [discardDraft, saveDraft],
  )

  if (sessionLoading) {
    return (
      <div
        aria-label="Loading user session"
        className="flex min-h-0 flex-1 items-center justify-center gap-3 text-sm text-muted"
        role="status"
      >
        <span className="size-4 animate-spin rounded-full border border-accent/30 border-t-accent" />
        Preparing your settings…
      </div>
    )
  }

  if (sessionError || !userId) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-editorial text-3xl text-paper">
          Settings unavailable
        </h1>
        <p className="max-w-md text-sm leading-6 text-muted">
          {sessionError ?? 'Your user session could not be loaded.'}
        </p>
        <button
          className="border border-line px-4 py-2 text-xs text-paper transition-colors hover:border-accent/60"
          onClick={onRetrySession}
          type="button"
        >
          Try again
        </button>
      </section>
    )
  }

  if (loading) {
    return (
      <div
        aria-label="Loading saved preferences"
        className="flex min-h-0 flex-1 items-center justify-center gap-3 text-sm text-muted"
        role="status"
      >
        <span className="size-4 animate-spin rounded-full border border-accent/30 border-t-accent" />
        Reading your saved preferences…
      </div>
    )
  }

  if (!preferences || !draft) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-editorial text-3xl text-paper">
          Preferences unavailable
        </h1>
        <p className="max-w-md text-sm leading-6 text-muted">
          {error ?? 'Your saved preferences are not available right now.'}
        </p>
        <button
          className="border border-line px-4 py-2 text-xs text-paper transition-colors hover:border-accent/60"
          onClick={() => void load()}
          type="button"
        >
          Try again
        </button>
      </section>
    )
  }

  const currentPreferences = preferences
  const currentDraft = draft

  function changeDraft(value: PreferenceDraft) {
    setEditedDraft({ source: currentPreferences, value })
    onDirtyChange(hasUnsavedChanges(currentPreferences, value, topicInput))
  }

  function addTopic() {
    const topic = topicInput.trim()

    if (!topic) {
      setTopicError('Enter a topic before adding it.')
      return
    }

    if (
      currentDraft.preferredTopics.some(
        (savedTopic) => savedTopic.toLowerCase() === topic.toLowerCase(),
      )
    ) {
      setTopicError('That topic is already in your list.')
      return
    }

    changeDraft({
      ...currentDraft,
      preferredTopics: [...currentDraft.preferredTopics, topic],
    })
    setTopicInput('')
    setTopicError(null)
  }

  async function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await saveDraft()
  }

  async function resetPreferences() {
    const didReset = await reset()
    if (didReset) {
      setConfirmReset(false)
      setTopicInput('')
      setTopicError(null)
      onDirtyChange(false)
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-7 md:px-8 md:py-9">
      <div className="mx-auto w-full max-w-[820px]">
        <header className="mb-8">
          <p className="font-mono text-[9px] tracking-[0.2em] text-muted">
            YOUR SPACE
          </p>
          <h1 className="mt-3 font-editorial text-4xl text-paper md:text-5xl">
            Settings
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
            Shape how Alex talks with you. These preferences are saved to your
            account and inform her responses.
          </p>
        </header>

        {error && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-rose-300/20 bg-rose-300/5 px-4 py-3"
            role="alert"
          >
            <p className="text-sm text-paper/80">{error}</p>
            <button
              className="text-xs text-accent underline decoration-accent/40 underline-offset-4"
              onClick={() => void load()}
              type="button"
            >
              Reload preferences
            </button>
          </div>
        )}

        {notice && (
          <p
            className="mb-5 border border-accent/20 bg-accent/5 px-4 py-3 text-sm text-paper/80"
            role="status"
          >
            {notice}
          </p>
        )}

        <form onSubmit={(event) => void savePreferences(event)}>
          <section aria-labelledby="conversation-style-heading">
            <div className="border-b border-line pb-4">
              <p className="font-mono text-[9px] tracking-[0.18em] text-accent/75">
                CONVERSATION STYLE
              </p>
              <h2
                className="mt-2 font-editorial text-2xl text-paper"
                id="conversation-style-heading"
              >
                How we talk
              </h2>
            </div>

            <PreferenceSlider
              description="How often Alex takes the lead, asks questions, and suggests topics. At 0, separate initiative messages are disabled."
              id="initiative-level"
              label="Initiative"
              max={10}
              min={0}
              disabled={saving}
              onChange={(initiativeLevel) =>
                changeDraft({ ...currentDraft, initiativeLevel })
              }
              value={currentDraft.initiativeLevel}
            />
            <PreferenceSlider
              description="A lower level keeps the conversation more serious; a higher level leaves more room for playful humor."
              id="humor-level"
              label="Humor"
              max={10}
              min={1}
              disabled={saving}
              onChange={(humorLevel) =>
                changeDraft({ ...currentDraft, humorLevel })
              }
              value={currentDraft.humorLevel}
            />
          </section>

          <section
            aria-labelledby="preferred-topics-heading"
            className="mt-8 border-t border-line pt-7"
          >
            <p className="font-mono text-[9px] tracking-[0.18em] text-accent/75">
              WHAT MATTERS TO YOU
            </p>
            <h2
              className="mt-2 font-editorial text-2xl text-paper"
              id="preferred-topics-heading"
            >
              Preferred topics
            </h2>
            <p className="mt-2 max-w-xl text-xs leading-5 text-muted">
              Alex can use these topics when choosing what to talk about. You
              can also add topics naturally in chat.
            </p>

            {currentDraft.preferredTopics.length > 0 ? (
              <ul className="mt-5 flex flex-wrap gap-2">
                {currentDraft.preferredTopics.map((topic, index) => (
                  <li
                    className="inline-flex max-w-full items-center gap-2 border border-line bg-panel px-3 py-2 text-xs text-paper/80"
                    key={`${topic}-${index}`}
                  >
                    <span className="break-all">{topic}</span>
                    <button
                      aria-label={`Remove ${topic}`}
                      className="shrink-0 text-muted transition-colors hover:text-accent"
                      disabled={saving}
                      onClick={() =>
                        changeDraft({
                          ...currentDraft,
                          preferredTopics: currentDraft.preferredTopics.filter(
                            (_, topicIndex) => topicIndex !== index,
                          ),
                        })
                      }
                      type="button"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 border-l border-line pl-4 text-sm text-muted">
                No preferred topics saved yet.
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="new-topic">
                Add a preferred topic
              </label>
              <input
                autoComplete="off"
                className="min-w-0 flex-1 border border-line bg-panel px-4 py-3 text-sm text-paper outline-none placeholder:text-muted/55 focus:border-accent/60"
                id="new-topic"
                disabled={saving}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    addTopic()
                  }
                }}
                onChange={(event) => {
                  const value = event.currentTarget.value
                  setTopicInput(value)
                  setTopicError(null)
                  onDirtyChange(
                    hasUnsavedChanges(currentPreferences, currentDraft, value),
                  )
                }}
                placeholder="Add a topic"
                value={topicInput}
              />
              <button
                className="border border-line px-4 py-3 text-xs text-paper transition-colors hover:border-accent/60"
                disabled={saving}
                onClick={addTopic}
                type="button"
              >
                Add topic
              </button>
            </div>
            {topicError && (
              <p className="mt-2 text-xs text-rose-200/80" role="alert">
                {topicError}
              </p>
            )}
          </section>

          <div className="mt-8 flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-mono text-[9px] text-muted/65">
              LAST UPDATED · {formatUpdatedAt(preferences.updatedAt)}
            </p>
            <button
              className="border border-accent/40 bg-accent/10 px-5 py-3 text-xs text-paper transition-colors hover:border-accent/80 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={!isDirty || saving}
              type="submit"
            >
              {saving ? 'Saving…' : 'Save preferences'}
            </button>
          </div>
        </form>

        <section
          aria-labelledby="reset-heading"
          className="mt-12 border-t border-line pt-7"
        >
          <p className="font-mono text-[9px] tracking-[0.18em] text-muted">
            START AGAIN
          </p>
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                className="font-editorial text-2xl text-paper"
                id="reset-heading"
              >
                Reset adaptation
              </h2>
              <p className="mt-2 max-w-lg text-xs leading-5 text-muted">
                Restore initiative and humor to 5, and clear all preferred
                topics. This change is saved immediately.
              </p>
            </div>
            <button
              className="shrink-0 border border-line px-4 py-3 text-xs text-muted transition-colors hover:border-rose-300/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-45"
              disabled={saving}
              onClick={() => setConfirmReset(true)}
              type="button"
            >
              Reset adaptation
            </button>
          </div>
        </section>
      </div>

      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 px-5">
          <section
            aria-labelledby="confirm-reset-title"
            aria-modal="true"
            className="w-full max-w-md border border-line bg-panel p-6 shadow-2xl"
            role="alertdialog"
          >
            <p className="font-mono text-[9px] tracking-[0.18em] text-accent/75">
              CONFIRM RESET
            </p>
            <h2
              className="mt-3 font-editorial text-2xl text-paper"
              id="confirm-reset-title"
            >
              Reset your adaptation?
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              Initiative and humor will return to 5, and all preferred topics
              will be removed. This cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="border border-line px-4 py-2 text-xs text-paper transition-colors hover:border-accent/60 disabled:opacity-45"
                disabled={saving}
                onClick={() => setConfirmReset(false)}
                type="button"
              >
                Keep settings
              </button>
              <button
                className="border border-rose-300/30 bg-rose-300/5 px-4 py-2 text-xs text-paper transition-colors hover:border-rose-300/60 disabled:cursor-not-allowed disabled:opacity-45"
                disabled={saving}
                onClick={() => void resetPreferences()}
                type="button"
              >
                {saving ? 'Resetting…' : 'Reset preferences'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
})
