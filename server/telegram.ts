import { Bot, InlineKeyboard } from 'grammy'
import { spawn, type ChildProcess } from 'node:child_process'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFile, mkdir } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { runAgentStream } from './agent.js'
import { createServiceClient } from './lib/supabase.js'
import type { Todo } from './tools/index.js'

const execFileAsync = promisify(execFile)

const PROJECT_ROOT = process.cwd()
const CLAUDE_PATH = process.env.CLAUDE_PATH || '/Users/taufikhidayat/.local/bin/claude'
const CLAUDE_TIMEOUT = 5 * 60 * 1000 // 5 minutes
const TELEGRAM_MAX_LENGTH = 4096
const STATUS_DEBOUNCE_MS = 2000

// ── Quick shell command runner ──────────────────────────────────────

async function runShell(cmd: string, args: string[]): Promise<string> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd: PROJECT_ROOT,
      timeout: 30_000,
      maxBuffer: 512 * 1024,
    })
    return (stdout || stderr || '(no output)').trim()
  } catch (err: any) {
    return (err.stdout || err.stderr || err.message || 'Command failed').trim()
  }
}

// ── Tool name → friendly status label ───────────────────────────────

function toolLabel(name: string, input: any): string {
  switch (name) {
    case 'Read': return `Reading ${basename(input?.file_path || 'file')}`
    case 'Edit': return `Editing ${basename(input?.file_path || 'file')}`
    case 'Write': return `Writing ${basename(input?.file_path || 'file')}`
    case 'Bash': return 'Running command'
    case 'Glob': return 'Searching files'
    case 'Grep': return 'Searching code'
    case 'Agent': return 'Running sub-agent'
    default: return `Running ${name}`
  }
}

// ── Active process tracking (for /stop) ─────────────────────────────

let activeProcess: ChildProcess | null = null
let activeAbort: AbortController | null = null
let hasConversation = false // Track if we have an ongoing Claude Code session

function cancelActive(): boolean {
  let cancelled = false
  if (activeProcess && !activeProcess.killed) {
    activeProcess.kill('SIGTERM')
    cancelled = true
  }
  if (activeAbort) {
    activeAbort.abort()
    cancelled = true
  }
  activeProcess = null
  activeAbort = null
  return cancelled
}

// ── Auth middleware ──────────────────────────────────────────────────

function createAuthMiddleware(ownerId: number) {
  return async (ctx: any, next: () => Promise<void>) => {
    if (ctx.from?.id !== ownerId) {
      await ctx.reply('Unauthorized.')
      return
    }
    await next()
  }
}

// ── Claude Code CLI execution with live status ─────────────────────

async function runClaudeCode(
  prompt: string,
  chatId: number,
  bot: Bot
): Promise<void> {
  // Cancel any previous running task
  cancelActive()

  const args = [
    '-p', prompt,
    '--output-format', 'stream-json',
    '--verbose',
    '--allowedTools', 'Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep',
  ]
  if (hasConversation) {
    args.push('--continue')
  }
  console.log(`[telegram] Running: claude ${hasConversation ? '--continue ' : ''}-p "${prompt.slice(0, 50)}..."`)

  const child = spawn(CLAUDE_PATH, args, {
    cwd: PROJECT_ROOT,
    env: { ...process.env, PATH: `${process.env.HOME}/.local/bin:${process.env.PATH}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  activeProcess = child

  // Timeout kill
  const timeout = setTimeout(() => {
    child.kill('SIGTERM')
  }, CLAUDE_TIMEOUT)

  // ── Live status tracking ──────────────────────────────────────
  let statusMessageId: number | null = null
  const steps: string[] = []
  let resultText = ''
  let tokensIn = 0
  let tokensOut = 0
  let hadFileChanges = false
  let lastEditTime = 0
  let pendingEdit = false
  let editTimer: ReturnType<typeof setTimeout> | null = null

  async function updateStatus(newStep?: string) {
    // Mark previous step as done, add new step as in-progress
    if (newStep) {
      if (steps.length > 0) {
        steps[steps.length - 1] = steps[steps.length - 1].replace('...', '')
      }
      steps.push(newStep + '...')
    }

    const text = steps.map((s, i) =>
      i < steps.length - 1 ? `done: ${s}` : `now: ${s}`
    ).join('\n')

    if (!text) return

    const now = Date.now()
    const timeSinceLastEdit = now - lastEditTime

    // Debounce: don't edit faster than every 2 seconds
    if (timeSinceLastEdit < STATUS_DEBOUNCE_MS) {
      if (!pendingEdit) {
        pendingEdit = true
        editTimer = setTimeout(() => {
          pendingEdit = false
          updateStatus() // retry without new step
        }, STATUS_DEBOUNCE_MS - timeSinceLastEdit)
      }
      return
    }

    lastEditTime = now

    try {
      if (!statusMessageId) {
        const msg = await bot.api.sendMessage(chatId, text)
        statusMessageId = msg.message_id
      } else {
        await bot.api.editMessageText(chatId, statusMessageId, text)
      }
    } catch {
      // Ignore edit failures (message unchanged, rate limited, etc.)
    }
  }

  // Send initial status
  await updateStatus('Thinking')

  // ── Parse NDJSON stream ───────────────────────────────────────
  let buffer = ''

  child.stdout.on('data', (data: Buffer) => {
    buffer += data.toString()
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? '' // keep incomplete last line in buffer

    for (const line of lines) {
      if (!line.trim()) continue
      try {
        const event = JSON.parse(line)
        if (event.type === 'assistant') {
          const content = event.message?.content ?? []
          for (const block of content) {
            if (block.type === 'tool_use') {
              updateStatus(toolLabel(block.name, block.input))
              // Track if any files were changed
              if (['Edit', 'Write'].includes(block.name)) {
                hadFileChanges = true
              }
            } else if (block.type === 'text' && block.text?.trim()) {
              resultText += block.text
            }
          }
        } else if (event.type === 'result') {
          if (event.result) resultText = event.result
          if (event.usage) {
            tokensIn = (event.usage.input_tokens || 0) + (event.usage.cache_read_input_tokens || 0) + (event.usage.cache_creation_input_tokens || 0)
            tokensOut = event.usage.output_tokens || 0
          }
        }
      } catch {
        // Skip unparseable lines
      }
    }
  })

  child.stderr.on('data', (data: Buffer) => {
    console.log(`[telegram] stderr: ${data.toString().slice(0, 200)}`)
  })

  child.on('error', (err) => {
    console.error(`[telegram] Spawn error:`, err)
  })

  return new Promise<void>((resolve) => {
    child.on('close', async (code, signal) => {
      clearTimeout(timeout)
      if (editTimer) clearTimeout(editTimer)
      if (activeProcess === child) activeProcess = null

      // Mark last step as done in status
      if (steps.length > 0) {
        steps[steps.length - 1] = steps[steps.length - 1].replace('...', '')
      }

      // Update status message with final status + cost
      if (statusMessageId && steps.length > 0) {
        const tokensLine = tokensIn > 0 ? `\n\nTokens: ${tokensIn.toLocaleString()} in / ${tokensOut.toLocaleString()} out` : ''
        const finalStatus = steps.map(s => `done: ${s}`).join('\n') + tokensLine
        try {
          await bot.api.editMessageText(chatId, statusMessageId, finalStatus)
        } catch {}
      }

      // Send the final result as a separate message
      if (signal === 'SIGTERM' && !resultText.trim()) {
        await bot.api.sendMessage(chatId, 'Cancelled.')
      } else if (!resultText.trim()) {
        await sendChunkedOutput(bot, chatId, code === 0 ? 'Done (no output).' : `Process exited with code ${code}.`)
      } else {
        hasConversation = true
        await sendChunkedOutput(bot, chatId, resultText.trim())

        // Show inline keyboard if files were changed
        if (hadFileChanges) {
          const keyboard = new InlineKeyboard()
            .text('Show Diff', 'action:diff')
            .text('Commit', 'action:commit')
            .text('Revert', 'action:revert')
          await bot.api.sendMessage(chatId, 'Files were changed. What next?', {
            reply_markup: keyboard,
          })
        }
      }
      resolve()
    })
  })
}

// ── Todo agent (reuses existing runAgentStream) ─────────────────────

async function runTodoAgent(message: string): Promise<string> {
  // Cancel any previous running task
  cancelActive()

  const abort = new AbortController()
  activeAbort = abort

  const db = createServiceClient()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) return 'Error: SUPABASE_SERVICE_ROLE_KEY not configured'

  // Look up the owner's Supabase user ID from their email or first user
  const { data: { users } } = await db.auth.admin.listUsers({ perPage: 1 })
  const ownerId = users?.[0]?.id
  if (!ownerId) return 'Error: No Supabase user found'

  // Fetch todos for this specific user
  const { data: todosRaw } = await db
    .from('todos')
    .select('*')
    .eq('user_id', ownerId)
    .order('created_at', { ascending: false })

  const todos: Todo[] = (todosRaw ?? []).map((t: any) => ({
    id: t.id,
    text: t.text,
    description: t.description ?? '',
    completed: t.completed,
    createdAt: new Date(t.created_at).getTime(),
  }))

  let reply = ''
  try {
    for await (const event of runAgentStream(message, todos, serviceRoleKey, ownerId)) {
      if (abort.signal.aborted) return 'Cancelled.'
      if (event.event === 'text-delta') {
        reply += (event.data as any).content ?? ''
      } else if (event.event === 'result') {
        if (!reply) reply = (event.data as any).reply ?? 'Done!'
      } else if (event.event === 'error') {
        reply = `Error: ${(event.data as any).message}`
      }
    }
  } finally {
    if (activeAbort === abort) activeAbort = null
  }

  return reply || 'No response from agent.'
}

// ── Message chunking for Telegram ───────────────────────────────────

async function sendChunkedOutput(
  bot: Bot,
  chatId: number,
  text: string
): Promise<void> {
  // Split into chunks respecting Telegram's 4096 char limit
  for (let i = 0; i < text.length; i += TELEGRAM_MAX_LENGTH) {
    const chunk = text.slice(i, i + TELEGRAM_MAX_LENGTH)
    try {
      await bot.api.sendMessage(chatId, chunk)
    } catch {
      // Fallback: ignore send failures for individual chunks
    }
  }
}

// ── Bot setup & export ──────────────────────────────────────────────

export function startTelegramBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const ownerIdStr = process.env.TELEGRAM_OWNER_ID

  if (!token) {
    console.log('TELEGRAM_BOT_TOKEN not set — Telegram bot disabled')
    return
  }

  if (!ownerIdStr) {
    console.log('TELEGRAM_OWNER_ID not set — Telegram bot disabled')
    return
  }

  const ownerId = Number(ownerIdStr)
  const bot = new Bot(token)

  // Auth — only owner can use
  bot.use(createAuthMiddleware(ownerId))

  // /start command
  bot.command('start', (ctx) =>
    ctx.reply(
      'Todo + Code Bot\n\n' +
        'Commands:\n' +
        '/todo <message> — Manage todos\n' +
        '/code <prompt> — Run Claude Code\n' +
        '/git <cmd> — Git shortcuts (status, log, diff, push, pull)\n' +
        '/diff — Show uncommitted changes\n' +
        '/commit <msg> — Stage all + commit\n' +
        '/stop — Cancel current task\n' +
        '/new — Fresh conversation\n\n' +
        'Or just send any message to run Claude Code.\n' +
        'Follow-ups keep context. Cost shown after each run.'
    )
  )

  // /stop command — cancel active task
  bot.command('stop', async (ctx) => {
    const cancelled = cancelActive()
    await ctx.reply(cancelled ? 'Stopped.' : 'Nothing running.')
  })

  // /new command — start fresh conversation (no --continue)
  bot.command('new', async (ctx) => {
    hasConversation = false
    await ctx.reply('New conversation started. Next message will start fresh.')
  })

  // ── Git shortcuts ───────────────────────────────────────────────

  bot.command('git', async (ctx) => {
    const subcmd = ctx.match || 'status'
    const allowed = ['status', 'log', 'branch', 'diff', 'stash', 'pull', 'push', 'fetch']
    const parts = subcmd.split(' ')

    if (!allowed.includes(parts[0])) {
      await ctx.reply(`Allowed: ${allowed.join(', ')}`)
      return
    }

    await ctx.api.sendChatAction(ctx.chat.id, 'typing')
    const output = await runShell('git', parts)
    await sendChunkedOutput(bot, ctx.chat.id, output)
  })

  bot.command('diff', async (ctx) => {
    await ctx.api.sendChatAction(ctx.chat.id, 'typing')
    const output = await runShell('git', ['diff'])
    await sendChunkedOutput(bot, ctx.chat.id, output || 'No changes.')
  })

  bot.command('commit', async (ctx) => {
    const message = ctx.match
    if (!message) {
      await ctx.reply('Usage: /commit <message>\nExample: /commit fix login bug')
      return
    }

    await ctx.api.sendChatAction(ctx.chat.id, 'typing')

    // Stage all changes, commit, and show result
    await runShell('git', ['add', '-A'])
    const output = await runShell('git', ['commit', '-m', message])
    await sendChunkedOutput(bot, ctx.chat.id, output)

    // Offer push button
    const keyboard = new InlineKeyboard().text('Push', 'action:push')
    await bot.api.sendMessage(ctx.chat.id, 'Push to remote?', { reply_markup: keyboard })
  })

  // ── Inline keyboard callbacks ─────────────────────────────────

  bot.callbackQuery('action:diff', async (ctx) => {
    await ctx.answerCallbackQuery()
    await ctx.api.sendChatAction(ctx.chat.id, 'typing')
    const output = await runShell('git', ['diff'])
    await sendChunkedOutput(bot, ctx.chat.id, output || 'No changes.')
  })

  bot.callbackQuery('action:commit', async (ctx) => {
    await ctx.answerCallbackQuery()
    await ctx.api.sendChatAction(ctx.chat.id, 'typing')

    // Auto-generate commit message from diff summary
    const diffStat = await runShell('git', ['diff', '--stat'])
    await runShell('git', ['add', '-A'])
    const output = await runShell('git', ['commit', '-m', `Update: ${diffStat.split('\n').pop()?.trim() || 'changes'}`])
    await sendChunkedOutput(bot, ctx.chat.id, output)

    const keyboard = new InlineKeyboard().text('Push', 'action:push')
    await bot.api.sendMessage(ctx.chat.id, 'Push to remote?', { reply_markup: keyboard })
  })

  bot.callbackQuery('action:revert', async (ctx) => {
    await ctx.answerCallbackQuery()
    await ctx.api.sendChatAction(ctx.chat.id, 'typing')
    const output = await runShell('git', ['checkout', '.'])
    await ctx.reply(output || 'Reverted all changes.')
  })

  bot.callbackQuery('action:push', async (ctx) => {
    await ctx.answerCallbackQuery()
    await ctx.api.sendChatAction(ctx.chat.id, 'typing')
    const output = await runShell('git', ['push'])
    await sendChunkedOutput(bot, ctx.chat.id, output)
  })

  // /todo command — routes to todo agent
  bot.command('todo', async (ctx) => {
    const message = ctx.match
    if (!message) {
      await ctx.reply('Usage: /todo <message>\nExample: /todo show my todos')
      return
    }

    await ctx.api.sendChatAction(ctx.chat.id, 'typing')

    try {
      const reply = await runTodoAgent(message)
      await sendChunkedOutput(bot, ctx.chat.id, reply)
    } catch (err) {
      await ctx.reply(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
  })

  // /code command — routes to Claude Code CLI
  bot.command('code', async (ctx) => {
    const prompt = ctx.match
    if (!prompt) {
      await ctx.reply('Usage: /code <prompt>\nExample: /code add a login form')
      return
    }

    try {
      await runClaudeCode(prompt, ctx.chat.id, bot)
    } catch (err) {
      await ctx.reply(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
  })

  // Photo messages — download image and pass to Claude Code
  bot.on('message:photo', async (ctx) => {
    try {
      // Get the highest resolution photo
      const photos = ctx.message.photo
      const photo = photos[photos.length - 1]
      const file = await ctx.api.getFile(photo.file_id)
      const fileUrl = `https://api.telegram.org/file/bot${token}/${file.file_path}`

      // Download and save to temp directory
      const imgDir = join(PROJECT_ROOT, '.telegram-images')
      await mkdir(imgDir, { recursive: true })
      const ext = file.file_path?.split('.').pop() || 'jpg'
      const imgPath = join(imgDir, `telegram-${Date.now()}.${ext}`)

      const response = await fetch(fileUrl)
      const buffer = Buffer.from(await response.arrayBuffer())
      await writeFile(imgPath, buffer)

      console.log(`[telegram] Downloaded image: ${imgPath} (${buffer.length} bytes)`)

      // Build prompt with image reference
      const caption = ctx.message.caption || 'Analyze this image'
      const prompt = `The user sent an image. Read the image file at ${imgPath} first, then: ${caption}`

      await runClaudeCode(prompt, ctx.chat.id, bot)
    } catch (err) {
      await ctx.reply(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
  })

  // Plain text messages — default to Claude Code
  bot.on('message:text', async (ctx) => {
    try {
      await runClaudeCode(ctx.message.text, ctx.chat.id, bot)
    } catch (err) {
      await ctx.reply(`Error: ${err instanceof Error ? err.message : String(err)}`)
    }
  })

  // Error handler
  bot.catch((err) => {
    console.error('Telegram bot error:', err)
  })

  // Start polling
  bot.start()
  console.log('Telegram bot started (polling mode)')
}
