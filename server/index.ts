import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { runAgentStream } from './agent.js'

const app = express()
const PORT = 3001

app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:5174'] }))
app.use(express.json())

const activeConnections = new Set<express.Response>()

app.post('/api/chat', async (req, res) => {
  const { message, todos } = req.body

  if (!message || typeof message !== 'string') {
    res.status(400).json({ error: 'message is required' })
    return
  }

  // SSE headers — critical for proper streaming
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()

  activeConnections.add(res)

  // Heartbeat to keep connection alive through proxies
  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n')
  }, 15000)

  req.on('close', () => {
    clearInterval(heartbeat)
    activeConnections.delete(res)
  })

  const authHeader = req.headers.authorization
  const accessToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined

  try {
    for await (const event of runAgentStream(message, todos ?? [], accessToken)) {
      const ok = res.write(`event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`)
      // Backpressure: wait for drain if buffer is full
      if (!ok) {
        await new Promise<void>((resolve) => res.once('drain', resolve))
      }
    }
    res.write('data: [DONE]\n\n')
  } catch (err) {
    console.error('Agent error:', err)
    res.write(`event: error\ndata: ${JSON.stringify({ message: 'Agent failed to process request' })}\n\n`)
  } finally {
    clearInterval(heartbeat)
    activeConnections.delete(res)
    res.end()
  }
})

app.listen(PORT, () => {
  console.log(`Todo agent server running on http://localhost:${PORT}`)
})
