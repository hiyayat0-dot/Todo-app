import { useState } from 'react'
import { useAuth } from './hooks/useAuth'
import { useTodos } from './hooks/useTodos'
import { useTheme } from './hooks/useTheme'
import { TodoForm } from './components/TodoForm'
import { TodoList } from './components/TodoList'
import { FloatingChat } from './components/FloatingChat'
import { LoginPage } from './components/LoginPage'

function App() {
  const { user, loading: authLoading, signIn, signUp, signOut } = useAuth()
  const { todos, setTodos, loading, addTodo, toggleTodo, editTodo, deleteTodo, refetch } = useTodos()
  const { theme, resolved, setTheme } = useTheme()
  const [showForm, setShowForm] = useState(false)

  const cycleTheme = () => {
    const order: Array<'light' | 'dark' | 'system'> = ['light', 'dark', 'system']
    const next = order[(order.indexOf(theme) + 1) % order.length]
    setTheme(next)
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white dark:bg-gray-950">
        <p className="text-sm text-gray-400">Loading...</p>
      </div>
    )
  }

  if (!user) {
    return <LoginPage onSignIn={signIn} onSignUp={signUp} />
  }

  const handleAdd = async (text: string, description: string) => {
    await addTodo(text, description)
    setShowForm(false)
  }

  const activeTodos = todos.filter((t) => !t.completed)
  const taskCount = activeTodos.length

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <div className="mx-auto max-w-2xl px-6 py-10">
        <header className="mb-6">
          <div className="flex items-center justify-between">
            <h1 className="text-[26px] font-bold text-gray-900 dark:text-gray-100">Today</h1>
            <div className="flex items-center gap-1">
              <button
                onClick={cycleTheme}
                className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
                title={`Theme: ${theme}`}
              >
                {resolved === 'dark' ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd" />
                  </svg>
                )}
              </button>
              <button
                onClick={signOut}
                className="rounded-md px-3 py-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
              >
                Sign Out
              </button>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            {loading ? '...' : `${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}`}
          </div>
        </header>

        <div className="border-t border-gray-200 dark:border-gray-800">
          {loading ? (
            <p className="py-8 text-center text-sm text-gray-400 dark:text-gray-500">Loading todos...</p>
          ) : (
            <TodoList
              todos={todos}
              onToggle={toggleTodo}
              onEdit={editTodo}
              onDelete={deleteTodo}
            />
          )}
        </div>

        {!loading && (
          showForm ? (
            <TodoForm onAdd={handleAdd} onCancel={() => setShowForm(false)} />
          ) : (
            <button
              onClick={() => setShowForm(true)}
              className="group flex w-full items-center gap-2.5 py-3 text-sm text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400"
            >
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full text-red-500 group-hover:bg-red-500 group-hover:text-white dark:text-red-400 dark:group-hover:bg-red-400 dark:group-hover:text-white">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
                </svg>
              </span>
              <span className="group-hover:text-red-500 dark:group-hover:text-red-400">Add task</span>
            </button>
          )
        )}
      </div>

      {import.meta.env.DEV && (
        <FloatingChat todos={todos} setTodos={setTodos} onTodosChanged={refetch} />
      )}
    </div>
  )
}

export default App
