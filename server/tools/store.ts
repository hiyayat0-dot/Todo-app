/**
 * Request-scoped todo store.
 *
 * Uses AsyncLocalStorage so each request gets its own isolated
 * db client and todos array. This prevents auth bypass when
 * concurrent requests overwrite each other's Supabase client.
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import type { SupabaseClient } from '@supabase/supabase-js'

export interface Todo {
  id: string
  text: string
  description: string
  completed: boolean
  createdAt: number
}

interface RequestContext {
  db: SupabaseClient
  todos: Todo[]
  userId?: string // Explicit user ID (used by Telegram bot with service role)
}

const requestContext = new AsyncLocalStorage<RequestContext>()

/** Run a callback with an isolated request context. */
export function runWithContext<T>(db: SupabaseClient, todos: Todo[], fn: () => T, userId?: string): T {
  return requestContext.run({ db, todos, userId }, fn)
}

function getContext(): RequestContext {
  const ctx = requestContext.getStore()
  if (!ctx) throw new Error('No request context — wrap call in runWithContext()')
  return ctx
}

export function getDb(): SupabaseClient {
  return getContext().db
}

export function getTodos(): Todo[] {
  return getContext().todos
}

export async function dbAddTodo(text: string, description: string): Promise<Todo | null> {
  const ctx = getContext()
  // Use explicit userId (Telegram/service role) or fall back to auth.getUser() (web app)
  let userId = ctx.userId
  if (!userId) {
    const { data: { user } } = await ctx.db.auth.getUser()
    userId = user?.id
  }
  const { data, error } = await ctx.db
    .from('todos')
    .insert({ text, description, user_id: userId })
    .select()
    .single()

  if (error || !data) return null

  const todo: Todo = {
    id: data.id,
    text: data.text,
    description: data.description ?? '',
    completed: data.completed,
    createdAt: new Date(data.created_at).getTime(),
  }
  ctx.todos.push(todo)
  return todo
}

export async function dbUpdateTodo(id: string, fields: Partial<{ text: string; description: string; completed: boolean }>): Promise<boolean> {
  const ctx = getContext()
  const { error } = await ctx.db
    .from('todos')
    .update(fields)
    .eq('id', id)

  if (error) return false

  const todo = ctx.todos.find((t) => t.id === id)
  if (todo) {
    if (fields.text !== undefined) todo.text = fields.text
    if (fields.description !== undefined) todo.description = fields.description
    if (fields.completed !== undefined) todo.completed = fields.completed
  }
  return true
}

export async function dbDeleteTodo(id: string): Promise<Todo | null> {
  const ctx = getContext()
  const index = ctx.todos.findIndex((t) => t.id === id)
  if (index === -1) return null

  const { error } = await ctx.db
    .from('todos')
    .delete()
    .eq('id', id)

  if (error) return null

  return ctx.todos.splice(index, 1)[0]
}
