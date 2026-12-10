import type { FormEvent, KeyboardEvent } from 'react'
import { useRef } from 'react'

interface ChatInputProps {
  draft: string
  disabled: boolean
  hasError: boolean
  onDraftChange: (value: string) => void
  onSend: (content: string) => void
}

export function ChatInput({
  draft,
  disabled,
  hasError,
  onDraftChange,
  onSend,
}: ChatInputProps) {
  const formRef = useRef<HTMLFormElement>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = draft.trim()
    if (content && !disabled) {
      onSend(content)
    }
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      formRef.current?.requestSubmit()
    }
  }

  return (
    <footer className="border-t border-line px-5 py-4 md:px-8 md:py-5">
      <form
        className="mx-auto flex max-w-[760px] items-end gap-3 border-b border-line pb-2 focus-within:border-accent/70"
        onSubmit={handleSubmit}
        ref={formRef}
      >
        <label className="sr-only" htmlFor="message">
          Write a message to Alex
        </label>
        <textarea
          className="max-h-32 min-h-11 flex-1 resize-none bg-transparent py-2 text-sm leading-6 text-paper outline-none placeholder:text-muted/60 disabled:cursor-not-allowed"
          disabled={disabled}
          id="message"
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder={
            hasError
              ? 'Reconnect to continue…'
              : 'Write what’s on your mind…'
          }
          value={draft}
        />
        <button
          aria-label="Send message"
          className="mb-1 flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:bg-panel disabled:text-muted"
          disabled={disabled || !draft.trim()}
          type="submit"
        >
          <svg
            aria-hidden="true"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
      <p className="mx-auto mt-3 max-w-[760px] text-[10px] text-muted/55">
        Enter to send · Shift + Enter for a new line
      </p>
    </footer>
  )
}
