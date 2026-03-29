import { tool } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { dbUpdateTodo } from './store.js'

export const editTodo = tool(
  'edit_todo',
  'Edit an existing todo. Provide the id and the fields to update.',
  {
    id: z.string().describe('The todo id to edit'),
    text: z.string().min(1).max(500).optional().describe('New title'),
    description: z.string().max(2000).optional().describe('New description'),
  },
  async ({ id, text, description }) => {
    const fields: Record<string, string> = {}
    if (text !== undefined) fields.text = text
    if (description !== undefined) fields.description = description

    const ok = await dbUpdateTodo(id, fields)
    if (!ok) return { content: [{ type: 'text', text: `Todo with id "${id}" not found.` }] }
    return { content: [{ type: 'text', text: `Updated todo (id: ${id})` }] }
  }
)
