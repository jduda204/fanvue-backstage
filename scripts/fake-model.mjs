/* A tiny OpenAI-compatible model for demos and tests. It answers every chat
   with a short, friendly draft and never contacts anything. Port 5901. */
import { createServer } from 'node:http'
const PORT = Number(process.env.MODEL_PORT) || 5901
createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    res.setHeader('content-type', 'application/json')
    if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'demo-model' }] }))
    let last = ''
    try {
      const msgs = JSON.parse(Buffer.concat(chunks).toString()).messages ?? []
      last = String(msgs.filter((m) => m.role === 'user').pop()?.content ?? '')
    } catch { /* keep going */ }
    const text = /recipe|pasta/i.test(last)
      ? 'Aw, I am so glad you enjoyed the stream! The pasta is just lemon, garlic, olive oil and lots of parmesan. I will post the full recipe on Sunday.'
      : /custom|shout/i.test(last)
        ? 'Thank you for asking, that is so sweet! I do a few personal clips each week. Tell me a little about what you have in mind and I will let you know what I can do.'
        : 'Thank you so much for the message, it really made my day! New posts go up most evenings around 6 pm, with a longer one on Fridays. Let me know what you would like to see more of.'
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: text } }] }))
  })
}).listen(PORT, '127.0.0.1', () => console.log(`Demo model on http://127.0.0.1:${PORT}/v1`))
