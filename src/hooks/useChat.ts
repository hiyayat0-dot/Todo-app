import { useState, useRef, useCallback } from 'react'
import type { Todo } from '../types/todo'
import { supabase } from '../lib/supabase'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
}

export interface ToolStatus {
  tool: string
  label: string
}

const TOOL_ICONS: Record<string, string> = {
  mcp__todo__list_todos: 'list',
  mcp__todo__add_todo: 'add',
  mcp__todo__edit_todo: 'edit',
  mcp__todo__toggle_todo: 'toggle',
  mcp__todo__delete_todo: 'delete',
}

let nextId = 0
function makeId(): string {
  return `msg-${Date.now()}-${nextId++}`
}

interface UseChatOptions {
  todos: Todo[]
  setTodos: React.Dispatch<React.SetStateAction<Todo[]>>
  onTodosChanged?: () => void
}

export function useChat({ todos, setTodos, onTodosChanged }: UseChatOptions) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [statusText, setStatusText] = useState('')
  const [streamingText, setStreamingText] = useState('')
  const [toolStatus, setToolStatus] = useState<ToolStatus | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const streamingTextRef = useRef('')

  const handleSSEEvent = useCallback((event: string, data: Record<string, unknown>) => {
    switch (event) {
      case 'status': {
        const toolName = data.tool as string | undefined
        if (toolName && TOOL_ICONS[toolName]) {
          setToolStatus({ tool: TOOL_ICONS[toolName], label: data.text as string })
        } else {
          setToolStatus(null)
        }
        setStatusText(data.text as string)
        break
      }

      case 'text-delta':
        streamingTextRef.current += data.content as string
        setStreamingText(streamingTextRef.current)
        setStatusText('')
        setToolStatus(null)
        break

      case 'result': {
        const reply = data.reply as string
        const resultTodos = data.todos as Todo[]
        setStreamingText('')
        streamingTextRef.current = ''
        setMessages((prev) => [...prev, { id: makeId(), role: 'assistant', content: reply }])
        setTodos(resultTodos)
        onTodosChanged?.()
        setStatusText('')
        setToolStatus(null)
        break
      }

      case 'error':
        setMessages((prev) => [...prev, { id: makeId(), role: 'assistant', content: `Error: ${data.message}` }])
        setStreamingText('')
        setStatusText('')
        setToolStatus(null)
        break
    }
  }, [setTodos, onTodosChanged])

  const sendMessage = useCallback(async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || isLoading) return

    setMessages((prev) => [...prev, { id: makeId(), role: 'user', content: trimmed }])
    setIsLoading(true)
    setStatusText('Connecting...')
    setStreamingText('')
    streamingTextRef.current = ''

    const abort = new AbortController()
    abortRef.current = abort

    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001'

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const response = await fetch(`${apiUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          'Authorization': `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify({ message: trimmed, todos }),
        signal: abort.signal,
      })

      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)

      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''

      while (true) {
        const { value, done } = await reader.read()
        if (done) break

        buffer += value
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        let currentEvent = ''
        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7)
          } else if (line.startsWith('data: ')) {
            const data = line.slice(6)
            if (data === '[DONE]') continue

            try {
              const parsed = JSON.parse(data)
              handleSSEEvent(currentEvent, parsed)
            } catch {
              // skip malformed
            }
            currentEvent = ''
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        if (streamingTextRef.current) {
          setMessages((prev) => [...prev, { id: makeId(), role: 'assistant', content: streamingTextRef.current }])
          setStreamingText('')
          streamingTextRef.current = ''
        } else {
          setMessages((prev) => [...prev, { id: makeId(), role: 'assistant', content: 'Sorry, something went wrong. Is the server running?' }])
        }
      }
    } finally {
      setIsLoading(false)
      setStatusText('')
      abortRef.current = null
    }
  }, [isLoading, todos, handleSSEEvent])

  return { messages, isLoading, statusText, streamingText, toolStatus, sendMessage }
}
