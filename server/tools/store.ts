/**
 * Shared todo store.
 * Uses Supabase for persistence, with an in-memory cache
 * that syncs from the frontend on each request.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface Todo {
  id: string
  text: string
  description: string
  completed: boolean
  createdAt: number
}

// In-memory cache, synced from frontend each request
let todos: Todo[] = []

// Per-request Supabase client (authenticated as the user)
let db: SupabaseClient | null = null

export function setDb(client: SupabaseClient) {
  db = client
}

export function getDb(): SupabaseClient {
  if (!db) throw new Error('Supabase client not set')
  return db
}

export function setTodos(newTodos: Todo[]) {
  todos = newTodos
}

export function getTodos(): Todo[] {
  return todos
}

export async function dbAddTodo(text: string, description: string): Promise<Todo | null> {
  const { data: { user } } = await getDb().auth.getUser()
  const { data, error } = await getDb()
    .from('todos')
    .insert({ text, description, user_id: user?.id })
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
  todos.push(todo)
  return todo
}

export async function dbUpdateTodo(id: string, fields: Partial<{ text: string; description: string; completed: boolean }>): Promise<boolean> {
  const { error } = await getDb()
    .from('todos')
    .update(fields)
    .eq('id', id)

  if (error) return false

  const todo = todos.find((t) => t.id === id)
  if (todo) {
    if (fields.text !== undefined) todo.text = fields.text
    if (fields.description !== undefined) todo.description = fields.description
    if (fields.completed !== undefined) todo.completed = fields.completed
  }
  return true
}

export async function dbDeleteTodo(id: string): Promise<Todo | null> {
  const index = todos.findIndex((t) => t.id === id)
  if (index === -1) return null

  const { error } = await getDb()
    .from('todos')
    .delete()
    .eq('id', id)

  if (error) return null

  return todos.splice(index, 1)[0]
}
