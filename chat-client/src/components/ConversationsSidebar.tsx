// WhatsApp-style conversations list.
// Renders one row per peer (other user), sorted by the latest message
// timestamp. Replaces the SDK's user list entirely.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useChatContext } from '@enfin/chat';
import type { Message, Room } from '@enfin/chat-shared';

interface Conversation {
  peerId: string;
  peerName: string;
  peerInitial: string;
  isOnline: boolean;
  room: Room | null;
  lastMessage: Message | null;
  lastActivity: number;
  unread: number;
}

export default function ConversationsSidebar() {
  const { userId, users, rooms, messages, currentRoom, selectRoom, createRoom } =
    useChatContext();

  // When did the user open each room? Used to compute unread counts without a
  // server round-trip. Stored in a ref so updates don't cause re-renders.
  const openedAtRef = useRef<Map<string, number>>(new Map());

  // Seed on mount: consider every existing room "opened now" so we don't
  // flash huge unread counts on cold load.
  useEffect(() => {
    const map = openedAtRef.current;
    for (const r of rooms) {
      if (!map.has(r._id)) map.set(r._id, Date.now());
    }
  }, [rooms]);

  // When the user clicks a different room, mark that room opened now.
  useEffect(() => {
    if (currentRoom?._id) {
      openedAtRef.current.set(currentRoom._id, Date.now());
    }
  }, [currentRoom?._id]);

  // Find direct room between me and a given peer.
  const findDirectRoom = useCallback(
    (peerId: string): Room | null => {
      return (
        rooms.find(
          (r) =>
            r.type === 'direct' &&
            r.members?.length === 2 &&
            r.members.includes(peerId) &&
            r.members.includes(userId),
        ) ?? null
      );
    },
    [rooms, userId],
  );

  const handleSelect = useCallback(
    async (peerId: string) => {
      if (!peerId || peerId === userId) return;
      const existing = findDirectRoom(peerId);
      if (existing) {
        selectRoom(existing._id);
        return;
      }
      const room = await createRoom('direct', 'direct', [userId, peerId]);
      if (room?._id) selectRoom(room._id);
    },
    [userId, findDirectRoom, selectRoom, createRoom],
  );

  // Build the conversation list — one per peer.
  const conversations = useMemo<Conversation[]>(() => {
    const otherUsers = users.filter((u) => u.userId !== userId);

    // Pre-compute per-room last message + activity for fast lookup.
    const lastMsgByRoom = new Map<string, Message>();
    const activityByRoom = new Map<string, number>();
    for (const m of messages) {
      const prev = lastMsgByRoom.get(m.roomId);
      if (!prev || new Date(m.createdAt).getTime() > new Date(prev.createdAt).getTime()) {
        lastMsgByRoom.set(m.roomId, m);
      }
    }
    for (const r of rooms) {
      const fromMsg = lastMsgByRoom.get(r._id);
      const ts = fromMsg
        ? new Date(fromMsg.createdAt).getTime()
        : r.lastActivity
          ? new Date(r.lastActivity).getTime()
          : 0;
      activityByRoom.set(r._id, ts);
    }

    // Compute unread per room, comparing against openedAt.
    const unreadByRoom = new Map<string, number>();
    const opened = openedAtRef.current;
    for (const m of messages) {
      if (m.senderId === userId) continue; // don't count own messages
      const openedAt = opened.get(m.roomId) ?? 0;
      const msgTs = new Date(m.createdAt).getTime();
      if (msgTs > openedAt) {
        unreadByRoom.set(m.roomId, (unreadByRoom.get(m.roomId) || 0) + 1);
      }
    }

    const list: Conversation[] = otherUsers.map((u) => {
      const room = findDirectRoom(u.userId);
      const lastMessage = room ? lastMsgByRoom.get(room._id) ?? null : null;
      const lastActivity = room ? activityByRoom.get(room._id) ?? 0 : 0;
      // Active room shows 0 unread (you're already looking at it).
      const unread = currentRoom && room && room._id === currentRoom._id
        ? 0
        : room
          ? unreadByRoom.get(room._id) ?? 0
          : 0;
      return {
        peerId: u.userId,
        peerName: u.name ?? 'Unknown',
        peerInitial: (u.name?.[0] ?? '?').toUpperCase(),
        isOnline: u.isOnline === true,
        room,
        lastMessage,
        lastActivity,
        unread,
      };
    });

    // Sort: most recent first; users with no conversation sink to the bottom
    // (timestamp 0).
    list.sort((a, b) => b.lastActivity - a.lastActivity);
    return list;
  }, [users, userId, rooms, messages, currentRoom, findDirectRoom]);

  return (
    <aside style={styles.sidebar} className="echo-sidebar">
      <div style={styles.header}>
        <div style={styles.headerTitle}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
            <path
              d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
              fill="#764ba2"
            />
          </svg>
          <span>Conversations</span>
        </div>
      </div>

      <div style={styles.list}>
        {conversations.length === 0 ? (
          <div style={styles.empty}>No other users yet</div>
        ) : (
          conversations.map((c) => {
            const isActive =
              currentRoom && c.room && currentRoom._id === c.room._id;
            return (
              <div
                key={c.peerId}
                className={`echo-conversation ${isActive ? 'active' : ''}`}
                style={{
                  ...styles.row,
                  ...(isActive ? styles.rowActive : null),
                }}
                onClick={() => handleSelect(c.peerId)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect(c.peerId);
                  }
                }}
              >
                <div style={styles.avatarWrap}>
                  <div style={styles.avatar}>{c.peerInitial}</div>
                  {c.isOnline && <span style={styles.onlineDot} title="Online" />}
                </div>
                <div style={styles.body}>
                  <div style={styles.row1}>
                    <span style={styles.name}>{c.peerName}</span>
                    {c.lastActivity > 0 && (
                      <span style={styles.time}>
                        {formatRelative(c.lastActivity)}
                      </span>
                    )}
                  </div>
                  <div style={styles.row2}>
                    <span style={styles.preview}>
                      {c.lastMessage
                        ? c.lastMessage.senderId === userId
                          ? `You: ${c.lastMessage.content || 'Sent a file'}`
                          : c.lastMessage.content || 'Sent a file'
                        : 'Tap to start chatting'}
                    </span>
                    {c.unread > 0 && (
                      <span className="echo-badge" style={styles.badge}>
                        {c.unread > 99 ? '99+' : c.unread}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

function formatRelative(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return `${hh}:${mm}`;
  const dayDiff = Math.floor((now.getTime() - ts) / (1000 * 60 * 60 * 24));
  if (dayDiff === 1) return 'Yesterday';
  if (dayDiff < 7) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}`;
}

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    width: 320,
    display: 'flex',
    flexDirection: 'column',
    background: '#ffffff',
    borderRight: '1px solid #e9edef',
    minHeight: 0,
    fontFamily: 'Outfit, sans-serif',
  },
  header: {
    padding: '18px 20px 14px 20px',
    borderBottom: '1px solid #e9edef',
  },
  headerTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    fontSize: 13,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    color: '#764ba2',
  },
  list: {
    flex: 1,
    overflowY: 'auto',
    minHeight: 0,
  },
  empty: {
    padding: '24px 20px',
    color: '#667781',
    fontSize: 13,
    textAlign: 'center',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    padding: '12px 18px',
    cursor: 'pointer',
    borderBottom: '1px solid #f0f2f5',
    gap: 14,
    transition: 'background 0.15s',
    outline: 'none',
  },
  rowActive: {
    background: 'linear-gradient(135deg, #ede9fe 0%, #ddd6fe 100%)',
  },
  avatarWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 600,
    fontSize: 16,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    background: '#25d366',
    border: '2px solid #ffffff',
    borderRadius: '50%',
  },
  body: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 3,
  },
  row1: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  row2: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontWeight: 500,
    fontSize: 15,
    color: '#111b21',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  time: {
    fontSize: 11,
    color: '#667781',
    flexShrink: 0,
  },
  preview: {
    fontSize: 13,
    color: '#667781',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    flex: 1,
  },
  badge: {
    background: '#25d366',
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 600,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    padding: '0 6px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.15)',
  },
};