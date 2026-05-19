import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../app-context.ts'
import { makeAbortOnDisconnect, startSse } from '../sse.ts'

const messageSchema = {
  $id: 'Message',
  type: 'object',
  properties: {
    id: { type: 'integer' },
    conversationId: { type: 'integer' },
    role: { type: 'string' },
    content: { type: 'string' },
    createdAt: { type: 'string' }
  }
}

const conversationSchema = {
  $id: 'Conversation',
  type: 'object',
  properties: {
    id: { type: 'integer' },
    title: { type: 'string' },
    createdAt: { type: 'string' },
    messageCount: { type: 'integer' }
  }
}

export async function conversationsRoute(app: FastifyInstance, options: { context: AppContext }) {
  app.addSchema(messageSchema)
  app.addSchema(conversationSchema)

  app.post('/conversations', {
    schema: {
      response: { 201: { $ref: 'Conversation#' } }
    }
  }, async (_request, reply) => {
    return reply.status(201).send(options.context.conversations.create())
  })

  app.get('/conversations', {
    schema: {
      response: { 200: { type: 'array', items: { $ref: 'Conversation#' } } }
    }
  }, async () => options.context.conversations.list())

  app.get('/conversations/:id', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'integer' } } },
      response: {
        200: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            title: { type: 'string' },
            createdAt: { type: 'string' },
            messages: { type: 'array', items: { $ref: 'Message#' } }
          }
        }
      }
    }
  }, async (request, reply) => {
    const { id } = request.params as { id: number }
    const conversation = options.context.conversations.get(id)
    if (!conversation) return reply.notFound(`Conversation ${id} introuvable`)
    return conversation
  })

  app.delete('/conversations/:id', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'integer' } } }
    }
  }, async (request, reply) => {
    const { id } = request.params as { id: number }
    if (!options.context.conversations.delete(id)) return reply.notFound(`Conversation ${id} introuvable`)
    return reply.status(204).send()
  })

  app.post('/conversations/:id/messages', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'integer' } } },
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
    const { id } = request.params as { id: number }
    const { message } = request.body as { message: string }

    if (!options.context.conversations.get(id)) {
      return reply.notFound(`Conversation ${id} introuvable`)
    }

    const sendEvent = startSse(reply)
    const { controller, cleanup } = makeAbortOnDisconnect(request)

    try {
      for await (const event of options.context.conversations.addUserMessageAndStreamAnswer(id, message, controller.signal)) {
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
