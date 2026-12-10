import { useCallback, useRef, useState } from 'react'
import { AlexHeader } from '../components/alex/AlexHeader'
import { AlexProfilePanel } from '../components/alex/AlexProfilePanel'
import { CharacterRefreshNotice } from '../components/alex/CharacterRefreshNotice'
import { ChatInput } from '../components/chat/ChatInput'
import { MessageList } from '../components/chat/MessageList'
import { AppLayout } from '../layouts/AppLayout'
import { useChat } from '../hooks/useChat'
import type { AppSection } from '../types/navigation'
import { MoodPage } from './MoodPage'
import { NewsPage } from './NewsPage'
import { ProfilePage } from './ProfilePage'
import { SettingsPage, type SettingsPageHandle } from './SettingsPage'

const sectionLabels: Record<AppSection, string> = {
  chat: 'Chat',
  profile: 'Profile',
  mood: 'Mood',
  news: 'News',
  settings: 'Settings',
}

interface ChatPageProps {
  activePage: AppSection
  onNavigate: (page: AppSection) => void
}

export function ChatPage({ activePage, onNavigate }: ChatPageProps) {
  const settingsRef = useRef<SettingsPageHandle>(null)
  const settingsDirtyRef = useRef(false)
  const [pendingPage, setPendingPage] = useState<AppSection | null>(null)
  const [pendingNewChat, setPendingNewChat] = useState(false)
  const [navigationSaving, setNavigationSaving] = useState(false)
  const [navigationError, setNavigationError] = useState<string | null>(null)
  const {
    draft,
    characterRefreshError,
    characterRefreshing,
    clearNewChatError,
    creatingConversation,
    initiativeError,
    initiativeLoading,
    loadError,
    loading,
    messages,
    newChatError,
    pendingMessage,
    retryLoad,
    retryPendingMessage,
    refreshCharacter,
    sendMessage,
    session,
    setDraft,
    startNewChat,
  } = useChat()
  const retryCharacterRefresh = useCallback(() => {
    if (session) {
      void refreshCharacter(session.character.id)
    }
  }, [refreshCharacter, session])

  async function createNewChatAndNavigate() {
    const created = await startNewChat()
    if (created) {
      onNavigate('chat')
    }
  }

  function requestNewChat() {
    if (!session || creatingConversation) {
      return
    }

    if (
      activePage === 'settings' &&
      settingsDirtyRef.current
    ) {
      setPendingPage('chat')
      setPendingNewChat(true)
      setNavigationError(null)
      return
    }

    void createNewChatAndNavigate()
  }

  function requestNavigation(page: AppSection) {
    if (
      page !== activePage &&
      activePage === 'settings' &&
      settingsDirtyRef.current
    ) {
      setPendingPage(page)
      setNavigationError(null)
      return
    }

    onNavigate(page)
  }

  async function saveAndNavigate() {
    if (!pendingPage) {
      return
    }

    setNavigationSaving(true)
    setNavigationError(null)
    const saveResult = await settingsRef.current?.save()
    setNavigationSaving(false)

    if (saveResult !== 'saved') {
      setNavigationError(
        saveResult === 'busy'
          ? 'A save is already in progress. Wait for it to finish before leaving.'
          : 'Could not save your changes. You can try again or leave without saving.',
      )
      return
    }

    const page = pendingPage
    const shouldCreateNewChat = pendingNewChat
    settingsDirtyRef.current = false
    setPendingPage(null)
    setPendingNewChat(false)
    if (shouldCreateNewChat) {
      await createNewChatAndNavigate()
    } else {
      onNavigate(page)
    }
  }

  async function leaveWithoutSaving() {
    if (!pendingPage || navigationSaving) {
      return
    }

    setNavigationSaving(true)
    const page = pendingPage
    const shouldCreateNewChat = pendingNewChat
    const discarded = settingsRef.current?.discard()
    if (!discarded) {
      setNavigationSaving(false)
      setNavigationError(
        'A save is already in progress. Wait for it to finish before leaving.',
      )
      return
    }

    settingsDirtyRef.current = false
    setPendingPage(null)
    setPendingNewChat(false)
    setNavigationError(null)
    if (shouldCreateNewChat) {
      await createNewChatAndNavigate()
    } else {
      onNavigate(page)
    }
    setNavigationSaving(false)
  }

  return (
    <AppLayout
      activePage={activePage}
      aside={
        activePage === 'chat' ? (
          <AlexProfilePanel character={session?.character ?? null} />
        ) : undefined
      }
      creatingChat={creatingConversation}
      disableNewChat={
        !session ||
        loading ||
        creatingConversation ||
        pendingMessage?.status === 'sending'
      }
      newChatError={newChatError}
      onDismissNewChatError={clearNewChatError}
      onNewChat={requestNewChat}
      onNavigate={requestNavigation}
    >
      <div
        aria-hidden={activePage !== 'chat'}
        className={
          activePage === 'chat'
            ? 'flex min-h-0 min-w-0 flex-1 flex-col'
            : 'hidden'
        }
      >
        <AlexHeader character={session?.character ?? null} />
        <CharacterRefreshNotice
          error={characterRefreshError}
          onRetry={retryCharacterRefresh}
          refreshing={characterRefreshing}
        />
        <MessageList
          conversationId={session?.conversation.id ?? null}
          error={loadError}
          initiativeError={initiativeError}
          initiativeLoading={initiativeLoading}
          loading={loading}
          messages={messages}
          onRetryLoad={retryLoad}
          onRetryMessage={retryPendingMessage}
          pendingMessage={pendingMessage}
        />
        <ChatInput
          disabled={
            loading ||
            Boolean(loadError) ||
            !session ||
            Boolean(pendingMessage)
          }
          draft={draft}
          hasError={Boolean(loadError)}
          onDraftChange={setDraft}
          onSend={sendMessage}
        />
      </div>
      {activePage === 'profile' && (
        <ProfilePage
          character={session?.character ?? null}
          characterRefreshError={characterRefreshError}
          characterRefreshing={characterRefreshing}
          error={loadError}
          loading={loading}
          onRetryCharacterRefresh={retryCharacterRefresh}
          onRetry={retryLoad}
        />
      )}
      {activePage === 'mood' && (
        <MoodPage
          character={session?.character ?? null}
          characterRefreshError={characterRefreshError}
          characterRefreshing={characterRefreshing}
          error={loadError}
          loading={loading}
          onRetry={retryLoad}
          onRetryCharacterRefresh={retryCharacterRefresh}
        />
      )}
      {activePage === 'news' && <NewsPage />}
      {activePage === 'settings' && (
        <SettingsPage
          onDirtyChange={(dirty) => {
            settingsDirtyRef.current = dirty
          }}
          onRetrySession={retryLoad}
          ref={settingsRef}
          sessionError={loadError}
          sessionLoading={loading && !session}
          userId={session?.user.id ?? null}
        />
      )}
      {pendingPage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 px-5">
          <section
            aria-labelledby="unsaved-settings-title"
            aria-modal="true"
            className="w-full max-w-md border border-line bg-panel p-6 shadow-2xl"
            role="alertdialog"
          >
            <p className="font-mono text-[9px] tracking-[0.18em] text-accent/75">
              UNSAVED CHANGES
            </p>
            <h2
              className="mt-3 font-editorial text-2xl text-paper"
              id="unsaved-settings-title"
            >
              Save your settings?
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              You have changes that haven’t been saved. Choose what to do
              before opening {sectionLabels[pendingPage]}.
            </p>
            {navigationError && (
              <p className="mt-3 text-sm text-rose-200/85" role="alert">
                {navigationError}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                className="border border-line px-4 py-2 text-xs text-muted transition-colors hover:border-rose-300/40 hover:text-paper disabled:cursor-not-allowed disabled:opacity-45"
                disabled={navigationSaving}
                onClick={leaveWithoutSaving}
                type="button"
              >
                Leave without saving
              </button>
              <button
                className="border border-line px-4 py-2 text-xs text-paper transition-colors hover:border-accent/60 disabled:cursor-not-allowed disabled:opacity-45"
                disabled={navigationSaving}
                onClick={() => {
                  setPendingPage(null)
                  setPendingNewChat(false)
                }}
                type="button"
              >
                Keep editing
              </button>
              <button
                className="border border-accent/40 bg-accent/10 px-4 py-2 text-xs text-paper transition-colors hover:border-accent/80 disabled:cursor-not-allowed disabled:opacity-45"
                disabled={navigationSaving}
                onClick={() => void saveAndNavigate()}
                type="button"
              >
                {navigationSaving ? 'Saving…' : 'Save and leave'}
              </button>
            </div>
          </section>
        </div>
      )}
    </AppLayout>
  )
}
