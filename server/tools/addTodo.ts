import { tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { dbAddTodo } from './store.js'

export const addTodo = tool(
  'add_todo',
  'Add a new todo item.',
  {
    text: z.string().min(1).max(500).describe('The todo title'),
    description: z.string().max(2000).default('').describe('Optional description'),
  },
  async ({ text, description }) => {
    const todo = await dbAddTodo(text, description)
    if (!todo) return { content: [{ type: 'text', text: 'Failed to add todo.' }] }
    return { content: [{ type: 'text', text: `Added todo: "${text}" (id: ${todo.id})` }] }
  }
)
