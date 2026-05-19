import type { ChatMessage, ChatStreamEvent, ToolCall } from '../domain/chat.ts'
import type { LanguageModelPort, ToolPort } from './ports.ts'

const MAX_ITERATIONS = 5

export class AgentService {
  constructor(
    private readonly llm: LanguageModelPort,
    private readonly tools: ToolPort
  ) {}

  async *run(message: string, signal?: AbortSignal): AsyncIterable<ChatStreamEvent> {
    const messages: ChatMessage[] = [{ role: 'user', content: message }]

    for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
      let assistantContent = ''
      const toolCalls: ToolCall[] = []

      for await (const chunk of this.llm.stream(messages, { signal, tools: this.tools.definitions })) {
        if (chunk.content) {
          assistantContent += chunk.content
          yield { type: 'token', value: chunk.content }
        }

        if (chunk.toolCalls?.length) {
          toolCalls.push(...chunk.toolCalls as ToolCall[])
        }
      }

      messages.push({
        role: 'assistant',
        content: assistantContent,
        ...(toolCalls.length ? { tool_calls: toolCalls } : {})
      })

      if (toolCalls.length === 0) {
        yield { type: 'done' }
        return
      }

      for (const toolCall of toolCalls) {
        const name = toolCall.function.name
        const args = toolCall.function.arguments

        yield { type: 'tool_call', name, args }

        let result: string
        try {
          result = await this.tools.execute(name, args)
        } catch (error) {
          result = `Erreur: ${(error as Error).message}`
        }

        yield { type: 'tool_result', name, result }
        messages.push({ role: 'tool', content: result })
      }
    }

    yield { type: 'done' }
  }
}
