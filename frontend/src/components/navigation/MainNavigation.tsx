import type { ReactNode } from 'react'
import type { AppSection } from '../../types/navigation'

const navigation = [
  { label: 'Chat', icon: 'chat', section: 'chat' },
  { label: 'Profile', icon: 'profile', section: 'profile' },
  { label: 'Mood', icon: 'mood', section: 'mood' },
  { label: 'News', icon: 'news', section: 'news' },
  { label: 'Settings', icon: 'settings', section: 'settings' },
] as const

type NavigationIconName = (typeof navigation)[number]['icon']

const iconPaths: Record<NavigationIconName, ReactNode> = {
  chat: <path d="M5 5.5h14v10H9l-4 3v-13Z" />,
  profile: (
    <>
      <circle cx="12" cy="8" r="3" />
      <path d="M5.5 19a6.5 6.5 0 0 1 13 0" />
    </>
  ),
  mood: (
    <>
      <path d="M4 13h3l2-5 4 9 2-5h5" />
      <circle cx="12" cy="12" r="9" />
    </>
  ),
  news: (
    <>
      <path d="M5 5h14v14H5z" />
      <path d="M8 9h8M8 12h8M8 15h5" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h16M4 17h16" />
      <circle cx="9" cy="7" r="2" />
      <circle cx="15" cy="17" r="2" />
    </>
  ),
}

function NavigationIcon({ name }: { name: NavigationIconName }) {
  return (
    <svg
      aria-hidden="true"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
      viewBox="0 0 24 24"
    >
      {iconPaths[name]}
    </svg>
  )
}

interface MainNavigationProps {
  activePage: AppSection
  creatingChat: boolean
  disableNewChat: boolean
  onNewChat: () => void
  onNavigate: (page: AppSection) => void
}

export function MainNavigation({
  activePage,
  creatingChat,
  disableNewChat,
  onNewChat,
  onNavigate,
}: MainNavigationProps) {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex h-[68px] items-center justify-around border-t border-line bg-ink/95 px-2 backdrop-blur md:static md:row-start-1 md:flex md:h-full md:flex-col md:justify-start md:gap-3 md:border-r md:border-t-0 md:bg-ink md:px-0 md:py-5 md:backdrop-blur-none"
    >
      <button
        aria-label="AfterHours home"
        className="hidden font-editorial text-xl text-accent md:mb-8 md:block"
        onClick={() => onNavigate('chat')}
        type="button"
      >
        ah.
      </button>
      <button
        aria-busy={creatingChat}
        aria-label="New chat"
        className="flex size-11 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-accent/30 bg-accent/10 text-accent transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-45 md:mb-2 md:size-10"
        disabled={disableNewChat}
        onClick={onNewChat}
        title={creatingChat ? 'Creating chat…' : 'New chat'}
        type="button"
      >
        {creatingChat ? (
          <span
            aria-hidden="true"
            className="size-5 animate-spin rounded-full border border-accent/30 border-t-accent"
          />
        ) : (
          <svg
            aria-hidden="true"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.7"
            viewBox="0 0 24 24"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        )}
        <span className="text-[9px] md:hidden">
          {creatingChat ? 'Creating…' : 'New chat'}
        </span>
      </button>
      {navigation.map((item) => (
        <button
          aria-current={activePage === item.section ? 'page' : undefined}
          aria-label={item.label}
          className={`nav-item flex size-11 shrink-0 flex-col items-center justify-center gap-1 rounded-xl transition-colors md:size-10 ${activePage === item.section ? 'bg-panel text-accent' : 'text-muted hover:bg-panel hover:text-paper'}`}
          key={item.label}
          onClick={() => onNavigate(item.section)}
          title={item.label}
          type="button"
        >
          <NavigationIcon name={item.icon} />
          <span className="text-[9px] md:hidden">{item.label}</span>
        </button>
      ))}
      <span className="mt-auto hidden pb-1 font-mono text-[9px] tracking-[0.2em] text-muted/60 md:block">
        AH
      </span>
    </nav>
  )
}
