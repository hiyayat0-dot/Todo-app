import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import type { Todo } from '../types/todo'

async function getUserId(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession()
  return session?.user?.id ?? null
}

export function useTodos() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [loading, setLoading] = useState(true)

  const fetchTodos = useCallback(async () => {
    const { data, error } = await supabase
      .from('todos')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Failed to fetch todos:', error)
      return
    }

    setTodos(
      (data ?? []).map((row) => ({
        id: row.id,
        text: row.text,
        description: row.description ?? '',
        completed: row.completed,
        createdAt: new Date(row.created_at).getTime(),
      }))
    )
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchTodos()
  }, [fetchTodos])

  const addTodo = async (text: string, description: string) => {
    const userId = await getUserId()
    if (!userId) {
      console.error('User not authenticated')
      return
    }

    const { data, error } = await supabase
      .from('todos')
      .insert({ text, description, user_id: userId })
      .select()
      .single()

    if (error) {
      console.error('Failed to add todo:', error)
      return
    }

    setTodos((prev) => [
      ...prev,
      {
        id: data.id,
        text: data.text,
        description: data.description ?? '',
        completed: data.completed,
        createdAt: new Date(data.created_at).getTime(),
      },
    ])
  }

  const toggleTodo = async (id: string) => {
    const todo = todos.find((t) => t.id === id)
    if (!todo) return

    const { error } = await supabase
      .from('todos')
      .update({ completed: !todo.completed })
      .eq('id', id)

    if (error) {
      console.error('Failed to toggle todo:', error)
      return
    }

    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    )
  }

  const editTodo = async (id: string, text: string, description: string) => {
    const { error } = await supabase
      .from('todos')
      .update({ text, description })
      .eq('id', id)

    if (error) {
      console.error('Failed to edit todo:', error)
      return
    }

    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, text, description } : t))
    )
  }

  const deleteTodo = async (id: string) => {
    const { error } = await supabase
      .from('todos')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Failed to delete todo:', error)
      return
    }

    setTodos((prev) => prev.filter((t) => t.id !== id))
  }

  return { todos, setTodos, loading, addTodo, toggleTodo, editTodo, deleteTodo, refetch: fetchTodos }
}
