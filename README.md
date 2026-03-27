# Todo App

A simple todo application built with React, TypeScript, Vite, and Tailwind CSS.

## Features

- **Add** new todos
- **Edit** existing todos (double-click to edit inline)
- **Delete** todos
- **Mark complete** / uncomplete todos
- **Persist** data in localStorage (survives page refresh)

## Tech Stack

- React 19 + TypeScript
- Vite
- Tailwind CSS v4

## Project Structure

```
src/
  types/
    todo.ts            # Todo interface
  components/
    TodoForm.tsx       # Input form to add new todos
    TodoItem.tsx       # Single todo item (display, edit, delete, toggle)
    TodoList.tsx       # Renders list of TodoItems
  hooks/
    useLocalStorage.ts # Custom hook for localStorage persistence
  App.tsx              # Main app - state management, layout
  index.css            # Tailwind base imports
```

## Getting Started

```bash
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

## Implementation Plan

### Step 1: Install & configure Tailwind CSS v4
- Install `tailwindcss @tailwindcss/vite`
- Add Tailwind plugin to `vite.config.ts`
- Update `index.css` with `@import "tailwindcss"`
- Remove `App.css`

### Step 2: Create types
- `src/types/todo.ts` — `Todo` interface: `{ id: string, text: string, completed: boolean, createdAt: number }`

### Step 3: Create `useLocalStorage` hook
- Generic hook that reads/writes state to localStorage
- Handles JSON parse/stringify and initial value fallback

### Step 4: Build components
- **TodoForm** — input + submit button to add todos
- **TodoItem** — displays todo with checkbox, text (editable on click), delete button
- **TodoList** — maps over todos array and renders TodoItems

### Step 5: Wire up App.tsx
- Use `useLocalStorage` hook for todos state
- CRUD handler functions (add, toggle, edit, delete)
- Clean layout with centered container
- Pass handlers down to components

### Step 6: Clean up
- Remove unused template assets (hero.png, logos)
- Remove `App.css`

## Verification

1. `npm run dev` — app loads without errors
2. Add a todo — appears in the list
3. Toggle complete — visual strikethrough
4. Edit a todo — inline text editing
5. Delete a todo — removed from list
6. Refresh page — todos persist from localStorage
7. `npm run build` — builds without TypeScript errors
