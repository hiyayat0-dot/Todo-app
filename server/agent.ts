import { query } from '@anthropic-ai/claude-agent-sdk'
import { claudeCodeProcessEnv } from './claudeEnv.js'
import { todoMcpServer, allowedTools, setTodos, getTodos, setDb, type Todo } from './tools/index.js'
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

/**
 * Runs the agent and yields SSE events as they happen.
 * Event types: status, text-delta, result, error
 */
export async function* runAgentStream(
  message: string,
  currentTodos: Todo[],
  accessToken?: string
): AsyncGenerator<{ event: string; data: Record<string, unknown> }> {
  if (accessToken) {
    setDb(createUserClient(accessToken))
  }
  setTodos(currentTodos)

  yield { event: 'status', data: { text: 'Thinking...' } }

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
          yield { event: 'text-delta', data: { content: block.text } }
        }
        if (block.type === 'tool_use') {
          const label = TOOL_LABELS[block.name] ?? `Running ${block.name}...`
          yield { event: 'status', data: { text: label, tool: block.name } }
        }
      }
    } else if (msg.type === 'result') {
      if (!reply && msg.result) {
        reply = msg.result
      }
    }
  }

  yield {
    event: 'result',
    data: { reply: reply || 'Done!', todos: getTodos() },
  }
}
