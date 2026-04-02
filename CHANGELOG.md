# Changelog

All notable changes and improvements to this project are documented here.

---

## [0.6.0] - 2026-03-31
### Security: Per-Request Context (Fix Auth Bypass)
- Replaced global mutable `db` client and `todos` array in `store.ts` with `AsyncLocalStorage`
- Each concurrent request now gets its own isolated Supabase client and todos — prevents User A from accidentally using User B's auth context
- Tools (`addTodo`, `editTodo`, etc.) unchanged — `getDb()`/`getTodos()` now return request-scoped values
- Added early 401 rejection in `server/index.ts` if no access token provided

### Security: Rate Limiting + Body Size Limit
- Added `express-rate-limit` — 10 requests/minute/IP on `/api/chat`
- Added `express.json({ limit: '100kb' })` — prevents memory exhaustion from oversized payloads
- Added graceful shutdown handlers (`SIGTERM`/`SIGINT`) for clean SSE connection teardown

### Refactor: Extract useChat Hook
- Extracted all SSE/streaming/state logic from `FloatingChat.tsx` into `src/hooks/useChat.ts`
- `FloatingChat.tsx` is now a thin rendering component (~150 lines vs 257)
- Fixed `key={index}` anti-pattern — messages now have unique IDs

### Enhancement: Rich Chat Rendering
- Added `react-markdown` + `remark-gfm` for assistant message rendering (bold, lists, code blocks, tables, links, blockquotes)
- Created `ChatMarkdown` component with chat-optimized spacing and dark mode styling
- Streaming text also renders as markdown in real-time
- Added color-coded tool call icons (blue=list, green=add, amber=edit, purple=toggle, red=delete)
- Replaced spinner with bouncing dots animation for thinking state

### Hooks: Changelog Reminder
- Added `PostToolUse` hook on `Write|Edit` to remind updating CHANGELOG.md after code changes

### Files Added
- `src/hooks/useChat.ts` — SSE streaming, message state, tool status
- `src/components/ChatMarkdown.tsx` — Markdown renderer for chat messages

### Files Modified
- `server/tools/store.ts` — AsyncLocalStorage per-request context
- `server/tools/index.ts` — export `runWithContext` instead of `setTodos`/`setDb`
- `server/agent.ts` — push-based channel pattern for streaming within AsyncLocalStorage
- `server/index.ts` — rate limiting, body size limit, auth guard, graceful shutdown
- `src/components/FloatingChat.tsx` — thin rendering layer, markdown, tool icons
- `.claude/settings.local.json` — PostToolUse changelog hook

### Dependencies Added
- `express-rate-limit`
- `react-markdown`, `remark-gfm`

---

## [0.5.0] - 2026-03-29
### Code Review Fixes
- Added user_id guard in `useTodos.addTodo` — prevents null user_id inserts that bypass RLS
- Added `.catch()` and mounted guard in `useAuth` — prevents infinite loading on auth failure, prevents state updates on unmounted component
- Added input length validation to agent tools — `text` max 500 chars, `description` max 2000 chars (addTodo, editTodo)

---

## [0.4.0] - 2026-03-27
### Supabase Database + Auth + SSE Streaming + Deployment
- Replaced localStorage with Supabase PostgreSQL for data persistence
- Created `useTodos` hook with Supabase CRUD queries
- Added Supabase Auth with email/password login
- Created `LoginPage` component with sign in/sign up flow
- Added `user_id` column with Row Level Security (per-user todos)
- Added Sign Out button in header
- Implemented proper SSE streaming with named events (`status`, `text-delta`, `result`, `error`)
- SSE best practices: heartbeat (15s), backpressure handling, `flushHeaders()`, `X-Accel-Buffering: no`
- Real-time token streaming with blinking cursor in chat
- Status indicators showing agent activity (Thinking, Adding todo, etc.)
- AbortController support for cancellation
- Deployed to Vercel (https://todo-app-gold-ten-48.vercel.app)
- Connected to GitHub (https://github.com/hiyayat0-dot/Todo-app)
- AI agent chat hidden on production (requires local Claude Code OAuth)

### Files Added
- `src/lib/supabase.ts` — Supabase client
- `src/hooks/useTodos.ts` — Supabase CRUD hook
- `src/hooks/useAuth.ts` — Auth hook
- `src/components/LoginPage.tsx` — Login/signup page
- `server/lib/supabase.ts` — Server-side Supabase client with user auth
- `.env` — Supabase credentials (gitignored)

### Dependencies Added
- `@supabase/supabase-js`, `dotenv`

---

## [0.3.0] - 2026-03-26
### AI Agent Integration
- Added Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`) with OAuth subscription auth
- Created Express.js backend server (port 3001) for agent communication
- Implemented `claudeCodeProcessEnv()` to strip API key and use Claude Code OAuth token from `~/.claude.json`
- Created 5 CRUD agent tools as individual files with registry pattern:
  - `listTodos` — list all/active/completed todos
  - `addTodo` — add new todo with title and description
  - `editTodo` — update todo title or description
  - `toggleTodo` — toggle completed/active status
  - `deleteTodo` — remove a todo
- Created MCP server with `createSdkMcpServer()` for tool discovery
- Added `permissionMode: 'acceptEdits'` + `allowedTools` whitelist to avoid permission prompts
- Built floating chat bubble UI (bottom-right corner) with:
  - Expandable chat panel
  - Message history
  - Loading dots indicator
  - Send on Enter key
- Connected chat to backend via `POST /api/chat`
- Agent responses automatically update the todo list in real-time

### Files Added
- `server/index.ts` — Express server entry point
- `server/agent.ts` — Agent logic with `query()` and system prompt
- `server/claudeEnv.ts` — OAuth environment helper
- `server/tools/store.ts` — Shared in-memory todo store
- `server/tools/index.ts` — Tool registry and MCP server
- `server/tools/listTodos.ts`
- `server/tools/addTodo.ts`
- `server/tools/editTodo.ts`
- `server/tools/toggleTodo.ts`
- `server/tools/deleteTodo.ts`
- `server/tsconfig.json` — Server TypeScript config
- `src/components/FloatingChat.tsx` — Chat bubble component

### Dependencies Added
- `@anthropic-ai/claude-agent-sdk`
- `express`, `cors`, `zod`, `tsx`
- `@types/express`, `@types/cors`

---

## [0.2.0] - 2026-03-26
### UI Redesign — Todoist Style
- Redesigned interface to match Todoist aesthetic
- Changed heading to "Today" with task counter
- Replaced square checkboxes with circle checkboxes
- Added "+ Add task" button with red plus icon (replaces always-visible form)
- Inline form expands on click with task name + description fields
- Cancel/Add task buttons in form footer
- Delete button only appears on hover
- Added description field to Todo type and all components
- Added edit button (pencil icon) on hover for both active and completed tasks
- Edit mode shows inline form with Save/Cancel buttons
- Clean border separators between tasks

### Files Modified
- `src/types/todo.ts` — added `description` field
- `src/App.tsx` — Todoist-style layout, showForm toggle
- `src/components/TodoForm.tsx` — inline form with description input
- `src/components/TodoItem.tsx` — circle checkbox, edit/delete on hover, description display
- `src/components/TodoList.tsx` — simplified (returns null when empty)

---

## [0.1.0] - 2026-03-26
### Initial Setup
- Scaffolded project with Vite + React 19 + TypeScript
- Installed and configured Tailwind CSS v4 with `@tailwindcss/vite` plugin
- Created multi-component architecture:
  - `TodoForm` — input form to add todos
  - `TodoItem` — single todo with checkbox, edit, delete
  - `TodoList` — renders list of TodoItems
- Created `useLocalStorage` hook for data persistence
- Created `Todo` interface: `{ id, text, description, completed, createdAt }`
- Implemented CRUD operations: add, edit, delete, toggle complete
- Data persists in browser localStorage
- Dark mode support throughout
- Removed default Vite template files (hero.png, logos, App.css, icons.svg)
- Updated README.md with project documentation and implementation plan

### Files Created
- `src/types/todo.ts`
- `src/hooks/useLocalStorage.ts`
- `src/components/TodoForm.tsx`
- `src/components/TodoItem.tsx`
- `src/components/TodoList.tsx`

---

## Reverted Changes
- **SSE streaming for chat** — initially reverted due to "Connecting..." hang. Re-implemented in v0.4.0 with proper SSE: named events (`status`, `text-delta`, `result`, `error`), heartbeat, backpressure handling, and `ReadableStream` client parser. Now working.
- **Todo list loading effect** — added `animate-pulse` and `pointer-events-none` on todo items while agent was busy. Removed per user preference.

