import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema
} from '@modelcontextprotocol/sdk/types.js'
import { OnDemandRagService } from '../../application/rag-service.ts'
import { roundSimilarity } from '../../domain/rag.ts'
import { MarkdownDocumentsRepository } from '../../infrastructure/documents/markdown-documents-repository.ts'
import { OllamaClient } from '../../infrastructure/ollama/ollama-client.ts'
import { ToolRegistry } from '../../infrastructure/tools/tool-registry.ts'

const documents = new MarkdownDocumentsRepository()
const ollama = new OllamaClient()
const tools = new ToolRegistry(documents)
const rag = new OnDemandRagService(documents, ollama)

const mcpTools = [
  ...tools.definitions.map((definition) => ({
    name: definition.function.name,
    description: definition.function.description,
    inputSchema: definition.function.parameters
  })),
  {
    name: 'search_docs',
    description: 'Recherche les passages les plus pertinents dans la documentation Markdown.',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: { type: 'string', description: 'Question ou sujet à rechercher' },
        k: { type: 'number', description: 'Nombre de résultats (défaut: 3)', default: 3 }
      }
    }
  }
]

const server = new Server(
  { name: 'mongpt', version: '1.0.0' },
  { capabilities: { tools: {}, resources: {} } }
)

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: mcpTools }))

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params
  process.stderr.write(`[MCP] tool_call: ${name} ${JSON.stringify(args)}\n`)

  try {
    const result = name === 'search_docs'
      ? await searchDocs(args as { query: string; k?: number })
      : await tools.execute(name, args)

    process.stderr.write(`[MCP] tool_result: ${String(result).slice(0, 100)}\n`)
    return {
      content: [{ type: 'text', text: String(result) }],
      isError: false
    }
  } catch (error) {
    process.stderr.write(`[MCP] tool_error: ${(error as Error).message}\n`)
    return {
      content: [{ type: 'text', text: `Erreur: ${(error as Error).message}` }],
      isError: true
    }
  }
})

server.setRequestHandler(ListResourcesRequestSchema, async () => {
  const docs = await documents.listMarkdownDocuments()
  return {
    resources: docs.map((doc) => ({
      uri: `docs://${doc.source}`,
      name: doc.source,
      description: `Document Markdown: ${doc.source}`,
      mimeType: 'text/markdown'
    }))
  }
})

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri
  const filename = uri.replace('docs://', '')
  const content = await documents.readMarkdownDocument(filename)

  return {
    contents: [{
      uri,
      mimeType: 'text/markdown',
      text: content
    }]
  }
})

async function searchDocs(args: { query: string; k?: number }): Promise<string> {
  const results = await rag.search(args.query, args.k ?? 3)
  if (results.length === 0) return 'Aucun document pertinent trouvé.'

  return results
    .map((result) => `[${result.source}§${result.section}] (similarité: ${roundSimilarity(result.similarity)})\n${result.content}`)
    .join('\n\n---\n\n')
}

const transport = new StdioServerTransport()
await server.connect(transport)

process.stderr.write('[MCP] Serveur mongpt démarré - en attente sur stdin\n')
