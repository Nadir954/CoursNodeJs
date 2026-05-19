import type { ChatStreamEvent } from '../domain/chat.ts'
import type { ConversationRepositoryPort, LanguageModelPort } from './ports.ts'

export class ConversationService {
  constructor(
    private readonly conversations: ConversationRepositoryPort,
    private readonly llm: LanguageModelPort
  ) {}

  create() {
    return this.conversations.create('Nouvelle conversation')
  }

  list() {
    return this.conversations.list()
  }

  get(id: number) {
    const conversation = this.conversations.findById(id)
    if (!conversation) return undefined
    return { ...conversation, messages: this.conversations.listMessages(id) }
  }

  delete(id: number): boolean {
    return this.conversations.delete(id) > 0
  }

  async *addUserMessageAndStreamAnswer(
    conversationId: number,
    message: string,
    signal?: AbortSignal
  ): AsyncIterable<ChatStreamEvent> {
    const conversation = this.conversations.findById(conversationId)
    if (!conversation) throw new Error(`Conversation ${conversationId} introuvable`)

    const history = this.conversations.listMessages(conversationId)
    if (history.length === 0) {
      this.conversations.updateTitle(conversationId, message.slice(0, 60))
    }

    this.conversations.addMessage(conversationId, 'user', message)

    const updatedHistory = this.conversations.listMessages(conversationId)
    const llmMessages = updatedHistory.map((entry) => ({
      role: entry.role as 'system' | 'user' | 'assistant' | 'tool',
      content: entry.content
    }))

    let fullResponse = ''
    for await (const chunk of this.llm.stream(llmMessages, { signal })) {
      if (chunk.content) {
        fullResponse += chunk.content
        yield { type: 'token', value: chunk.content }
      }

      if (chunk.done) {
        this.conversations.addMessage(conversationId, 'assistant', fullResponse)
        yield { type: 'done' }
      }
    }
  }
}
