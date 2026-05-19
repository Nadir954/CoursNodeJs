import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../app-context.ts'
import { makeAbortOnDisconnect, startSse } from '../sse.ts'

const chatBodySchema = {
  type: 'object',
  required: ['message'],
  properties: {
    message: { type: 'string', minLength: 1, maxLength: 4096 }
  },
  additionalProperties: false
}

export async function chatRoute(app: FastifyInstance, options: { context: AppContext }) {
  app.post('/chat', {
    schema: {
      body: chatBodySchema,
      response: {
        200: {
          type: 'object',
          properties: { response: { type: 'string' } }
        },
        502: {
          type: 'object',
          properties: { error: { type: 'string' } }
        }
      }
    }
  }, async (request, reply) => {
    const { message } = request.body as { message: string }

    try {
      return { response: await options.context.chat.complete(message) }
    } catch (error) {
      request.log.error(error, 'Ollama error')
      return reply.status(502).send({ error: 'Ollama request failed' })
    }
  })

  app.post('/chat/stream', {
    schema: { body: chatBodySchema }
  }, async (request, reply) => {
    const { message } = request.body as { message: string }
    const sendEvent = startSse(reply)
    const { controller, cleanup } = makeAbortOnDisconnect(request)

    try {
      for await (const event of options.context.chat.stream(message, controller.signal)) {
        sendEvent(event)
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        request.log.error(error, 'Streaming error')
        sendEvent({ type: 'error', message: (error as Error).message })
      }
    } finally {
      cleanup()
      reply.raw.end()
    }
  })
}
