import { tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { getTodos } from './store.js'

export const listTodos = tool(
  'list_todos',
  'List all todos. Optionally filter by status: all, active, or completed.',
  {
    filter: z.enum(['all', 'active', 'completed']).default('all').describe('Filter todos by status'),
  },
  async ({ filter }) => {
    const todos = getTodos()
    let filtered = todos
    if (filter === 'active') filtered = todos.filter((t) => !t.completed)
    if (filter === 'completed') filtered = todos.filter((t) => t.completed)

    const summary = filtered.length === 0
      ? 'No todos found.'
      : filtered.map((t) => `- [${t.completed ? 'x' : ' '}] ${t.text}${t.description ? ` (${t.description})` : ''} (id: ${t.id})`).join('\n')

    return { content: [{ type: 'text', text: summary }] }
  },
  { annotations: { readOnlyHint: true } }
)
