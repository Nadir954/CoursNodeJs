import matter from 'gray-matter'
import type { DocumentChunk } from './rag.ts'

export function chunkMarkdown(content: string, source: string): DocumentChunk[] {
  const parsed = matter(content)
  const lines = parsed.content.split('\n')

  const chunks: DocumentChunk[] = []
  let currentSection = 'intro'
  let currentLines: string[] = []
  let position = 0

  const flush = () => {
    const text = currentLines.join('\n').trim()
    if (text.length === 0) return

    chunks.push({
      source,
      section: currentSection,
      position,
      content: text
    })
    position++
    currentLines = []
  }

  for (const line of lines) {
    const heading = line.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      flush()
      currentSection = heading[2].trim()
      currentLines.push(line)
      continue
    }

    currentLines.push(line)
  }

  flush()
  return chunks
}
