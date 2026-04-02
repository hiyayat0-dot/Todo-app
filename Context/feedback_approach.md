---
name: Feedback on approach and workflow
description: Corrections and validated approaches from working on the todo app
type: feedback
---

- Always restart the server after backend code changes — stale servers cause confusing bugs (e.g., permission prompts appearing even after fix was applied).
  **Why:** User hit this issue when `permissionMode` and `allowedTools` were added but old server was still running.
  **How to apply:** Remind user to restart server after backend changes. Kill stale processes on port 3001.

- Don't add complex streaming (SSE) when simple JSON request/response works fine.
  **Why:** SSE streaming broke the agent — got stuck on "Connecting..." and never completed. User asked to revert.
  **How to apply:** Keep the chat API simple. Use plain POST with JSON response.

- Don't add loading effects on the todo list when agent is busy — user explicitly removed this.
  **Why:** User didn't want the pulse/opacity animation on todo items during agent work.
  **How to apply:** Only show loading state inside the chat bubble, not on the todo list itself.

- CORS config must include all possible Vite ports (5173 and 5174).
  **Why:** Vite auto-increments port if 5173 is in use.
  **How to apply:** Allow both ports in Express CORS config.
