import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { runAgent } from './agent.js'

const app = express()
const PORT = 3001

app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:5174'] }))
app.use(express.json())

app.post('/api/chat', async (req, res) => {
  const { message, todos } = req.body

  if (!message || typeof message !== 'string') {
    res.status(400).json({ error: 'message is required' })
    return
  }

  try {
    const authHeader = req.headers.authorization
    const accessToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined
    const result = await runAgent(message, todos ?? [], accessToken)
    res.json(result)
  } catch (err) {
    console.error('Agent error:', err)
    res.status(500).json({ error: 'Agent failed to process request' })
  }
})

app.listen(PORT, () => {
  console.log(`Todo agent server running on http://localhost:${PORT}`)
})
