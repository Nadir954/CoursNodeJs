import { readdir, readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import type { DocumentsPort } from '../../application/ports.ts'
import type { Document } from '../../domain/rag.ts'

export class MarkdownDocumentsRepository implements DocumentsPort {
  private readonly docsDir: string

  constructor(docsDir = join(process.cwd(), 'docs')) {
    this.docsDir = resolve(docsDir)
  }

  async listMarkdownDocuments(): Promise<Document[]> {
    const files = await readdir(this.docsDir, { recursive: true })
    const markdownFiles = files.filter((file) => extname(file) === '.md')

    return Promise.all(markdownFiles.map(async (file) => ({
      source: file,
      content: await readFile(join(this.docsDir, file), 'utf8')
    })))
  }

  async readMarkdownDocument(filename: string): Promise<string> {
    const target = normalize(join(this.docsDir, filename))
    if (!target.startsWith(`${this.docsDir}/`) && target !== this.docsDir) {
      throw new Error(`Accès refusé : ${filename} est en dehors de ./docs`)
    }

    return readFile(target, 'utf8')
  }
}
