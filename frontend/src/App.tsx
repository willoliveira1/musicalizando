import { useEffect, useState } from 'react'

type HealthResponse = {
  status: string
  version: string
  time: string
}

type EchoResponse = {
  message: string
  receivedAt: string
}

function App() {
  const [health, setHealth] = useState<{ ok: true; data: HealthResponse } | { ok: false; error: string } | null>(null)
  const [message, setMessage] = useState('')
  const [echoResult, setEchoResult] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return (await res.json()) as HealthResponse
      })
      .then((data) => setHealth({ ok: true, data }))
      .catch((err: unknown) => setHealth({ ok: false, error: String(err) }))
  }, [])

  const enviarPost = async () => {
    try {
      const res = await fetch('/api/echo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      })
      const data = (await res.json()) as EchoResponse
      setEchoResult(JSON.stringify(data))
    } catch (err) {
      setEchoResult(`erro — ${String(err)}`)
    }
  }

  return (
    <main>
      <h1>Agrega Músicas</h1>

      {health === null && <p>API: carregando...</p>}
      {health?.ok === true && (
        <p style={{ color: 'green' }}>
          API: ok (v{health.data.version})
        </p>
      )}
      {health?.ok === false && (
        <p style={{ color: 'red' }}>API: erro — {health.error}</p>
      )}

      <div>
        <input
          aria-label="mensagem"
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <button onClick={enviarPost}>Enviar POST</button>
      </div>

      {echoResult !== null && <p aria-label="resultado">{echoResult}</p>}
    </main>
  )
}

export default App
