export interface PendingMessage {
  content: string
  idempotencyKey: string
  status: 'sending' | 'processing' | 'error'
  error?: string
}
