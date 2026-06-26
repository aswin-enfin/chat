// Persistent app header — always visible, regardless of what the chat
// area is rendering. Owned by ECHO (not the SDK) so it survives the
// ChatAreaGate's overlay replacements and the "no conversations" state.
// Hides the SDK's own topbar via CSS (.app-topbar { display: none }) so
// we don't end up with two stacked headers.
import { useChatContext } from '@enfin/chat';
import { useEffect } from 'react';
import { toggleTheme, useTheme } from './themeStore';

interface Props {
  // Pulled from localStorage on mount so the header can render even
  // before the SDK has connected.
  initialUserName?: string;
}

function handleLogout() {
  // Mirrors @enfin/chat's handleSwitchUser so behavior is identical.
  localStorage.removeItem('userId');
  localStorage.removeItem('userName');
  window.location.reload();
}

export default function AppHeader({ initialUserName }: Props) {
  // Prefer the live context value; fall back to what App.tsx read from
  // localStorage at mount time in case the context hasn't connected yet.
  const { userName: ctxUserName } = useChatContext();
  const userName = ctxUserName || initialUserName || '';
  const initial = (userName[0] || 'U').toUpperCase();
  const theme = useTheme();

  // Mirror the active theme onto <html> so our custom UI (sidebar,
  // overlays, header gradient adjustments) reacts via CSS overrides.
  // <Chat /> already gets theme via the prop; this keeps the rest in
  // sync without forcing a re-mount.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('theme-light', 'theme-dark');
    root.classList.add(`theme-${theme}`);
  }, [theme]);

  return (
    <header style={styles.header} className="echo-app-header">
      <div style={styles.brand}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 2C6.48 2 2 6.04 2 11c0 2.5 1.13 4.74 2.94 6.36L4 22l4.84-1.27C10.06 21.21 11.02 21.4 12 21.4c5.52 0 10-4.04 10-9s-4.48-9-10-9z"
            fill="#ffffff"
            fillOpacity="0.95"
          />
          <path
            d="M16.5 13.2c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51-.17-.01-.37-.01-.57-.01-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.49 0 1.47 1.07 2.89 1.22 3.09.15.2 2.1 3.2 5.08 4.49.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35z"
            fill="#764ba2"
          />
        </svg>
        <span style={styles.brandText}>ECHO</span>
      </div>

      <div style={styles.user}>
        <span style={styles.userName}>{userName}</span>
        <div style={styles.avatar} aria-hidden="true">{initial}</div>
        <button
          type="button"
          style={styles.iconBtn}
          onClick={toggleTheme}
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="echo-theme-btn"
        >
          {theme === 'light' ? (
            // Moon icon — clicking switches TO dark.
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"
                fill="currentColor"
              />
            </svg>
          ) : (
            // Sun icon — clicking switches TO light.
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="4" fill="currentColor" />
              <path
                d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          )}
        </button>
        <button
          type="button"
          style={styles.logoutBtn}
          onClick={handleLogout}
          title="Log out"
          aria-label="Log out"
          className="echo-logout-btn"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </header>
  );
}

const styles: Record<string, React.CSSProperties> = {
  header: {
    flexShrink: 0,
    height: 60,
    padding: '0 22px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    background: 'var(--echo-bg-header)',
    color: '#ffffff',
    fontFamily: 'Outfit, sans-serif',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
    zIndex: 100,
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  brandText: {
    fontSize: 20,
    fontWeight: 700,
    letterSpacing: '0.18em',
    textShadow: '0 1px 2px rgba(0, 0, 0, 0.15)',
  },
  user: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  userName: {
    fontSize: 14,
    fontWeight: 500,
    maxWidth: 180,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: '50%',
    background: 'rgba(255, 255, 255, 0.25)',
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 600,
    fontSize: 14,
    border: '2px solid rgba(255, 255, 255, 0.4)',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: '50%',
    border: '1px solid rgba(255, 255, 255, 0.3)',
    background: 'rgba(255, 255, 255, 0.12)',
    color: '#ffffff',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background 0.15s, border-color 0.15s',
  },
  logoutBtn: {
    width: 34,
    height: 34,
    borderRadius: '50%',
    border: '1px solid rgba(255, 255, 255, 0.3)',
    background: 'rgba(255, 255, 255, 0.12)',
    color: '#ffffff',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background 0.15s, border-color 0.15s',
  },
};