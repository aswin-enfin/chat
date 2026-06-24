// Phase 2 — User registration
import { useState } from 'react';

interface Props {
  serverUrl: string;
  apiKey: string;
  onRegistered: (userId: string, userName: string) => void;
}

export default function RegisterModal({ serverUrl, apiKey, onRegistered }: Props) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${serverUrl}/api/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), apiKey }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `Server returned ${res.status}`);
      }

      const data = await res.json();
      onRegistered(data.userId, data.name ?? name.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.overlay}>
      <form style={styles.card} onSubmit={handleSubmit}>
        <h2 style={styles.title}>Join Chat</h2>
        <input
          style={styles.input}
          type="text"
          placeholder="Your display name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
        {error && <p style={styles.error}>{error}</p>}
        <button style={styles.button} type="submit" disabled={loading || !name.trim()}>
          {loading ? 'Joining…' : 'Join'}
        </button>
      </form>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    background: '#f0f2f5',
  },
  card: {
    background: '#fff',
    borderRadius: 12,
    padding: '2rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
    minWidth: 320,
    boxShadow: '0 4px 20px rgba(0,0,0,0.1)',
  },
  title: {
    margin: 0,
    fontSize: '1.5rem',
    fontFamily: 'sans-serif',
  },
  input: {
    padding: '0.6rem 0.8rem',
    fontSize: '1rem',
    borderRadius: 6,
    border: '1px solid #ccc',
    outline: 'none',
  },
  button: {
    padding: '0.7rem',
    fontSize: '1rem',
    borderRadius: 6,
    border: 'none',
    background: '#2563eb',
    color: '#fff',
    cursor: 'pointer',
  },
  error: {
    color: '#dc2626',
    margin: 0,
    fontSize: '0.875rem',
    fontFamily: 'sans-serif',
  },
};
