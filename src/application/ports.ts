import type { ChatMessage, ChatToolDefinition } from '../domain/chat.ts'
import type { Document, RetrievedChunk, StoredChunk } from '../domain/rag.ts'

export type ChatStreamChunk = {
  content?: string
  done?: boolean
  toolCalls?: unknown[]
}

export interface LanguageModelPort {
  complete(messages: ChatMessage[], signal?: AbortSignal): Promise<string>
  stream(messages: ChatMessage[], options?: {
    signal?: AbortSignal
    tools?: ChatToolDefinition[]
  }): AsyncIterable<ChatStreamChunk>
}

export interface EmbeddingPort {
  embed(text: string): Promise<number[]>
}

export interface DocumentsPort {
  listMarkdownDocuments(): Promise<Document[]>
  readMarkdownDocument(filename: string): Promise<string>
}

export interface ChunksPort {
  replaceAll(chunks: StoredChunk[]): Promise<void> | void
  findAll(): Promise<StoredChunk[]> | StoredChunk[]
  count(): Promise<number> | number
}

export interface ConversationRepositoryPort {
  create(title: string): Conversation
  list(): ConversationSummary[]
  findById(id: number): Conversation | undefined
  delete(id: number): number
  listMessages(conversationId: number): ConversationMessage[]
  addMessage(conversationId: number, role: string, content: string): ConversationMessage
  updateTitle(id: number, title: string): void
}

export interface ToolPort {
  definitions: ChatToolDefinition[]
  execute(name: string, rawArgs: unknown): Promise<string>
}

export type Conversation = {
  id: number
  title: string
  createdAt: string
}

export type ConversationSummary = Conversation & {
  messageCount: number
}

export type ConversationMessage = {
  id: number
  conversationId: number
  role: string
  content: string
  createdAt: string
}

export interface RetrievalPort {
  search(query: string, k?: number): Promise<RetrievedChunk[]>
}
