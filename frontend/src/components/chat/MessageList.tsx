import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react'
import { AlexPortrait } from '../alex/AlexPortrait'
import type { Message } from '../../types/api'
import type { PendingMessage } from '../../types/chat'
import { formatMessageTime } from '../../utils/chat'

interface MessageListProps {
  conversationId: string | null
  error: string | null
  initiativeError: string | null
  initiativeLoading: boolean
  loading: boolean
  messages: Message[]
  pendingMessage: PendingMessage | null
  onRetryLoad: () => void
  onRetryMessage: () => void
}

export function MessageList({
  conversationId,
  error,
  initiativeError,
  initiativeLoading,
  loading,
  messages,
  pendingMessage,
  onRetryLoad,
  onRetryMessage,
}: MessageListProps) {
  const scrollContainerRef = useRef<HTMLElement>(null)
  const messageContentRef = useRef<HTMLDivElement>(null)
  const lastConversationIdRef = useRef<string | null>(null)
  const previousLoadingRef = useRef(loading)
  const initialScrollPendingRef = useRef(true)
  const shouldStickToBottomRef = useRef(true)

  const scrollToBottom = useCallback((behavior: 'auto' | 'smooth' = 'auto') => {
    const container = scrollContainerRef.current
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior })
    }
  }, [])

  useLayoutEffect(() => {
    const conversationChanged =
      lastConversationIdRef.current !== conversationId
    const finishedLoading = previousLoadingRef.current && !loading
    lastConversationIdRef.current = conversationId
    previousLoadingRef.current = loading

    if (conversationChanged || finishedLoading) {
      initialScrollPendingRef.current = conversationId !== null
      shouldStickToBottomRef.current = true
    }

    if (loading || !conversationId) {
      return
    }

    if (initialScrollPendingRef.current) {
      scrollToBottom()
      initialScrollPendingRef.current = false
    } else if (shouldStickToBottomRef.current) {
      scrollToBottom('smooth')
    }
  }, [
    conversationId,
    initiativeLoading,
    loading,
    messages.length,
    pendingMessage?.status,
    scrollToBottom,
  ])

  useEffect(() => {
    const container = scrollContainerRef.current
    const content = messageContentRef.current
    if (!container || !content || typeof ResizeObserver === 'undefined') {
      return
    }

    let frame: number | null = null
    const observer = new ResizeObserver(() => {
      if (!shouldStickToBottomRef.current || frame !== null) {
        return
      }

      frame = window.requestAnimationFrame(() => {
        frame = null
        if (shouldStickToBottomRef.current) {
          scrollToBottom()
        }
      })
    })

    observer.observe(container)
    observer.observe(content)

    return () => {
      observer.disconnect()
      if (frame !== null) {
        window.cancelAnimationFrame(frame)
      }
    }
  }, [scrollToBottom])

  return (
    <section
      aria-label="Chat messages"
      aria-live="polite"
      className="chat-scroll min-h-0 flex-1 overflow-y-auto px-5 py-7 md:px-8 md:py-10"
      onScroll={(event) => {
        const container = event.currentTarget
        const distanceFromBottom =
          container.scrollHeight - container.scrollTop - container.clientHeight
        shouldStickToBottomRef.current = distanceFromBottom <= 96
      }}
      ref={scrollContainerRef}
    >
      <div
        className="mx-auto flex min-h-full w-full max-w-[760px] flex-col"
        ref={messageContentRef}
      >
        <div className="mb-9 flex items-center gap-3">
          <span className="h-px flex-1 bg-line" />
          <span className="font-mono text-[9px] tracking-[0.18em] text-muted/60">
            TOKYO · PERSONAL LOG
          </span>
          <span className="h-px flex-1 bg-line" />
        </div>

        {loading ? (
          <div
            aria-label="Loading conversation"
            className="flex flex-1 items-center justify-center gap-3 text-sm text-muted"
            role="status"
          >
            <span className="size-4 animate-spin rounded-full border border-accent/30 border-t-accent" />
            Opening your diary…
          </div>
        ) : error ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="font-editorial text-2xl text-paper">
              The diary is unavailable
            </p>
            <p className="max-w-sm text-sm leading-6 text-muted">{error}</p>
            <button
              className="rounded-full border border-line px-4 py-2 text-xs text-paper transition-colors hover:border-accent/60"
              onClick={onRetryLoad}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {initiativeError && (
              <p
                className="mb-6 border-l border-line py-1 pl-4 text-xs leading-5 text-muted"
                role="status"
              >
                Alex couldn’t start the conversation just now. You can still
                send her a message. <span className="text-muted/70">{initiativeError}</span>
              </p>
            )}

            {messages.length === 0 && !pendingMessage && (
              <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
                <p className="font-mono text-[9px] tracking-[0.22em] text-accent/80">
                  A QUIET PLACE TO BEGIN
                </p>
                <h2 className="mt-4 max-w-md font-editorial text-3xl leading-tight text-paper md:text-4xl">
                  Leave a note for Alex.
                </h2>
                <p className="mt-3 max-w-xs text-sm leading-6 text-muted">
                  Your conversation will find its place in this little corner
                  of Tokyo.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-7">
              {messages.map((message) => {
                const isUser = message.role === 'USER'
                return (
                  <article
                    className={`message-enter flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}
                    key={message.id}
                  >
                    <div
                      className={`max-w-[88%] md:max-w-[78%] ${isUser ? 'border-r-2 border-accent/60 bg-panel px-5 py-4 md:px-6' : 'border-l border-line py-1 pl-5 md:pl-6'}`}
                    >
                      <div
                        className={`mb-2 flex items-center gap-2 font-mono text-[9px] tracking-[0.15em] ${isUser ? 'justify-end text-muted' : 'text-accent/80'}`}
                      >
                        <span>{isUser ? 'YOU' : 'ALEX'}</span>
                        <span className="text-muted/50">
                          {formatMessageTime(message.createdAt)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-[14px] leading-7 text-paper/90 md:text-[15px]">
                        {message.content}
                      </p>
                    </div>
                  </article>
                )
              })}
            </div>

            {pendingMessage && (
              <article className="message-enter mt-7 flex w-full justify-end">
                <div className="max-w-[88%] border-r-2 border-accent/60 bg-panel px-5 py-4 md:max-w-[78%] md:px-6">
                  <p className="mb-2 text-right font-mono text-[9px] tracking-[0.15em] text-muted">
                    YOU
                  </p>
                  <p className="whitespace-pre-wrap break-words text-[14px] leading-7 text-paper/90 md:text-[15px]">
                    {pendingMessage.content}
                  </p>
                  <div className="mt-3 flex items-center justify-end gap-3 text-xs">
                    {pendingMessage.status === 'error' ? (
                      <>
                        <span className="max-w-[240px] text-right text-rose-300/80">
                          {pendingMessage.error}
                        </span>
                        <button
                          className="shrink-0 text-accent underline decoration-accent/40 underline-offset-4 hover:text-paper"
                          onClick={onRetryMessage}
                          type="button"
                        >
                          Retry
                        </button>
                      </>
                    ) : pendingMessage.status === 'processing' ? (
                      <button
                        className="shrink-0 text-accent underline decoration-accent/40 underline-offset-4 hover:text-paper"
                        onClick={onRetryMessage}
                        type="button"
                      >
                        Check again
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            )}

            {(initiativeLoading ||
              pendingMessage?.status === 'sending' ||
              pendingMessage?.status === 'processing') && (
              <div
                aria-label="Alex печатает"
                className="message-enter mt-7 flex items-center gap-3"
                role="status"
              >
                <div className="size-8 shrink-0 overflow-hidden rounded-full border border-line bg-panel">
                  <AlexPortrait compact />
                </div>
                <div className="flex items-center gap-2 text-sm text-muted">
                  <span>Alex печатает</span>
                  <span aria-hidden="true" className="flex items-center gap-1">
                    {[0, 1, 2].map((index) => (
                      <span
                        className="size-1.5 animate-bounce rounded-full bg-accent/80"
                        key={index}
                        style={{ animationDelay: `${index * 140}ms` }}
                      />
                    ))}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
