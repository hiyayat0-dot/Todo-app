import { useState } from 'react'

interface TodoFormProps {
  onAdd: (text: string, description: string) => void
  onCancel: () => void
}

export function TodoForm({ onAdd, onCancel }: TodoFormProps) {
  const [text, setText] = useState('')
  const [description, setDescription] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return
    onAdd(trimmed, description.trim())
    setText('')
    setDescription('')
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onCancel()
  }

  return (
    <form onSubmit={handleSubmit} className="mt-2 rounded-lg border border-gray-300 dark:border-gray-700">
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Task name"
        autoFocus
        className="w-full rounded-t-lg bg-transparent px-3 pt-3 pb-1 text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none dark:text-gray-100 dark:placeholder-gray-500"
      />
      <div className="px-3 pb-2">
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Description"
          className="w-full bg-transparent text-xs text-gray-500 placeholder-gray-400 focus:outline-none dark:text-gray-400 dark:placeholder-gray-500"
        />
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-gray-200 px-3 py-2 dark:border-gray-700">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!text.trim()}
          className="rounded-md bg-red-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-red-500 dark:hover:bg-red-600"
        >
          Add task
        </button>
      </div>
    </form>
  )
}
