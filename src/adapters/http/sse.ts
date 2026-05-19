import type { FastifyReply, FastifyRequest } from 'fastify'
import type { ChatStreamEvent } from '../../domain/chat.ts'

export function makeAbortOnDisconnect(request: FastifyRequest): {
  controller: AbortController
  cleanup: () => void
} {
  const controller = new AbortController()
  const onClose = () => controller.abort()
  request.socket.once('close', onClose)

  return {
    controller,
    cleanup: () => request.socket.removeListener('close', onClose)
  }
}

export function startSse(reply: FastifyReply): (payload: ChatStreamEvent) => void {
  reply.raw.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  })

  return (payload: ChatStreamEvent) => {
    reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`)
  }
}
