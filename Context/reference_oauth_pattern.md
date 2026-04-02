---
name: Claude Code OAuth Pattern Reference
description: How to use Claude subscription auth with the Agent SDK (claude-local-lite pattern)
type: reference
---

The `claude-local-lite` project documents a pattern for using Claude Code's OAuth credentials with `@anthropic-ai/claude-agent-sdk`:

1. User runs `claude login` → stores OAuth token in `~/.claude.json`
2. `claudeCodeProcessEnv()` strips `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` from `process.env`
3. Pass the sanitized env to `query()` via `options.env`
4. SDK sees no API key → falls back to `~/.claude.json` OAuth token → uses subscription
5. Toggle: `USE_CLAUDE_CODE_OAUTH=false` to switch back to API key mode

**Key rule:** Never set `ANTHROPIC_API_KEY` in the environment if you want OAuth/subscription auth — it silently overrides the OAuth token.

**Limitation:** Only works locally where Claude Code is logged in. Not deployable to servers for other users.
