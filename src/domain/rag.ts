export type Document = {
  source: string
  content: string
}

export type DocumentChunk = {
  source: string
  section: string
  position: number
  content: string
}

export type StoredChunk = DocumentChunk & {
  id?: number
  embedding: number[]
}

export type RetrievedChunk = DocumentChunk & {
  id?: number
  similarity: number
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0
  let normA = 0
  let normB = 0

  for (let index = 0; index < a.length; index++) {
    dot += a[index] * b[index]
    normA += a[index] * a[index]
    normB += b[index] * b[index]
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

export function roundSimilarity(value: number): number {
  return Math.round(value * 1000) / 1000
}
