// Wraps the SDK's <Chat /> and adds WhatsApp-style features:
//  - Custom ConversationsSidebar (sorted by latest activity, with unread
//    badges that clear on open)
//  - Brand-text injection ("ECHO") over the SDK's hardcoded "Chat App"
//  - Notification sound + toast popup + document title for new messages
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chat, useChatContext } from '@enfin/chat';
import ConversationsSidebar from './ConversationsSidebar';

const NOTIFICATION_SOUND_URL =
  'https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3';

export default function ChatShell() {
  const { userId, messages, users, rooms, currentRoom } = useChatContext();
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

  // Unread totals (used only for the document title — the sidebar computes its
  // own per-peer counts so opening a room clears its badge instantly).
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

  // Inject "ECHO" brand into the SDK's top bar (it hardcodes "Chat App").
  // We observe the top bar and rewrite the brand text as soon as React mounts
  // it, then leave it alone.
  useEffect(() => {
    const inject = () => {
      const brand = document.querySelector<HTMLElement>('.app-topbar .app-brand');
      if (brand && brand.textContent !== 'ECHO') {
        brand.textContent = 'ECHO';
      }
    };
    inject();
    const topbar = document.querySelector('.app-topbar');
    if (!topbar) return;
    const observer = new MutationObserver(inject);
    observer.observe(topbar, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return (
    <div style={styles.shell}>
      <ConversationsSidebar />
      <div style={styles.chatWrap}>
        <Chat />
      </div>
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
    width: '100%',
    height: '100vh',
    overflow: 'hidden',
    fontFamily: 'Outfit, sans-serif',
  },
  chatWrap: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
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