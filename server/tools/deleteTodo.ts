import { tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { dbDeleteTodo } from './store.js'

export const deleteTodo = tool(
  'delete_todo',
  'Delete a todo by id.',
  {
    id: z.string().describe('The todo id to delete'),
  },
  async ({ id }) => {
    const removed = await dbDeleteTodo(id)
    if (!removed) return { content: [{ type: 'text', text: `Todo with id "${id}" not found.` }] }
    return { content: [{ type: 'text', text: `Deleted todo: "${removed.text}"` }] }
  }
)
