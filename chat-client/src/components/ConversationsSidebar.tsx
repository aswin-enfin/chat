// WhatsApp-style conversations list with multi-select delete.
// Renders one row per peer (other user), sorted by the latest message
// timestamp. Replaces the SDK's user list entirely.
//
// Selection mode:
//   - "Select" button in the header toggles a local selection set.
//   - In selection mode, each row shows a checkbox indicator and
//     clicking the row toggles selection instead of opening the chat.
//   - The header shows a Delete icon only when ≥1 conversation is
//     selected; clicking Delete removes them all locally.
//
// Deleted peers:
//   - The conversationStore's `deletedPeerIds` Set is module-level so
//     it persists across re-renders and socket pushes.
//   - The filter runs on every useMemo recompute (deps include the
//     store version via the hook) so a deleted peer can never come
//     back through the SDK's users list.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChatContext } from '@enfin/chat';
import type { Message, Room } from '@enfin/chat-shared';
import {
  deleteConversation,
  isPeerDeleted,
  useClearedRoomIds,
  useDeletedPeerIds,
  useHiddenRoomIds,
} from './conversationStore';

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

  // Subscribe to the hide/clear/delete store. We use the hooks (not the
  // plain accessors) so this component re-renders when the underlying
  // Sets change — that's what keeps deleted peers from re-appearing.
  const hiddenRoomIds = useHiddenRoomIds();
  const clearedRoomIds = useClearedRoomIds();
  const deletedPeerIds = useDeletedPeerIds();

  // Selection-mode state — local React state, intentionally not in the
  // store. Selecting peers doesn't need to survive unmount.
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedPeerIds, setSelectedPeerIds] = useState<Set<string>>(new Set());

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

  // Exiting selection mode should also clear the set so a stale peer
  // from the previous selection session doesn't stay checked when the
  // user re-enters selection mode.
  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedPeerIds(new Set());
  }, []);

  // Find direct room between me and a given peer. Skips hidden rooms so
  // a deleted-and-then-recreated room doesn't get attached to a stale
  // peer id that's been filtered out.
  const findDirectRoom = useCallback(
    (peerId: string): Room | null => {
      if (deletedPeerIds.has(peerId)) return null;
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
    [rooms, userId, deletedPeerIds],
  );

  const handleSelect = useCallback(
    async (peerId: string) => {
      if (!peerId || peerId === userId) return;
      // Hard guard: never re-create a room for a deleted peer. The SDK
      // still has them in its users list, but the user removed them.
      if (isPeerDeleted(peerId)) return;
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

  const toggleSelected = useCallback((peerId: string) => {
    setSelectedPeerIds((prev) => {
      const next = new Set(prev);
      if (next.has(peerId)) next.delete(peerId);
      else next.add(peerId);
      return next;
    });
  }, []);

  // Build the conversation list — one per peer.
  const conversations = useMemo<Conversation[]>(() => {
    // Skip self, and skip any peer the user has explicitly deleted.
    // This is the critical filter — deletedPeerIds must be in the deps
    // so the memo re-runs and re-applies the filter when the set
    // changes (the Set is mutated in place; the hook bumps a version
    // counter to force this re-evaluation).
    const otherUsers = users.filter(
      (u) => u.userId !== userId && !deletedPeerIds.has(u.userId),
    );

    // Find direct room between me and a given peer (skips hidden rooms
    // so their preview/activity goes to zero and they sink in the list).
    const liveRoomFor = (peerId: string): Room | null => {
      const r = findDirectRoom(peerId);
      if (r && hiddenRoomIds.has(r._id)) return null;
      return r;
    };

    // Pre-compute per-room last message + activity for fast lookup.
    // Skip messages from cleared rooms so the cleared room's preview
    // is empty until the next message lands.
    const lastMsgByRoom = new Map<string, Message>();
    const activityByRoom = new Map<string, number>();
    for (const m of messages) {
      if (clearedRoomIds.has(m.roomId)) continue;
      const prev = lastMsgByRoom.get(m.roomId);
      if (!prev || new Date(m.createdAt).getTime() > new Date(prev.createdAt).getTime()) {
        lastMsgByRoom.set(m.roomId, m);
      }
    }
    for (const r of rooms) {
      if (hiddenRoomIds.has(r._id)) continue;
      const fromMsg = lastMsgByRoom.get(r._id);
      const ts = fromMsg
        ? new Date(fromMsg.createdAt).getTime()
        : r.lastActivity
          ? new Date(r.lastActivity).getTime()
          : 0;
      activityByRoom.set(r._id, ts);
    }

    // Compute unread per room, comparing against openedAt. Skip cleared
    // rooms so the badge disappears after Clear.
    const unreadByRoom = new Map<string, number>();
    const opened = openedAtRef.current;
    for (const m of messages) {
      if (m.senderId === userId) continue; // don't count own messages
      if (clearedRoomIds.has(m.roomId)) continue;
      const openedAt = opened.get(m.roomId) ?? 0;
      const msgTs = new Date(m.createdAt).getTime();
      if (msgTs > openedAt) {
        unreadByRoom.set(m.roomId, (unreadByRoom.get(m.roomId) || 0) + 1);
      }
    }

    const list: Conversation[] = otherUsers.map((u) => {
      const room = liveRoomFor(u.userId);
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

    // Sort: most recent first; users with no conversation sink to the
    // bottom (timestamp 0).
    list.sort((a, b) => b.lastActivity - a.lastActivity);
    return list;
  }, [users, userId, rooms, messages, currentRoom, findDirectRoom, hiddenRoomIds, clearedRoomIds, deletedPeerIds]);

  // Reconcile the selection set on each render: drop any selected peers
  // that are no longer in `conversations` (e.g., deleted via Delete icon
  // or removed from the SDK's user list). Without this, a deleted peer
  // could linger in the selection set.
  useEffect(() => {
    setSelectedPeerIds((prev) => {
      const liveIds = new Set(conversations.map((c) => c.peerId));
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (liveIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [conversations]);

  // Drop the selection set entirely if the user exits selection mode,
  // or auto-exit selection mode if the conversation list becomes empty
  // (no point staying in selection mode with no rows to select).
  useEffect(() => {
    if (selectionMode && conversations.length === 0) {
      exitSelectionMode();
    }
  }, [selectionMode, conversations.length, exitSelectionMode]);

  const handleDeleteSelected = useCallback(() => {
    // Snapshot the peers we're about to delete so we don't iterate
    // over a mutated selection set mid-loop.
    const toDelete = Array.from(selectedPeerIds);
    for (const peerId of toDelete) {
      const room = findDirectRoom(peerId);
      // TODO(future): deleteConversation() will call the SDK deleteRoom
      //   endpoint once the SDK exposes one. Until then it only mutates
      //   local state.
      deleteConversation(room?._id ?? '', peerId);
    }
    exitSelectionMode();
  }, [selectedPeerIds, findDirectRoom, exitSelectionMode]);

  return (
    <aside style={styles.sidebar} className="echo-sidebar">
      <div style={styles.header}>
        {selectionMode ? (
          <div style={styles.headerSelection}>
            <span style={styles.selectionCount}>
              {selectedPeerIds.size > 0
                ? `${selectedPeerIds.size} selected`
                : 'Select conversations'}
            </span>
            <div style={styles.headerActions}>
              <button
                type="button"
                className="echo-cancel-btn"
                style={styles.cancelBtn}
                onClick={exitSelectionMode}
              >
                Cancel
              </button>
              {selectedPeerIds.size > 0 && (
                <button
                  type="button"
                  aria-label={`Delete ${selectedPeerIds.size} conversation${selectedPeerIds.size === 1 ? '' : 's'}`}
                  onClick={handleDeleteSelected}
                  style={styles.deleteBtn}
                  className="echo-delete-btn"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14zM10 11v6M14 11v6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div style={styles.headerTitle}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
              <path
                d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
                fill="#764ba2"
              />
            </svg>
            <span>Conversations</span>
            <button
              type="button"
              className="echo-select-btn"
              style={styles.selectBtn}
              onClick={() => setSelectionMode(true)}
              disabled={conversations.length === 0}
            >
              Select
            </button>
          </div>
        )}
      </div>

      <div style={styles.list}>
        {conversations.length === 0 ? (
          <div style={styles.empty}>
            {selectionMode ? 'No conversations to select' : 'No other users yet'}
          </div>
        ) : (
          conversations.map((c) => {
            const isActive =
              currentRoom && c.room && currentRoom._id === c.room._id;
            const isSelected = selectedPeerIds.has(c.peerId);
            return (
              <div
                key={c.peerId}
                className={`echo-conversation ${isActive ? 'active' : ''} ${selectionMode ? 'selecting' : ''} ${isSelected ? 'selected' : ''}`}
                style={{
                  ...styles.row,
                  ...(isActive && !selectionMode ? styles.rowActive : null),
                  ...(selectionMode && isSelected ? styles.rowSelected : null),
                }}
                onClick={() => {
                  if (selectionMode) toggleSelected(c.peerId);
                  else handleSelect(c.peerId);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (selectionMode) toggleSelected(c.peerId);
                    else handleSelect(c.peerId);
                  }
                }}
                data-echo-peer-id={c.peerId}
                aria-selected={selectionMode ? isSelected : undefined}
              >
                {selectionMode && (
                  <span
                    style={{
                      ...styles.checkbox,
                      ...(isSelected ? styles.checkboxOn : null),
                    }}
                    aria-hidden="true"
                  >
                    {isSelected && (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M5 12l4 4 10-10"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                )}
                <div style={styles.avatarWrap}>
                  <div style={styles.avatar}>{c.peerInitial}</div>
                  {c.isOnline && <span style={styles.onlineDot} title="Online" />}
                </div>
                <div style={styles.body}>
                  <div style={styles.name}>{c.peerName}</div>
                  <div style={styles.preview}>
                    {c.lastMessage
                      ? c.lastMessage.senderId === userId
                        ? `You: ${c.lastMessage.content || 'Sent a file'}`
                        : c.lastMessage.content || 'Sent a file'
                      : 'Tap to start chatting'}
                  </div>
                </div>
                {!selectionMode && c.unread > 0 && (
                  <span className="echo-badge" style={styles.badge}>
                    {c.unread > 99 ? '99+' : c.unread}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    width: 320,
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--echo-bg-sidebar)',
    borderRight: '1px solid var(--echo-border)',
    minHeight: 0,
    fontFamily: 'Outfit, sans-serif',
  },
  header: {
    padding: '18px 20px 14px 20px',
    borderBottom: '1px solid var(--echo-border)',
  },
  headerTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    fontSize: 13,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    color: 'var(--echo-header-title-color)',
  },
  selectBtn: {
    marginLeft: 'auto',
    padding: '5px 14px',
    borderRadius: 999,
    border: '1px solid var(--echo-accent)',
    background: 'transparent',
    color: 'var(--echo-accent)',
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: '0.02em',
    textTransform: 'none',
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'background 0.15s, color 0.15s',
  },
  headerSelection: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    color: 'var(--echo-header-title-color)',
  },
  selectionCount: {
    fontSize: 13,
    fontWeight: 600,
    letterSpacing: '0.02em',
    textTransform: 'none',
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  cancelBtn: {
    padding: '5px 12px',
    borderRadius: 999,
    border: 'none',
    background: 'transparent',
    color: 'var(--echo-text-secondary)',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: '50%',
    border: 'none',
    background: 'rgba(217, 48, 37, 0.12)',
    color: '#d93025',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background 0.15s',
  },
  list: {
    flex: 1,
    overflowY: 'auto',
    minHeight: 0,
  },
  empty: {
    padding: '24px 20px',
    color: 'var(--echo-empty-text)',
    fontSize: 13,
    textAlign: 'center',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    padding: '12px 18px',
    cursor: 'pointer',
    borderBottom: '1px solid var(--echo-row-divider)',
    gap: 14,
    transition: 'background 0.15s',
    outline: 'none',
  },
  rowActive: {
    background:
      'linear-gradient(135deg, var(--echo-row-active-from) 0%, var(--echo-row-active-to) 100%)',
  },
  rowSelected: {
    background:
      'linear-gradient(135deg, var(--echo-row-active-from) 0%, var(--echo-row-active-to) 100%)',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: '50%',
    border: '2px solid var(--echo-checkbox-border)',
    background: 'var(--echo-checkbox-bg)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    color: 'var(--echo-checkbox-bg)',
    transition: 'background 0.15s, border-color 0.15s',
  },
  checkboxOn: {
    background: 'var(--echo-accent)',
    borderColor: 'var(--echo-accent)',
    color: '#ffffff',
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
    background: 'var(--echo-online)',
    border: '2px solid var(--echo-bg-sidebar)',
    borderRadius: '50%',
  },
  body: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 3,
  },
  name: {
    fontWeight: 500,
    fontSize: 15,
    color: 'var(--echo-text)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  preview: {
    fontSize: 13,
    color: 'var(--echo-text-secondary)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  badge: {
    background: 'var(--echo-online)',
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