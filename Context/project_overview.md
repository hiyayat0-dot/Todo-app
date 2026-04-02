---
name: Todo App Project Overview
description: Architecture and tech stack of the todo app with AI agent integration
type: project
---

## Todo App with AI Agent

A Todoist-style todo app with an integrated AI assistant powered by the Claude Agent SDK.

### Tech Stack
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4
- **Backend:** Express.js (port 3001)
- **AI:** @anthropic-ai/claude-agent-sdk with Claude Code OAuth (subscription auth, no API key)
- **Storage:** localStorage (frontend), in-memory store (backend, synced per request)

### Architecture
- React frontend (port 5173/5174) communicates with Express backend via `POST /api/chat`
- Backend uses `claudeCodeProcessEnv()` to strip `ANTHROPIC_API_KEY` from env, forcing SDK to use OAuth token from `~/.claude.json`
- Agent has 5 CRUD tools registered as an MCP server
- Frontend sends current todos with each request; backend syncs to in-memory store; tools mutate store; updated todos returned to frontend

### Key Files
- `server/agent.ts` — Agent logic with `query()`, system prompt, tool config
- `server/claudeEnv.ts` — OAuth env helper (strips API key)
- `server/tools/index.ts` — Tool registry + MCP server
- `server/tools/*.ts` — Individual tool files (listTodos, addTodo, editTodo, toggleTodo, deleteTodo)
- `server/tools/store.ts` — Shared in-memory todo store
- `src/components/FloatingChat.tsx` — Chat bubble UI (bottom-right)
- `src/components/TodoItem.tsx` — Todo item with edit/delete/toggle
- `src/components/TodoForm.tsx` — Add task form (Todoist-style)

### Agent Config
- Model: `claude-haiku-4-5`
- `permissionMode: 'acceptEdits'` + `allowedTools` whitelist — required to avoid permission prompts
- `maxTurns: 5`
- Tools use `tool()` + `createSdkMcpServer()` from the Agent SDK

**Why:** Building a personal todo app with AI assistance, using Claude subscription (no API costs).

**How to apply:** When working on this project, remember the OAuth pattern requires no ANTHROPIC_API_KEY in env, and always restart the server after backend changes.
