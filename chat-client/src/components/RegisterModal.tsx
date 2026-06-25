// Phase 2 — User registration
import { useState } from 'react';

interface Props {
  serverUrl: string;
  apiKey: string;
  onRegistered: (userId: string, userName: string) => void;
}

const NAME_MIN = 2;
const NAME_MAX = 30;
const NAME_PATTERN = /^[A-Za-z0-9 _.'-]+$/;

function validateName(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Please enter your display name.';
  if (value.length < NAME_MIN) return `Name must be at least ${NAME_MIN} characters.`;
  if (value.length > NAME_MAX) return `Name must be ${NAME_MAX} characters or fewer.`;
  if (!NAME_PATTERN.test(value)) {
    return 'Use letters, numbers, spaces, and ( . _ \' - ) only.';
  }
  if (/\s{2,}/.test(value)) return 'Name cannot contain consecutive spaces.';
  return null;
}

export default function RegisterModal({ serverUrl, apiKey, onRegistered }: Props) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);

  function handleNameChange(value: string) {
    setName(value);
    if (touched) setNameError(validateName(value));
    if (error) setError('');
  }

  function handleNameBlur() {
    setTouched(true);
    setNameError(validateName(name));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validateName(name);
    setTouched(true);
    setNameError(validationError);
    if (validationError) return;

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
      <div style={styles.brandWrap}>
        <div style={styles.logo}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
            <path d="M12 2C6.48 2 2 6.04 2 11c0 2.5 1.13 4.74 2.94 6.36L4 22l4.84-1.27C10.06 21.21 11.02 21.4 12 21.4c5.52 0 10-4.04 10-9s-4.48-9-10-9z" fill="#764ba2"/>
            <path d="M16.5 13.2c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51-.17-.01-.37-.01-.57-.01-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.49 0 1.47 1.07 2.89 1.22 3.09.15.2 2.1 3.2 5.08 4.49.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35z" fill="#fff"/>
          </svg>
        </div>
        <h1 style={styles.brand}>ECHO</h1>
        <p style={styles.tagline}>Real-time messaging, made simple</p>
      </div>

      <form style={styles.card} onSubmit={handleSubmit} noValidate>
        <h2 style={styles.title}>Join a chat</h2>
        <p style={styles.subtitle}>Enter your name to start messaging</p>
        <input
          style={{ ...styles.input, ...(nameError ? styles.inputInvalid : null) }}
          type="text"
          placeholder="Your display name"
          value={name}
          maxLength={NAME_MAX + 5}
          onChange={(e) => handleNameChange(e.target.value)}
          onBlur={handleNameBlur}
          aria-invalid={nameError ? 'true' : 'false'}
          autoFocus
        />
        <div style={styles.helperRow}>
          {nameError ? (
            <p style={styles.error}>{nameError}</p>
          ) : (
            <p style={styles.hint}>{NAME_MIN}–{NAME_MAX} characters · letters, numbers, spaces</p>
          )}
          <span style={styles.counter}>
            {name.trim().length}/{NAME_MAX}
          </span>
        </div>
        {error && <p style={styles.error}>{error}</p>}
        <button style={styles.button} type="submit" disabled={loading || !!nameError || !name.trim()}>
          {loading ? 'Joining…' : 'Join chat'}
        </button>
      </form>

      <p style={styles.footer}>End-to-end encrypted · No phone number required</p>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    width: '100vw',
    height: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 50%, #4c1d95 100%)',
    overflow: 'hidden',
    boxSizing: 'border-box',
  },
  brandWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    marginBottom: '1.75rem',
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    background: 'rgba(255,255,255,0.95)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
    marginBottom: '0.75rem',
  },
  brand: {
    margin: 0,
    fontSize: '2.25rem',
    fontFamily: 'Outfit, -apple-system, BlinkMacSystemFont, sans-serif',
    fontWeight: 700,
    color: '#fff',
    letterSpacing: '0.18em',
    textShadow: '0 2px 8px rgba(0,0,0,0.25)',
  },
  tagline: {
    margin: '0.35rem 0 0 0',
    fontSize: '0.9rem',
    color: 'rgba(255,255,255,0.92)',
    fontFamily: 'inherit',
    letterSpacing: '0.02em',
  },
  card: {
    background: '#fff',
    borderRadius: 16,
    padding: '2rem 1.75rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.85rem',
    minWidth: 360,
    maxWidth: '90vw',
    boxShadow: '0 20px 50px rgba(0,0,0,0.28)',
  },
  title: {
    margin: 0,
    fontSize: '1.35rem',
    fontFamily: 'Outfit, -apple-system, BlinkMacSystemFont, sans-serif',
    fontWeight: 600,
    color: '#111b21',
    textAlign: 'center',
  },
  subtitle: {
    margin: '-0.4rem 0 0.5rem 0',
    fontSize: '0.875rem',
    color: '#667781',
    textAlign: 'center',
    fontFamily: 'inherit',
  },
  input: {
    padding: '0.85rem 1rem',
    fontSize: '1rem',
    borderRadius: 10,
    border: '1px solid #e9edef',
    outline: 'none',
    fontFamily: 'inherit',
    background: '#f0f2f5',
    transition: 'border-color 0.2s, background 0.2s',
  },
  button: {
    padding: '0.85rem',
    fontSize: '1rem',
    fontWeight: 600,
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: '#fff',
    cursor: 'pointer',
    fontFamily: 'inherit',
    marginTop: '0.25rem',
    transition: 'background 0.2s, transform 0.1s',
  },
  error: {
    color: '#d93025',
    margin: 0,
    fontSize: '0.85rem',
    fontFamily: 'inherit',
  },
  inputInvalid: {
    border: '1px solid #d93025',
    background: '#fff5f5',
  },
  helperRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
    marginTop: '-0.4rem',
  },
  hint: {
    margin: 0,
    fontSize: '0.78rem',
    color: '#667781',
    fontFamily: 'inherit',
  },
  counter: {
    fontSize: '0.75rem',
    color: '#667781',
    fontFamily: 'inherit',
    fontVariantNumeric: 'tabular-nums',
  },
  footer: {
    marginTop: '1.75rem',
    fontSize: '0.78rem',
    color: 'rgba(255,255,255,0.85)',
    fontFamily: 'inherit',
    letterSpacing: '0.02em',
  },
};
