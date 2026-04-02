import { query } from '@anthropic-ai/claude-agent-sdk'
import { claudeCodeProcessEnv } from './claudeEnv.js'
import { todoMcpServer, allowedTools, runWithContext, getTodos, type Todo } from './tools/index.js'
import { createUserClient } from './lib/supabase.js'

const SYSTEM_PROMPT = `You are a helpful todo assistant. You help users manage their tasks using the available tools.

You can:
- List todos (all, active, or completed)
- Add new todos with a title and optional description
- Edit existing todos (update title or description)
- Toggle todos between completed and active
- Delete todos

Always use the tools to perform actions. After performing an action, briefly confirm what you did.
When the user asks to see their todos, use list_todos.
Be concise and friendly.`

const TOOL_LABELS: Record<string, string> = {
  mcp__todo__list_todos: 'Fetching your todos...',
  mcp__todo__add_todo: 'Adding a new todo...',
  mcp__todo__edit_todo: 'Editing todo...',
  mcp__todo__toggle_todo: 'Toggling todo status...',
  mcp__todo__delete_todo: 'Deleting todo...',
}

type SSEEvent = { event: string; data: Record<string, unknown> }

/**
 * Runs the agent and yields SSE events as they happen.
 * Each call gets its own isolated db client and todos via AsyncLocalStorage.
 */
export async function* runAgentStream(
  message: string,
  currentTodos: Todo[],
  accessToken?: string,
  userId?: string
): AsyncGenerator<SSEEvent> {
  if (!accessToken) {
    yield { event: 'error', data: { message: 'Authentication required' } }
    return
  }

  const db = createUserClient(accessToken)

  // Use a push-based channel so we can yield from the async generator
  // while the agent runs inside AsyncLocalStorage context.
  let resolve: ((value: IteratorResult<SSEEvent>) => void) | null = null
  const pending: SSEEvent[] = []
  let done = false

  function push(event: SSEEvent) {
    if (resolve) {
      const r = resolve
      resolve = null
      r({ value: event, done: false })
    } else {
      pending.push(event)
    }
  }

  function finish() {
    done = true
    if (resolve) {
      const r = resolve
      resolve = null
      r({ value: undefined as unknown as SSEEvent, done: true })
    }
  }

  // Run the agent in a scoped context (non-blocking)
  const agentPromise = runWithContext(db, [...currentTodos], async () => {
    push({ event: 'status', data: { text: 'Thinking...' } })

    let reply = ''

    const q = query({
      prompt: message,
      options: {
        model: 'claude-haiku-4-5',
        systemPrompt: SYSTEM_PROMPT,
        env: claudeCodeProcessEnv(),
        mcpServers: { todo: todoMcpServer },
        permissionMode: 'acceptEdits',
        allowedTools,
        maxTurns: 5,
      },
    })

    for await (const msg of q) {
      if (msg.type === 'assistant') {
        for (const block of msg.message.content) {
          if (block.type === 'text' && block.text) {
            reply += block.text
            push({ event: 'text-delta', data: { content: block.text } })
          }
          if (block.type === 'tool_use') {
            const label = TOOL_LABELS[block.name] ?? `Running ${block.name}...`
            push({ event: 'status', data: { text: label, tool: block.name } })
          }
        }
      } else if (msg.type === 'result') {
        if (!reply && msg.result) {
          reply = msg.result
        }
      }
    }

    push({
      event: 'result',
      data: { reply: reply || 'Done!', todos: getTodos() },
    })
  }, userId)

  agentPromise.then(finish, (err) => {
    push({ event: 'error', data: { message: String(err) } })
    finish()
  })

  // Yield events as they arrive
  while (true) {
    if (pending.length > 0) {
      yield pending.shift()!
    } else if (done) {
      break
    } else {
      const result = await new Promise<IteratorResult<SSEEvent>>((r) => { resolve = r })
      if (result.done) break
      yield result.value
    }
  }
}
