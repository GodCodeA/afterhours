import type { ReactNode } from 'react'
import { MainNavigation } from '../components/navigation/MainNavigation'
import type { AppSection } from '../types/navigation'

interface AppLayoutProps {
  activePage: AppSection
  children: ReactNode
  aside?: ReactNode
  creatingChat: boolean
  disableNewChat: boolean
  newChatError: string | null
  onDismissNewChatError: () => void
  onNewChat: () => void
  onNavigate: (page: AppSection) => void
}

export function AppLayout({
  activePage,
  children,
  aside,
  creatingChat,
  disableNewChat,
  newChatError,
  onDismissNewChatError,
  onNewChat,
  onNavigate,
}: AppLayoutProps) {
  return (
    <div className="grid h-dvh min-h-[480px] grid-cols-1 overflow-hidden bg-ink text-paper md:grid-cols-[68px_minmax(0,1fr)] xl:grid-cols-[68px_minmax(0,1fr)_320px]">
      <MainNavigation
        activePage={activePage}
        creatingChat={creatingChat}
        disableNewChat={disableNewChat}
        onNewChat={onNewChat}
        onNavigate={onNavigate}
      />
      <main className="flex min-h-0 min-w-0 flex-col pb-[68px] md:col-start-2 md:pb-0">
        {newChatError && (
          <div
            className="flex shrink-0 items-start justify-between gap-4 border-b border-rose-300/20 bg-panel px-5 py-3 text-sm text-paper/85 md:px-8"
            role="alert"
          >
            <p className="leading-6">
              Couldn’t create a new chat. You’re still in your current
              conversation. {newChatError}
            </p>
            <button
              aria-label="Dismiss new chat error"
              className="shrink-0 text-muted transition-colors hover:text-paper"
              onClick={onDismissNewChatError}
              type="button"
            >
              ×
            </button>
          </div>
        )}
        {children}
      </main>
      {aside}
    </div>
  )
}
