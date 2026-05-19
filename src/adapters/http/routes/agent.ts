import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../app-context.ts'
import { makeAbortOnDisconnect, startSse } from '../sse.ts'

const agentBodySchema = {
  type: 'object',
  required: ['message'],
  properties: {
    message: { type: 'string', minLength: 1, maxLength: 4096 }
  },
  additionalProperties: false
}

export async function agentRoute(app: FastifyInstance, options: { context: AppContext }) {
  app.post('/chat/agent', {
    schema: { body: agentBodySchema }
  }, async (request, reply) => {
    const { message } = request.body as { message: string }
    const sendEvent = startSse(reply)
    const { controller, cleanup } = makeAbortOnDisconnect(request)

    try {
      for await (const event of options.context.agent.run(message, controller.signal)) {
        sendEvent(event)
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        request.log.error(error, 'Agent error')
        sendEvent({ type: 'error', message: (error as Error).message })
      }
    } finally {
      cleanup()
      reply.raw.end()
    }
  })
}
