// Wraps the SDK's <Chat /> and adds WhatsApp-style features:
//  - Persistent AppHeader (ECHO brand, user avatar, Logout) — always
//    visible, never unmounted by chat-area overlays or empty states.
//  - Custom ConversationsSidebar (sorted by latest activity, with unread
//    badges that clear on open).
//  - Notification sound + toast popup + document title for new messages.
//  - Clear-chat / delete-conversation placeholders absolutely-positioned
//    on top of <Chat /> (the @enfin/chat SDK does not yet expose
//    delete/clear APIs, so the store lives in conversationStore.ts
//    until the SDK supports it).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chat, useChatContext } from '@enfin/chat';
import AppHeader from './AppHeader';
import CallOverlay from './CallOverlay';
import ConversationsSidebar from './ConversationsSidebar';
import {
  isRoomCleared,
  isRoomHidden,
  useIsRoomCleared,
  useIsRoomHidden,
} from './conversationStore';
import { useTheme } from './themeStore';

const NOTIFICATION_SOUND_URL =
  'https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3';

// ============================================
// ChatAreaGate
// ------------------------------------------------------------
// Always renders <Chat /> as the base layer, then absolutely-positions
// an overlay on top of it when the current room is hidden or cleared
// locally. This way the SDK's component tree stays mounted across all
// states — including the post-delete "no conversations" state where
// the user still needs access to global UI like Logout.
//
// The @enfin/chat SDK does not currently expose setters for
// rooms/messages, so we can't actually clear the chat view from JS —
// we just cover it visually. When the SDK adds Delete/Clear APIs,
// wire them into conversationStore.ts and remove the overlays.
// ============================================
function ChatAreaGate() {
  const { currentRoom } = useChatContext();
  const currentRoomId = currentRoom?._id;
  // Subscribing to the store version inside these hooks is what makes
  // the overlay appear/disappear when state changes.
  useIsRoomHidden(currentRoomId ?? '');
  useIsRoomCleared(currentRoomId ?? '');

  // Forward our theme choice to the SDK so it switches .theme-light /
  // .theme-dark on the chat-container. The custom UI outside <Chat />
  // reads theme via the class on document.documentElement (set by
  // themeStore + index.html's pre-paint script).
  const theme = useTheme();

  const overlayHidden = currentRoomId ? isRoomHidden(currentRoomId) : false;
  const overlayCleared = currentRoomId ? isRoomCleared(currentRoomId) : false;

  return (
    <>
      <Chat theme={theme} />
      {overlayHidden && (
        <div style={gateStyles.overlay} role="status">
          <div style={gateStyles.icon}>🗑️</div>
          <div style={gateStyles.title}>Conversation deleted</div>
          <div style={gateStyles.subtitle}>
            This conversation has been removed from your list.
          </div>
        </div>
      )}
      {overlayCleared && (
        <div style={gateStyles.overlay} role="status">
          <div style={gateStyles.icon}>✨</div>
          <div style={gateStyles.title}>Chat cleared</div>
          <div style={gateStyles.subtitle}>
            No messages here yet. Start a new conversation.
          </div>
        </div>
      )}
    </>
  );
}

const gateStyles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    background: 'var(--echo-bg-message-area, #efeae2)',
    color: 'var(--echo-text-secondary, #667781)',
    fontFamily: 'Outfit, sans-serif',
    textAlign: 'center',
    padding: 24,
    zIndex: 5,
  },
  icon: {
    fontSize: 48,
    marginBottom: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: 600,
    color: 'var(--echo-text, #111b21)',
  },
  subtitle: {
    fontSize: 14,
    maxWidth: 320,
  },
};

export default function ChatShell() {
  const { userId, userName, messages, users, rooms, currentRoom } = useChatContext();
  const [toast, setToast] = useState<{ name: string; preview: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const isFirstRenderRef = useRef(true);

  // Index rooms by peer so we can map a new message to a sender name.
  const peerByRoomId = useMemo(() => {
    const map = new Map<string, string>();
    for (const room of rooms) {
      if (room.type !== 'direct') continue;
      const peer = room.members?.find((m: string) => m !== userId);
      if (peer) map.set(room._id, peer);
    }
    return map;
  }, [rooms, userId]);

  // Unread totals (used only for the document title — the sidebar
  // computes its own per-peer counts so opening a room clears its badge
  // instantly).
  const totalUnread = useMemo(() => {
    if (!currentRoom) {
      return messages.filter(
        (m) => m.senderId !== userId && peerByRoomId.has(m.roomId),
      ).length;
    }
    const activeRoomId = currentRoom._id;
    return messages.filter(
      (m) =>
        m.senderId !== userId &&
        m.roomId !== activeRoomId &&
        peerByRoomId.has(m.roomId),
    ).length;
  }, [messages, currentRoom, userId, peerByRoomId]);

  useEffect(() => {
    const base = 'ECHO Chat';
    document.title = totalUnread > 0 ? `(${totalUnread}) ${base}` : base;
  }, [totalUnread]);

  // Notification effect.
  useEffect(() => {
    if (isFirstRenderRef.current) {
      for (const msg of messages) seenIdsRef.current.add(msg._id);
      isFirstRenderRef.current = false;
      return;
    }

    const fresh = messages.filter(
      (m) => !seenIdsRef.current.has(m._id) && m.senderId !== userId,
    );
    if (fresh.length === 0) return;

    for (const msg of fresh) {
      seenIdsRef.current.add(msg._id);
      const isActiveRoom = currentRoom && msg.roomId === currentRoom._id;
      const isWindowFocused = document.visibilityState === 'visible';
      if (isActiveRoom && isWindowFocused) continue;

      const peerId = peerByRoomId.get(msg.roomId);
      const peer = users.find((u) => u.userId === peerId);
      const peerName = peer?.name ?? 'New message';
      setToast({ name: peerName, preview: msg.content?.slice(0, 60) ?? '' });

      try {
        if (!audioRef.current) {
          audioRef.current = new Audio(NOTIFICATION_SOUND_URL);
          audioRef.current.volume = 0.4;
        }
        audioRef.current.currentTime = 0;
        void audioRef.current.play().catch(() => {
          /* autoplay blocked — fine */
        });
      } catch {
        /* ignore */
      }
    }
  }, [messages, userId, currentRoom, peerByRoomId, users]);

  // Auto-dismiss toast.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div style={styles.shell}>
      <AppHeader initialUserName={userName} />
      <div style={styles.row}>
        <ConversationsSidebar />
        <div style={styles.chatWrap}>
          <ChatAreaGate />
        </div>
      </div>
      <CallOverlay />
      {toast && (
        <div style={styles.toast} role="status" aria-live="polite">
          <div style={styles.toastIcon}>💬</div>
          <div style={styles.toastBody}>
            <div style={styles.toastName}>{toast.name}</div>
            <div style={styles.toastPreview}>{toast.preview}</div>
          </div>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: {
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
    height: '100vh',
    overflow: 'hidden',
    fontFamily: 'Outfit, sans-serif',
  },
  row: {
    flex: 1,
    display: 'flex',
    minHeight: 0, // allow children to scroll
  },
  chatWrap: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
  },
  toast: {
    position: 'fixed',
    top: 80,
    right: 24,
    zIndex: 9999,
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '12px 18px',
    minWidth: 280,
    maxWidth: 360,
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: '#fff',
    borderRadius: 12,
    boxShadow: '0 12px 32px rgba(0,0,0,0.25)',
    fontFamily: 'Outfit, sans-serif',
    animation: 'echo-toast-in 0.3s ease-out',
  },
  toastIcon: {
    fontSize: 22,
    flexShrink: 0,
  },
  toastBody: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    overflow: 'hidden',
  },
  toastName: {
    fontWeight: 600,
    fontSize: 14,
    letterSpacing: '0.01em',
  },
  toastPreview: {
    fontSize: 13,
    opacity: 0.92,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
};