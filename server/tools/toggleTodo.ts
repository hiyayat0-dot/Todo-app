import { tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { getTodos, dbUpdateTodo } from './store.js'

export const toggleTodo = tool(
  'toggle_todo',
  'Toggle a todo between completed and active.',
  {
    id: z.string().describe('The todo id to toggle'),
  },
  async ({ id }) => {
    const todo = getTodos().find((t) => t.id === id)
    if (!todo) return { content: [{ type: 'text', text: `Todo with id "${id}" not found.` }] }

    const newCompleted = !todo.completed
    const ok = await dbUpdateTodo(id, { completed: newCompleted })
    if (!ok) return { content: [{ type: 'text', text: `Failed to toggle todo.` }] }

    const status = newCompleted ? 'completed' : 'active'
    return { content: [{ type: 'text', text: `Toggled "${todo.text}" to ${status}.` }] }
  }
)
