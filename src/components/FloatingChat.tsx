import { useState, useRef, useEffect } from 'react'
import type { Todo } from '../types/todo'
import { supabase } from '../lib/supabase'

interface FloatingChatProps {
  todos: Todo[]
  setTodos: React.Dispatch<React.SetStateAction<Todo[]>>
  onTodosChanged?: () => void
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export function FloatingChat({ todos, setTodos, onTodosChanged }: FloatingChatProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [statusText, setStatusText] = useState('')
  const [streamingText, setStreamingText] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, statusText, streamingText])

  const sendMessage = async () => {
    const trimmed = input.trim()
    if (!trimmed || isLoading) return

    setMessages((prev) => [...prev, { role: 'user', content: trimmed }])
    setInput('')
    setIsLoading(true)
    setStatusText('Connecting...')
    setStreamingText('')

    const abort = new AbortController()
    abortRef.current = abort

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const response = await fetch('http://localhost:3001/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify({ message: trimmed, todos }),
        signal: abort.signal,
      })

      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)

      // Parse SSE stream using fetch + ReadableStream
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
          // Ignore comment lines (heartbeats)
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        // Finalize any streaming text as the reply
        if (streamingText) {
          setMessages((prev) => [...prev, { role: 'assistant', content: streamingText }])
          setStreamingText('')
        } else {
          setMessages((prev) => [...prev, { role: 'assistant', content: 'Sorry, something went wrong. Is the server running?' }])
        }
      }
    } finally {
      setIsLoading(false)
      setStatusText('')
      abortRef.current = null
    }
  }

  const handleSSEEvent = (event: string, data: Record<string, unknown>) => {
    switch (event) {
      case 'status':
        setStatusText(data.text as string)
        break

      case 'text-delta':
        setStreamingText((prev) => prev + (data.content as string))
        setStatusText('')
        break

      case 'result': {
        const reply = data.reply as string
        const resultTodos = data.todos as Todo[]
        // Use the full reply (streaming text may be incomplete for multi-turn)
        setStreamingText('')
        setMessages((prev) => [...prev, { role: 'assistant', content: reply }])
        setTodos(resultTodos)
        onTodosChanged?.()
        setStatusText('')
        break
      }

      case 'error':
        setMessages((prev) => [...prev, { role: 'assistant', content: `Error: ${data.message}` }])
        setStreamingText('')
        setStatusText('')
        break
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 flex h-14 w-14 items-center justify-center rounded-full bg-red-500 text-white shadow-lg hover:bg-red-600 active:bg-red-700"
        aria-label="Open chat"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
        </svg>
      </button>
    )
  }

  return (
    <div className="fixed bottom-6 right-6 flex h-[480px] w-[360px] flex-col rounded-xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <div className={`h-2 w-2 rounded-full ${isLoading ? 'animate-pulse bg-yellow-500' : 'bg-green-500'}`} />
          <span className="text-sm font-medium text-gray-900 dark:text-gray-100">Todo Assistant</span>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="rounded p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          aria-label="Close chat"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {messages.length === 0 && !isLoading && (
          <p className="text-center text-xs text-gray-400 dark:text-gray-500">
            Ask me to manage your todos!<br />
            e.g. "Add a task: buy groceries"
          </p>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`mb-3 flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-red-500 text-white'
                  : 'bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100'
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {/* Streaming text (tokens arriving in real-time) */}
        {streamingText && (
          <div className="mb-3 flex justify-start">
            <div className="max-w-[85%] rounded-lg bg-gray-100 px-3 py-2 text-sm whitespace-pre-wrap text-gray-900 dark:bg-gray-800 dark:text-gray-100">
              {streamingText}
              <span className="ml-0.5 inline-block h-4 w-1 animate-pulse bg-gray-400" />
            </div>
          </div>
        )}

        {/* Status indicator (thinking, tool calls) */}
        {isLoading && statusText && !streamingText && (
          <div className="mb-3 flex justify-start">
            <div className="flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 dark:bg-gray-800">
              <svg className="h-3.5 w-3.5 animate-spin text-red-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span className="text-xs text-gray-500 dark:text-gray-400">{statusText}</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 px-3 py-2 dark:border-gray-700">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            disabled={isLoading}
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
          <button
            onClick={sendMessage}
            disabled={isLoading || !input.trim()}
            className="rounded-lg bg-red-500 px-3 py-2 text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Send message"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
