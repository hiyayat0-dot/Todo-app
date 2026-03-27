/**
 * Tool Registry
 *
 * To add a new tool:
 * 1. Create a new file in server/tools/ (e.g., myNewTool.ts)
 * 2. Define it using tool() from @anthropic-ai/claude-agent-sdk
 * 3. Import and add it to the `tools` array below
 *
 * That's it — the registry auto-generates the MCP server and allowedTools list.
 */

import { createSdkMcpServer } from '@anthropic-ai/claude-agent-sdk'

// Import all tools — add new imports here
import { listTodos } from './listTodos.js'
import { addTodo } from './addTodo.js'
import { editTodo } from './editTodo.js'
import { toggleTodo } from './toggleTodo.js'
import { deleteTodo } from './deleteTodo.js'

// Register all tools — add new tools here
const tools = [listTodos, addTodo, editTodo, toggleTodo, deleteTodo]

// Auto-generated MCP server
export const todoMcpServer = createSdkMcpServer({
  name: 'todo',
  version: '1.0.0',
  tools,
})

// Auto-generated allowed tools list (mcp__<server>__<tool>)
export const allowedTools = tools.map((t) => `mcp__todo__${t.name}`)

// Re-export store
export { setTodos, getTodos, setDb, type Todo } from './store.js'
