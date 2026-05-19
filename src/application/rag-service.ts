import { chunkMarkdown } from '../domain/markdown-chunker.ts'
import { cosineSimilarity } from '../domain/rag.ts'
import type { ChunksPort, DocumentsPort, EmbeddingPort, RetrievalPort } from './ports.ts'
import type { RetrievedChunk, StoredChunk } from '../domain/rag.ts'

const MIN_SIMILARITY = 0.65

export class RagService implements RetrievalPort {
  constructor(
    private readonly documents: DocumentsPort,
    private readonly chunks: ChunksPort,
    private readonly embeddings: EmbeddingPort
  ) {}

  async indexDocuments(): Promise<{ files: number; chunks: number }> {
    const documents = await this.documents.listMarkdownDocuments()
    const storedChunks: StoredChunk[] = []

    for (const document of documents) {
      const chunks = chunkMarkdown(document.content, document.source)
      for (const chunk of chunks) {
        storedChunks.push({
          ...chunk,
          embedding: await this.embeddings.embed(chunk.content)
        })
      }
    }

    await this.chunks.replaceAll(storedChunks)
    return { files: documents.length, chunks: storedChunks.length }
  }

  async search(query: string, k = 4): Promise<RetrievedChunk[]> {
    const queryEmbedding = await this.embeddings.embed(query)
    const chunks = await this.chunks.findAll()

    return chunks
      .map((chunk) => ({
        id: chunk.id,
        source: chunk.source,
        section: chunk.section,
        position: chunk.position,
        content: chunk.content,
        similarity: cosineSimilarity(queryEmbedding, chunk.embedding)
      }))
      .filter((chunk) => chunk.similarity >= MIN_SIMILARITY)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, k)
  }
}

export class OnDemandRagService implements RetrievalPort {
  private cachedChunks: StoredChunk[] | null = null

  constructor(
    private readonly documents: DocumentsPort,
    private readonly embeddings: EmbeddingPort
  ) {}

  async search(query: string, k = 3): Promise<RetrievedChunk[]> {
    const queryEmbedding = await this.embeddings.embed(query)
    const chunks = await this.loadChunks()

    return chunks
      .map((chunk) => ({
        source: chunk.source,
        section: chunk.section,
        position: chunk.position,
        content: chunk.content,
        similarity: cosineSimilarity(queryEmbedding, chunk.embedding)
      }))
      .filter((chunk) => chunk.similarity >= MIN_SIMILARITY)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, k)
  }

  private async loadChunks(): Promise<StoredChunk[]> {
    if (this.cachedChunks) return this.cachedChunks

    const documents = await this.documents.listMarkdownDocuments()
    const chunks: StoredChunk[] = []

    for (const document of documents) {
      const documentChunks = chunkMarkdown(document.content, document.source)
      for (const chunk of documentChunks) {
        chunks.push({ ...chunk, embedding: await this.embeddings.embed(chunk.content) })
      }
    }

    this.cachedChunks = chunks
    return chunks
  }
}
