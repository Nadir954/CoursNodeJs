export type ChatRole = 'system' | 'user' | 'assistant' | 'tool'

export type ChatMessage = {
  role: ChatRole
  content: string
  tool_calls?: ToolCall[]
}

export type ToolCall = {
  function: {
    name: string
    arguments: unknown
  }
}

export type ChatToolDefinition = {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export type ChatStreamEvent =
  | { type: 'token'; value: string }
  | { type: 'done' }
  | { type: 'tool_call'; name: string; args: unknown }
  | { type: 'tool_result'; name: string; result: string }
  | { type: 'sources'; sources: Array<{ source: string; section: string; similarity: number }> }
  | { type: 'error'; message: string }
