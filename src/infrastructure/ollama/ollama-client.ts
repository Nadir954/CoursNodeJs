import type { ChatMessage, ChatToolDefinition } from '../../domain/chat.ts'
import type { ChatStreamChunk, EmbeddingPort, LanguageModelPort } from '../../application/ports.ts'

type OllamaChatLine = {
  done?: boolean
  message?: {
    content?: string
    tool_calls?: unknown[]
  }
}

export class OllamaClient implements LanguageModelPort, EmbeddingPort {
  constructor(
    private readonly baseUrl = process.env.OLLAMA_URL ?? 'http://localhost:11434',
    private readonly chatModel = process.env.OLLAMA_MODEL ?? 'llama3.2',
    private readonly embedModel = process.env.EMBED_MODEL ?? 'nomic-embed-text'
  ) {}

  async complete(messages: ChatMessage[], signal?: AbortSignal): Promise<string> {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model: this.chatModel,
        messages,
        stream: false
      })
    })

    if (!response.ok) {
      throw new Error(`Ollama request failed: ${response.status} ${await response.text()}`)
    }

    const data = await response.json()
    return data.message.content
  }

  async *stream(messages: ChatMessage[], options: {
    signal?: AbortSignal
    tools?: ChatToolDefinition[]
  } = {}): AsyncIterable<ChatStreamChunk> {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: options.signal,
      body: JSON.stringify({
        model: this.chatModel,
        messages,
        tools: options.tools,
        stream: true
      })
    })

    if (!response.ok) {
      throw new Error(`Ollama request failed: ${response.status} ${await response.text()}`)
    }

    for await (const chunk of response.body as AsyncIterable<Uint8Array>) {
      const lines = Buffer.from(chunk).toString('utf8').split('\n').filter(Boolean)
      for (const line of lines) {
        const parsed = JSON.parse(line) as OllamaChatLine
        yield {
          content: parsed.message?.content,
          done: parsed.done,
          toolCalls: parsed.message?.tool_calls
        }
      }
    }
  }

  async embed(text: string): Promise<number[]> {
    const response = await fetch(`${this.baseUrl}/api/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.embedModel, prompt: text })
    })

    if (!response.ok) throw new Error(`Ollama embeddings error: ${response.status}`)

    const data = await response.json()
    return data.embedding
  }
}
