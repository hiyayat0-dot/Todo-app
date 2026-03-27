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

export async function runAgent(
  message: string,
  currentTodos: Todo[],
  accessToken?: string
): Promise<{ reply: string; todos: Todo[] }> {
  if (accessToken) {
    setDb(createUserClient(accessToken))
  }
  setTodos(currentTodos)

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
        if (block.type === 'text') {
          reply += block.text
        }
      }
    } else if (msg.type === 'result') {
      if (!reply && msg.result) {
        reply = msg.result
      }
    }
  }

  return {
    reply: reply || 'Done!',
    todos: getTodos(),
  }
}
