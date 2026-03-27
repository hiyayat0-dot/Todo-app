/**
 * Returns a sanitized process environment for the Claude Agent SDK.
 *
 * When USE_CLAUDE_CODE_OAUTH is true (default), ANTHROPIC_API_KEY and
 * ANTHROPIC_AUTH_TOKEN are stripped from the environment. This forces the
 * SDK to fall back to the OAuth token stored in ~/.claude.json by
 * `claude login`, which uses the user's Claude subscription — no per-token
 * API cost.
 *
 * Set USE_CLAUDE_CODE_OAUTH=false to use a standard API key instead.
 */
export function claudeCodeProcessEnv(): Record<string, string> {
  const useOAuth = process.env.USE_CLAUDE_CODE_OAUTH !== 'false'

  const env: Record<string, string> = {}

  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue

    if (useOAuth && (key === 'ANTHROPIC_API_KEY' || key === 'ANTHROPIC_AUTH_TOKEN')) {
      continue
    }

    env[key] = value
  }

  return env
}
