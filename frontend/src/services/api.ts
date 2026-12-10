import type {
  Character,
  ChatSession,
  Conversation,
  ConversationWithMessages,
  InitiativeEndpointResponse,
  Message,
  MessageResponse,
  NewsResponse,
  PreferencePatch,
  ProcessingResponse,
  SendMessageResponse,
  User,
  UserPreferences,
} from '../types/api'

export class ApiError extends Error {
  public readonly status: number

  constructor(
    message: string,
    status: number,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

interface ApiResult<T> {
  data: T
  status: number
  retryAfterSeconds: number | null
}

function getApiBaseUrl(): string {
  const apiUrl = import.meta.env.VITE_API_URL?.trim()

  if (!apiUrl) {
    throw new Error('VITE_API_URL is not configured')
  }

  return apiUrl.replace(/\/+$/u, '')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function request<T>(
  path: string,
  init?: RequestInit,
  acceptedStatuses: number[] = [],
): Promise<ApiResult<T>> {
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')

  if (init?.body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  })
  const data: unknown = await response.json()

  if (!response.ok && !acceptedStatuses.includes(response.status)) {
    const message =
      isRecord(data) && typeof data.message === 'string'
        ? data.message
        : `API request failed with status ${response.status}`

    throw new ApiError(message, response.status)
  }

  const retryAfter = Number(response.headers.get('Retry-After'))

  return {
    data: data as T,
    status: response.status,
    retryAfterSeconds:
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
  }
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value)
}

function isProcessingResponse(
  value: unknown,
): value is ProcessingResponse {
  return (
    isRecord(value) &&
    value.status === 'processing' &&
    typeof value.message === 'string'
  )
}

function isInitiativeMessage(
  value: unknown,
  conversationId: string,
): value is Message {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.conversationId === conversationId &&
    value.role === 'CHARACTER' &&
    typeof value.content === 'string' &&
    (typeof value.operationId === 'string' || value.operationId === null) &&
    typeof value.createdAt === 'string'
  )
}

export const api = {
  async getCharacter(): Promise<Character> {
    const { data } = await request<Character>('/api/character')
    return data
  },

  async createUser(email: string): Promise<User> {
    const { data } = await request<User>('/api/users', {
      method: 'POST',
      body: jsonBody({ email }),
    })
    return data
  },

  async createConversation(
    userId: string,
    characterId: string,
  ): Promise<Conversation> {
    const { data } = await request<Conversation>('/api/conversations', {
      method: 'POST',
      body: jsonBody({ userId, characterId }),
    })
    return data
  },

  async getConversation(id: string): Promise<ConversationWithMessages> {
    const { data } = await request<ConversationWithMessages>(
      `/api/conversations/${encodeURIComponent(id)}`,
    )
    return data
  },

  async initiateConversation(
    conversationId: string,
  ): Promise<Message | null> {
    const { data, status } = await request<InitiativeEndpointResponse>(
      `/api/initiative/${encodeURIComponent(conversationId)}`,
      { method: 'POST' },
    )

    if (
      status === 200 &&
      isRecord(data) &&
      data.message === 'Initiative is disabled'
    ) {
      return null
    }

    if (
      status === 201 &&
      isInitiativeMessage(data, conversationId)
    ) {
      return data
    }

    throw new ApiError(
      'Unexpected response from the initiative endpoint',
      status,
    )
  },

  async sendMessage(
    conversationId: string,
    content: string,
    idempotencyKey: string,
  ): Promise<SendMessageResponse> {
    const { data, status, retryAfterSeconds } = await request<
      MessageResponse | ProcessingResponse
    >(
      '/api/messages',
      {
        method: 'POST',
        body: jsonBody({ conversationId, content }),
        headers: { 'Idempotency-Key': idempotencyKey },
      },
      [202],
    )

    if (status === 202 && isProcessingResponse(data)) {
      return {
        ...data,
        retryAfterSeconds: retryAfterSeconds ?? 2,
      }
    }

    if (
      (status === 200 || status === 201) &&
      isRecord(data) &&
      isRecord(data.userMessage) &&
      isRecord(data.characterMessage)
    ) {
      return {
        status: 'completed',
        data: data as MessageResponse,
      }
    }

    throw new ApiError('Unexpected response from the messages endpoint', status)
  },

  async getNews(): Promise<NewsResponse> {
    const { data } = await request<NewsResponse>('/api/news')
    return data
  },

  async getPreferences(userId: string): Promise<UserPreferences> {
    const { data } = await request<UserPreferences>(
      `/api/preferences/${encodeURIComponent(userId)}`,
    )
    return data
  },

  async updatePreferences(
    userId: string,
    preferences: PreferencePatch,
  ): Promise<UserPreferences> {
    const { data } = await request<UserPreferences>(
      `/api/preferences/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: jsonBody(preferences),
      },
    )
    return data
  },

  async resetPreferences(userId: string): Promise<UserPreferences> {
    const { data } = await request<UserPreferences>(
      `/api/preferences/${encodeURIComponent(userId)}/reset`,
      { method: 'POST' },
    )
    return data
  },
}

const USER_STORAGE_KEY = 'afterhours.user'
const CONVERSATION_STORAGE_KEY = 'afterhours.conversation'

function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
      value,
    )
  )
}

function clearStoredSession() {
  window.localStorage.removeItem(USER_STORAGE_KEY)
  window.localStorage.removeItem(CONVERSATION_STORAGE_KEY)
}

function readStoredUser(): User | null {
  const serializedUser = window.localStorage.getItem(USER_STORAGE_KEY)
  if (!serializedUser) {
    return null
  }

  let user: unknown
  try {
    user = JSON.parse(serializedUser)
  } catch {
    clearStoredSession()
    return null
  }

  if (
    !isRecord(user) ||
    !isUuid(user.id) ||
    typeof user.email !== 'string' ||
    typeof user.createdAt !== 'string'
  ) {
    clearStoredSession()
    return null
  }

  return {
    id: user.id,
    email: user.email,
    createdAt: user.createdAt,
  }
}

async function createUser(): Promise<User> {
  const user = await api.createUser(
    `guest-${crypto.randomUUID()}@guest.invalid`,
  )
  window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
  return user
}

async function createOrReadUser(): Promise<{
  user: User
  restoredFromStorage: boolean
}> {
  const savedUser = readStoredUser()
  if (savedUser) {
    return { user: savedUser, restoredFromStorage: true }
  }

  window.localStorage.removeItem(CONVERSATION_STORAGE_KEY)
  return { user: await createUser(), restoredFromStorage: false }
}

async function createOrReadConversation(
  user: User,
  character: Character,
): Promise<ConversationWithMessages> {
  const storedConversationId = window.localStorage.getItem(
    CONVERSATION_STORAGE_KEY,
  )

  if (storedConversationId) {
    if (!isUuid(storedConversationId)) {
      window.localStorage.removeItem(CONVERSATION_STORAGE_KEY)
    } else {
      try {
        const conversation = await api.getConversation(storedConversationId)
        if (
          conversation.userId === user.id &&
          conversation.characterId === character.id
        ) {
          return conversation
        }
        window.localStorage.removeItem(CONVERSATION_STORAGE_KEY)
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 404) {
          throw error
        }
        window.localStorage.removeItem(CONVERSATION_STORAGE_KEY)
      }
    }
  }

  const conversation = await api.createConversation(user.id, character.id)
  window.localStorage.setItem(
    CONVERSATION_STORAGE_KEY,
    conversation.id,
  )
  return { ...conversation, messages: [] }
}

let chatSessionRequest: Promise<ChatSession> | null = null

export function persistConversationId(conversationId: string): void {
  if (!isUuid(conversationId)) {
    throw new Error('The server returned an invalid conversation ID')
  }

  window.localStorage.setItem(CONVERSATION_STORAGE_KEY, conversationId)
  chatSessionRequest = null
}

export function getOrCreateChatSession(): Promise<ChatSession> {
  if (!chatSessionRequest) {
    chatSessionRequest = (async () => {
      const { user, restoredFromStorage } = await createOrReadUser()
      const character = await api.getCharacter()
      try {
        const conversation = await createOrReadConversation(user, character)
        return { user, character, conversation }
      } catch (error) {
        if (
          !restoredFromStorage ||
          !(error instanceof ApiError) ||
          error.status !== 404
        ) {
          throw error
        }

        const currentCharacter = await api.getCharacter()
        if (currentCharacter.id !== character.id) {
          throw new Error('The character changed while restoring the session')
        }

        clearStoredSession()
        const replacementUser = await createUser()
        const conversation = await api.createConversation(
          replacementUser.id,
          currentCharacter.id,
        )
        window.localStorage.setItem(
          CONVERSATION_STORAGE_KEY,
          conversation.id,
        )

        return {
          user: replacementUser,
          character: currentCharacter,
          conversation: { ...conversation, messages: [] },
        }
      }
    })().catch((error: unknown) => {
      chatSessionRequest = null
      throw error
    })
  }

  return chatSessionRequest
}
