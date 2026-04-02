# Telegram Bot — Command Reference

## Setup

1. Create bot via [@BotFather](https://t.me/BotFather) on Telegram
2. Get your user ID from [@userinfobot](https://t.me/userinfobot)
3. Add to `.env`:
   ```
   TELEGRAM_BOT_TOKEN=<from BotFather>
   TELEGRAM_OWNER_ID=<your Telegram user ID>
   SUPABASE_SERVICE_ROLE_KEY=<from Supabase dashboard>
   ```
4. Start server: `npm run dev:server`

## Commands

### Claude Code

| Command | Description |
|---------|-------------|
| `<any text>` | Runs Claude Code with your message (default) |
| `/code <prompt>` | Explicitly run Claude Code |
| `/new` | Start a fresh conversation (reset context) |
| `/stop` | Cancel the current running task |

Follow-up messages automatically keep context (`--continue`).

### Todo Management

| Command | Description |
|---------|-------------|
| `/todo show my todos` | List all todos |
| `/todo add <title>` | Add a new todo |
| `/todo complete <title>` | Mark todo as done |
| `/todo delete <title>` | Remove a todo |

Uses the same Claude Agent as the web app (Supabase DB + RLS).

### Git Shortcuts (instant, no AI)

| Command | Description |
|---------|-------------|
| `/git status` | Show working tree status |
| `/git log` | Recent commit history |
| `/git branch` | List branches |
| `/git diff` | Show all changes |
| `/git pull` | Pull from remote |
| `/git push` | Push to remote |
| `/git fetch` | Fetch from remote |
| `/git stash` | Stash changes |
| `/diff` | Shortcut for `/git diff` |
| `/commit <message>` | Stage all changes + commit |

### Media

| Input | Description |
|-------|-------------|
| Photo | Send an image — bot downloads it and passes to Claude Code |
| Photo + caption | Image + instruction (e.g., "implement this UI") |

## Inline Keyboards

After Claude Code **edits files**, buttons appear:

| Button | Action |
|--------|--------|
| `Show Diff` | Run `git diff` and show changes |
| `Commit` | Auto-commit with diff summary message |
| `Revert` | Discard all changes (`git checkout .`) |

After a **commit**, a button appears:

| Button | Action |
|--------|--------|
| `Push` | Push to remote |

## Live Status

While Claude Code works, a status message updates in real-time:

```
now: Thinking...
```
```
done: Thinking
now: Reading index.ts...
```
```
done: Thinking
done: Reading index.ts
done: Editing Login.tsx

Tokens: 22,450 in / 567 out
```

## Security

- Only `TELEGRAM_OWNER_ID` can use the bot — all other users are rejected
- Claude Code runs with `--allowedTools Write Edit Bash` (no permission prompts)
- 5-minute timeout on Claude Code processes
- Service role key is server-side only, never exposed

## Architecture

```
Telegram Message
  |
  server/telegram.ts (grammy, polling mode)
  |-- /todo      --> Claude Agent SDK (server/agent.ts)
  |-- /git,/diff --> Direct shell commands (instant)
  |-- /commit    --> git add -A + git commit
  |-- /code, text --> claude -p (Claude Code CLI, stream-json)
  |-- photo      --> Download image + claude -p
  |
  server/agent.ts      -- Todo agent with MCP tools
  server/tools/        -- Todo CRUD tools (Supabase)
  server/lib/supabase  -- DB clients (user + service role)
```
