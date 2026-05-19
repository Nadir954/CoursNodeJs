import Fastify from 'fastify'
import sensible from '@fastify/sensible'
import { createAppContext } from './app-context.ts'
import { healthRoute } from './routes/health.ts'
import { chatRoute } from './routes/chat.ts'
import { conversationsRoute } from './routes/conversations.ts'
import { agentRoute } from './routes/agent.ts'
import { ragRoute } from './routes/rag.ts'

export async function buildApp(opts = {}) {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
      transport: process.env.NODE_ENV !== 'production'
        ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
        : undefined
    },
    ...opts
  })

  await app.register(sensible)

  const context = await createAppContext(app.log)
  app.addHook('onClose', () => context.sqlite.db.close())

  await app.register(healthRoute)
  await app.register(chatRoute, { context })
  await app.register(conversationsRoute, { context })
  await app.register(agentRoute, { context })
  await app.register(ragRoute, { context })

  return app
}
