import type { FastifyBaseLogger } from 'fastify'
import { AgentService } from '../../application/agent-service.ts'
import { ChatService, RagChatService } from '../../application/chat-service.ts'
import { ConversationService } from '../../application/conversation-service.ts'
import { RagService } from '../../application/rag-service.ts'
import { MarkdownDocumentsRepository } from '../../infrastructure/documents/markdown-documents-repository.ts'
import { OllamaClient } from '../../infrastructure/ollama/ollama-client.ts'
import { createSqliteContext, type SqliteContext } from '../../infrastructure/persistence/sqlite-database.ts'
import { ToolRegistry } from '../../infrastructure/tools/tool-registry.ts'

export type AppContext = {
  sqlite: SqliteContext
  chat: ChatService
  rag: RagService
  ragChat: RagChatService
  agent: AgentService
  conversations: ConversationService
  tools: ToolRegistry
}

export async function createAppContext(logger: FastifyBaseLogger): Promise<AppContext> {
  const sqlite = createSqliteContext()
  const documents = new MarkdownDocumentsRepository()
  const ollama = new OllamaClient()
  const tools = new ToolRegistry(documents)
  const rag = new RagService(documents, sqlite.chunks, ollama)

  try {
    if (sqlite.chunks.count() === 0) {
      logger.info('RAG: aucun chunk en base, indexation des documents...')
      const { files, chunks } = await rag.indexDocuments()
      logger.info(`RAG: Indexed ${chunks} chunks from ${files} files`)
    } else {
      logger.info(`RAG: ${sqlite.chunks.count()} chunks déjà indexés`)
    }
  } catch (error) {
    logger.warn({ err: (error as Error).message }, 'RAG: indexation échouée (docs vides ou Ollama indisponible)')
  }

  return {
    sqlite,
    chat: new ChatService(ollama),
    rag,
    ragChat: new RagChatService(rag, ollama),
    agent: new AgentService(ollama, tools),
    conversations: new ConversationService(sqlite.conversations, ollama),
    tools
  }
}
