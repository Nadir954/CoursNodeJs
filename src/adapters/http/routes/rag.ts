import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../app-context.ts'
import { makeAbortOnDisconnect, startSse } from '../sse.ts'
import { roundSimilarity } from '../../../domain/rag.ts'

export async function ragRoute(app: FastifyInstance, options: { context: AppContext }) {
  app.post('/rag/reindex', async (request) => {
    request.log.info('RAG: réindexation manuelle déclenchée')
    const { files, chunks } = await options.context.rag.indexDocuments()
    return { indexed: true, files, chunks }
  })

  app.post('/rag/search', {
    schema: {
      body: {
        type: 'object',
        required: ['query'],
        properties: {
          query: { type: 'string', minLength: 1 },
          k: { type: 'integer', minimum: 1, maximum: 10, default: 4 }
        },
        additionalProperties: false
      }
    }
  }, async (request) => {
    const { query, k = 4 } = request.body as { query: string; k?: number }
    const results = await options.context.rag.search(query, k)

    return results.map((result) => ({
      source: result.source,
      section: result.section,
      content: result.content,
      similarity: roundSimilarity(result.similarity)
    }))
  })

  app.post('/chat/rag', {
    schema: {
      body: {
        type: 'object',
        required: ['message'],
        properties: {
          message: { type: 'string', minLength: 1, maxLength: 4096 }
        },
        additionalProperties: false
      }
    }
  }, async (request, reply) => {
    const { message } = request.body as { message: string }
    const sendEvent = startSse(reply)
    const { controller, cleanup } = makeAbortOnDisconnect(request)

    try {
      for await (const event of options.context.ragChat.stream(message, controller.signal)) {
        sendEvent(event)
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        request.log.error(error, 'RAG streaming error')
        sendEvent({ type: 'error', message: (error as Error).message })
      }
    } finally {
      cleanup()
      reply.raw.end()
    }
  })
}
