import type { ChatMessage, ChatStreamEvent } from '../domain/chat.ts'
import type { LanguageModelPort, RetrievalPort } from './ports.ts'
import { roundSimilarity } from '../domain/rag.ts'

const RAG_SYSTEM_PROMPT = `Tu es un assistant qui répond UNIQUEMENT à partir du contexte ci-dessous.
Si le contexte ne contient pas la réponse, réponds exactement : "Je ne trouve pas l'information dans mes documents."
Cite tes sources entre crochets, format [fichier.md§section].`

export class ChatService {
  constructor(private readonly llm: LanguageModelPort) {}

  complete(message: string, signal?: AbortSignal): Promise<string> {
    return this.llm.complete([{ role: 'user', content: message }], signal)
  }

  async *stream(message: string, signal?: AbortSignal): AsyncIterable<ChatStreamEvent> {
    const messages: ChatMessage[] = [{ role: 'user', content: message }]
    for await (const chunk of this.llm.stream(messages, { signal })) {
      if (chunk.content) yield { type: 'token', value: chunk.content }
      if (chunk.done) yield { type: 'done' }
    }
  }
}

export class RagChatService {
  constructor(
    private readonly retriever: RetrievalPort,
    private readonly llm: LanguageModelPort
  ) {}

  async *stream(message: string, signal?: AbortSignal): AsyncIterable<ChatStreamEvent> {
    const chunks = await this.retriever.search(message)

    if (chunks.length === 0) {
      yield { type: 'token', value: "Je ne trouve pas l'information dans mes documents." }
      yield { type: 'done' }
      return
    }

    yield {
      type: 'sources',
      sources: chunks.map((chunk) => ({
        source: chunk.source,
        section: chunk.section,
        similarity: roundSimilarity(chunk.similarity)
      }))
    }

    const contextBlock = chunks
      .map((chunk) => `[${chunk.source}§${chunk.section}]\n${chunk.content}`)
      .join('\n\n---\n\n')

    const messages: ChatMessage[] = [
      { role: 'system', content: `${RAG_SYSTEM_PROMPT}\n\nContexte :\n${contextBlock}` },
      { role: 'user', content: message }
    ]

    for await (const chunk of this.llm.stream(messages, { signal })) {
      if (chunk.content) yield { type: 'token', value: chunk.content }
      if (chunk.done) yield { type: 'done' }
    }
  }
}
