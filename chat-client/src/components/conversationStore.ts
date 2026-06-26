// Local-only state for hide/delete and clear-messages actions.
//
// The @enfin/chat SDK does not currently expose a Delete Room API or a
// client-side message-clearing setter. To support WhatsApp-style "Delete
// conversation" and "Clear chat" actions in the UI, we keep a small
// module-level store and apply it as an override layer on top of the
// data the SDK provides via useChatContext().
//
// When the SDK gains a real Delete Room API, swap the call sites in
// `hideRoom` for the SDK call and remove the override plumbing.
import { useEffect, useState } from 'react';

// ============================================
// TODO(future): wire to SDK deleteRoom API.
// The SDK does not currently expose a Delete Room method. When it
// does, the function below should call it (and probably emit a socket
// event) instead of mutating local state only. The commented shape
// mirrors what we expect:
//
//   await sdkDeleteRoom(serverUrl, apiKey, roomId);
// ============================================

const hiddenRoomIds = new Set<string>();
const clearedRoomIds = new Set<string>();
// Deleted peers — entries the user has removed from their conversation
// list entirely. The peer (and any room that connected them to us) is
// filtered out of the sidebar until the SDK supports true deletion.
const deletedPeerIds = new Set<string>();

// Subscribers — notified when the sets change so hooks re-render.
const subscribers = new Set<() => void>();

function emit() {
  for (const fn of subscribers) fn();
}

export function hideRoom(roomId: string): void {
  if (!roomId) return;
  if (hiddenRoomIds.has(roomId)) return;
  // TODO(future): replace with SDK deleteRoom call once available.
  //   try {
  //     await fetch(`${serverUrl}/api/rooms/${roomId}`, {
  //       method: 'DELETE',
  //       headers: { 'x-api-key': apiKey },
  //     });
  //   } catch (err) {
  //     console.error('Failed to delete room on server', err);
  //     return; // do not hide locally if server call failed
  //   }
  hiddenRoomIds.add(roomId);
  emit();
}

export function clearRoomMessages(roomId: string): void {
  if (!roomId) return;
  if (clearedRoomIds.has(roomId)) return;
  clearedRoomIds.add(roomId);
  emit();
}

// Remove a peer (and any room connecting them to us) from the sidebar
// entirely. The SDK does not currently expose a Delete Room API, so we
// only mutate local state for now. When the SDK supports deletion, the
// fetch call below should run before mutating local state.
export function deleteConversation(roomId: string, peerId: string): void {
  if (!peerId) return;
  // TODO(future): replace with SDK deleteRoom call once available.
  //   try {
  //     await fetch(`${serverUrl}/api/rooms/${roomId}`, {
  //       method: 'DELETE',
  //       headers: { 'x-api-key': apiKey },
  //     });
  //   } catch (err) {
  //     console.error('Failed to delete room on server', err);
  //     return; // do not delete locally if server call failed
  //   }
  if (roomId) hiddenRoomIds.add(roomId);
  deletedPeerIds.add(peerId);
  emit();
}

// Hooks — return a primitive re-render trigger so callers using
// useChatContext() can fold the override into their memoized lists.
function useStoreVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const fn = () => setVersion((v) => v + 1);
    subscribers.add(fn);
    return () => {
      subscribers.delete(fn);
    };
  }, []);
  return version;
}

export function useIsRoomHidden(roomId: string): boolean {
  useStoreVersion();
  return hiddenRoomIds.has(roomId);
}

export function useIsRoomCleared(roomId: string): boolean {
  useStoreVersion();
  return clearedRoomIds.has(roomId);
}

export function useHiddenRoomIds(): ReadonlySet<string> {
  useStoreVersion();
  return hiddenRoomIds;
}

export function useClearedRoomIds(): ReadonlySet<string> {
  useStoreVersion();
  return clearedRoomIds;
}

export function useDeletedPeerIds(): ReadonlySet<string> {
  useStoreVersion();
  return deletedPeerIds;
}

// Plain accessors for non-hook callers (filter passes inside useMemo
// bodies, etc.). These intentionally do NOT subscribe — the calling
// component should already subscribe via one of the hooks above so its
// memo recomputes when the sets change.
export function isRoomHidden(roomId: string | undefined | null): boolean {
  if (!roomId) return false;
  return hiddenRoomIds.has(roomId);
}

export function isRoomCleared(roomId: string | undefined | null): boolean {
  if (!roomId) return false;
  return clearedRoomIds.has(roomId);
}

export function isPeerDeleted(peerId: string | undefined | null): boolean {
  if (!peerId) return false;
  return deletedPeerIds.has(peerId);
}
