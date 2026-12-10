import { useCallback, useEffect, useRef, useState } from 'react'
import {
  api,
  getOrCreateChatSession,
  persistConversationId,
} from '../services/api'
import type { ChatSession, Message } from '../types/api'
import type { PendingMessage } from '../types/chat'
import { getErrorMessage } from '../utils/chat'

function appendMessages(current: Message[], incoming: Message[]): Message[] {
  const knownIds = new Set(current.map((message) => message.id))
  return [
    ...current,
    ...incoming.filter((message) => !knownIds.has(message.id)),
  ]
}

export function useChat() {
  const [session, setSession] = useState<ChatSession | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [characterRefreshing, setCharacterRefreshing] = useState(false)
  const [characterRefreshError, setCharacterRefreshError] = useState<
    string | null
  >(null)
  const [initiativeLoading, setInitiativeLoading] = useState(false)
  const [initiativeAllowed, setInitiativeAllowed] = useState(false)
  const [initiativeError, setInitiativeError] = useState<string | null>(null)
  const [creatingConversation, setCreatingConversation] = useState(false)
  const [newChatError, setNewChatError] = useState<string | null>(null)
  const [pendingMessage, setPendingMessage] =
    useState<PendingMessage | null>(null)
  const sendingRef = useRef(false)
  const creatingConversationRef = useRef(false)
  const activeConversationIdRef = useRef<string | null>(null)
  const attemptedInitiativesRef = useRef(new Set<string>())
  const characterRefreshRef = useRef<Promise<void> | null>(null)
  const refreshAgainRef = useRef(false)

  const refreshCharacter = useCallback((expectedCharacterId: string) => {
    if (!expectedCharacterId) {
      return Promise.resolve()
    }

    if (characterRefreshRef.current) {
      refreshAgainRef.current = true
      return characterRefreshRef.current
    }

    const request = (async () => {
      setCharacterRefreshing(true)
      try {
        do {
          refreshAgainRef.current = false
          try {
            const character = await api.getCharacter()
            if (character.id !== expectedCharacterId) {
              throw new Error('The character response did not match Alex')
            }
            setSession((current) =>
              current?.character.id === expectedCharacterId
                ? { ...current, character }
                : current,
            )
            setCharacterRefreshError(null)
          } catch (error) {
            setCharacterRefreshError(getErrorMessage(error))
          }
        } while (refreshAgainRef.current)
      } finally {
        setCharacterRefreshing(false)
        characterRefreshRef.current = null
      }
    })()

    characterRefreshRef.current = request
    return request
  }, [])

  const startInitiative = useCallback(async (loadedSession: ChatSession) => {
    const { conversation, user } = loadedSession
    const conversationId = conversation.id
    const hasMessages = conversation.messages.some(
      (message) => message.role !== 'SYSTEM',
    )

    if (
      !user.id ||
      !conversationId ||
      hasMessages ||
      attemptedInitiativesRef.current.has(conversationId)
    ) {
      return
    }

    attemptedInitiativesRef.current.add(conversationId)
    const attemptKey = `afterhours.initiative-attempt.${conversationId}`
    try {
      if (window.sessionStorage.getItem(attemptKey) === '1') {
        return
      }
      window.sessionStorage.setItem(attemptKey, '1')
    } catch (error) {
      setInitiativeError(getErrorMessage(error))
      return
    }

    setInitiativeAllowed(false)
    void api
      .getPreferences(user.id)
      .then((preferences) => {
        if (activeConversationIdRef.current === conversationId) {
          setInitiativeAllowed(preferences.initiativeLevel > 0)
        }
      })
      .catch(() => {
        if (activeConversationIdRef.current === conversationId) {
          setInitiativeAllowed(false)
        }
      })

    setInitiativeError(null)
    setInitiativeLoading(true)

    try {
      const result = await api.initiateConversation(conversationId)
      if (result) {
        if (activeConversationIdRef.current === conversationId) {
          setMessages((current) => appendMessages(current, [result]))
          void refreshCharacter(loadedSession.character.id)
        }
      } else {
        window.sessionStorage.removeItem(attemptKey)
      }
    } catch (error) {
      if (activeConversationIdRef.current === conversationId) {
        setInitiativeError(getErrorMessage(error))
      }
    } finally {
      if (activeConversationIdRef.current === conversationId) {
        setInitiativeLoading(false)
      }
    }
  }, [refreshCharacter])

  const receiveSession = useCallback(
    (loadedSession: ChatSession) => {
      activeConversationIdRef.current = loadedSession.conversation.id
      setSession(loadedSession)
      setMessages(
        loadedSession.conversation.messages.filter(
          (message) => message.role !== 'SYSTEM',
        ),
      )
      setLoading(false)
      void startInitiative(loadedSession)
    },
    [startInitiative],
  )

  const receiveLoadError = useCallback((error: unknown) => {
    setLoadError(getErrorMessage(error))
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void getOrCreateChatSession()
      .then((loadedSession) => {
        if (active) {
          receiveSession(loadedSession)
        }
      })
      .catch((error: unknown) => {
        if (active) {
          receiveLoadError(error)
        }
      })

    return () => {
      active = false
    }
  }, [receiveLoadError, receiveSession])

  const retryLoad = useCallback(() => {
    setLoading(true)
    setLoadError(null)
    void getOrCreateChatSession()
      .then(receiveSession)
      .catch(receiveLoadError)
  }, [receiveLoadError, receiveSession])

  const startNewChat = useCallback(async (): Promise<boolean> => {
    if (
      !session ||
      creatingConversationRef.current ||
      sendingRef.current
    ) {
      return false
    }

    creatingConversationRef.current = true
    setCreatingConversation(true)
    setNewChatError(null)

    try {
      const conversation = await api.createConversation(
        session.user.id,
        session.character.id,
      )

      if (
        conversation.userId !== session.user.id ||
        conversation.characterId !== session.character.id
      ) {
        throw new Error(
          'The server returned a conversation for a different user or character',
        )
      }

      persistConversationId(conversation.id)
      const newSession: ChatSession = {
        ...session,
        conversation: { ...conversation, messages: [] },
      }

      activeConversationIdRef.current = conversation.id
      setSession(newSession)
      setMessages([])
      setDraft('')
      setLoadError(null)
      setPendingMessage(null)
      setInitiativeError(null)
      setInitiativeLoading(false)
      void startInitiative(newSession)
      return true
    } catch (error) {
      setNewChatError(getErrorMessage(error))
      return false
    } finally {
      creatingConversationRef.current = false
      setCreatingConversation(false)
    }
  }, [session, startInitiative])

  const sendPendingMessage = useCallback(
    async (pending: PendingMessage) => {
      if (!session || sendingRef.current) {
        return
      }

      sendingRef.current = true
      setPendingMessage({ ...pending, status: 'sending', error: undefined })

      try {
        let response = await api.sendMessage(
          session.conversation.id,
          pending.content,
          pending.idempotencyKey,
        )
        let retries = 0

        while (response.status === 'processing' && retries < 3) {
          setPendingMessage({ ...pending, status: 'processing' })
          const waitSeconds = Math.min(
            Math.max(response.retryAfterSeconds ?? 2, 1),
            10,
          )
          await new Promise((resolve) => {
            window.setTimeout(resolve, waitSeconds * 1000)
          })
          response = await api.sendMessage(
            session.conversation.id,
            pending.content,
            pending.idempotencyKey,
          )
          retries += 1
        }

        if (response.status === 'processing') {
          setPendingMessage({ ...pending, status: 'processing' })
          return
        }

        if (
          activeConversationIdRef.current !== session.conversation.id
        ) {
          return
        }

        setMessages((current) =>
          appendMessages(current, [
            response.data.userMessage,
            response.data.characterMessage,
          ]),
        )
        setDraft('')
        setPendingMessage(null)
        void refreshCharacter(session.character.id)
      } catch (error) {
        if (activeConversationIdRef.current === session.conversation.id) {
          setPendingMessage({
            ...pending,
            status: 'error',
            error: getErrorMessage(error),
          })
        }
      } finally {
        sendingRef.current = false
      }
    },
    [refreshCharacter, session],
  )

  const sendMessage = useCallback(
    (content: string) => {
      if (!session || sendingRef.current) {
        return
      }

      setDraft('')
      setInitiativeError(null)
      void sendPendingMessage({
        content,
        idempotencyKey: crypto.randomUUID(),
        status: 'sending',
      })
    },
    [sendPendingMessage, session],
  )

  const retryPendingMessage = useCallback(() => {
    if (pendingMessage) {
      void sendPendingMessage(pendingMessage)
    }
  }, [pendingMessage, sendPendingMessage])

  const clearNewChatError = useCallback(() => {
    setNewChatError(null)
  }, [])

  return {
    draft,
    characterRefreshError,
    characterRefreshing,
    clearNewChatError,
    creatingConversation,
    initiativeError,
    initiativeLoading: initiativeLoading && initiativeAllowed,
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
  }
}
