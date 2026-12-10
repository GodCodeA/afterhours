export type MoodType =
  | 'HAPPY'
  | 'EXCITED'
  | 'CALM'
  | 'SAD'
  | 'ANGRY'
  | 'TIRED'
  | 'ANXIOUS'

export type MessageRole = 'USER' | 'CHARACTER' | 'SYSTEM'

export interface User {
  id: string
  email: string
  createdAt: string
}

export interface Friend {
  id: string
  characterId: string
  name: string
  age: number
  personality: string
  relationship: string
  biography: string
  createdAt: string
}

export interface MoodLog {
  id: string
  characterId: string
  mood: MoodType
  energy: number
  reason: string
  createdAt: string
}

export interface LifeEvent {
  id: string
  characterId: string
  title: string
  description: string
  moodEffect: MoodType | null
  energyEffect: number
  eventDate: string
  createdAt: string
}

export interface Character {
  id: string
  name: string
  age: number
  gender: string
  city: string
  country: string
  biography: string
  personality: string
  interests: string[]
  habits: string[]
  currentMood: MoodType
  energy: number
  friends: Friend[]
  moodHistory: MoodLog[]
  lifeEvents: LifeEvent[]
  createdAt: string
  updatedAt: string
}

export interface Message {
  id: string
  conversationId: string
  role: MessageRole
  content: string
  operationId: string | null
  createdAt: string
}

export interface InitiativeDisabledResponse {
  message: 'Initiative is disabled'
}

export type InitiativeEndpointResponse =
  | Message
  | InitiativeDisabledResponse

export interface Conversation {
  id: string
  userId: string
  characterId: string
  createdAt: string
  updatedAt: string
}

export interface ConversationWithMessages extends Conversation {
  messages: Message[]
}

export interface ChatSession {
  user: User
  character: Character
  conversation: ConversationWithMessages
}

export interface NewsItem {
  title: string
  description: string
  link: string
  publishedAt: string | null
  source: string
}

export interface NewsResponse {
  source: 'NHK'
  count: number
  news: NewsItem[]
}

export interface UserPreferences {
  id: string
  userId: string
  initiativeLevel: number
  humorLevel: number
  preferredTopics: string[]
  updatedAt: string
}

export type PreferencePatch = Partial<
  Pick<
    UserPreferences,
    'initiativeLevel' | 'humorLevel' | 'preferredTopics'
  >
>

export interface MessageResponse {
  userMessage: Message
  characterMessage: Message
}

export interface ProcessingResponse {
  status: 'processing'
  message: string
  retryAfterSeconds?: number
}

export type SendMessageResponse =
  | { status: 'completed'; data: MessageResponse }
  | ProcessingResponse
