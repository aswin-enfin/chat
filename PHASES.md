# Chat App — Integration Phases

Built on the Enfin Realtime Chat SDK (`@enfin/chat-server` + `@enfin/chat`).

---

## Phase 1 — Project Setup & SDK Installation
- [x] Monorepo structure (`chat-server/`, `chat-client/`)
- [x] Install `@enfin/chat-server`, `@enfin/chat-shared`, `@nestjs/mongoose`, `mongoose`
- [x] Install `@enfin/chat`, `@enfin/chat-shared` on frontend
- [x] Env files (`.env.example`) for both sides
- [x] Verify NestJS boots and ChatModule logs appear

## Phase 2 — Authentication & User Registration
- [ ] `RegisterModal` component — collects display name, calls `/api/users` to register
- [ ] Persist `userId` + `userName` in `localStorage`
- [ ] Guard: redirect to `RegisterModal` when no session exists
- [ ] Basic profile page (change display name)

## Phase 3 — Core Chat (Rooms & Messaging)
- [ ] `ChatProvider` wrapping the app with `apiKey`, `userId`, `userName`, `serverUrl`
- [ ] Drop-in `<Chat />` component (provided by `@enfin/chat`)
- [ ] Room list sidebar — create / join rooms
- [ ] Real-time message send / receive over WebSocket

## Phase 4 — Typing Indicators & Presence
- [ ] Show "User is typing…" indicator in active room
- [ ] Online / offline presence badges in room member list
- [ ] Last-seen timestamps

## Phase 5 — File Uploads
- [ ] Paperclip button in message input
- [ ] Upload to `/uploads` on chat-server, served at `GET /uploads/:filename`
- [ ] Display image previews inline; other files as download links
- [ ] Enforce 50 MB limit on the frontend before upload

## Phase 6 — Audio Calls
- [ ] In-room audio call button
- [ ] WebRTC signalling via SDK's built-in call support
- [ ] Mute / end call controls
- [ ] Graceful fallback UI when mic permission denied

## Phase 7 — Notifications & UX Polish
- [ ] Browser push notifications for new messages when tab is not focused
- [ ] Unread message badge on room list items
- [ ] Message reactions (emoji picker)
- [ ] Smooth scroll-to-bottom on new messages

## Phase 8 — Production Hardening
- [ ] HTTPS / WSS reverse-proxy config (nginx example)
- [ ] CORS locked to frontend origin (`app.enableCors`)
- [ ] `UPLOAD_DIR` pointing to persistent volume
- [ ] PM2 / Docker process manager setup
- [ ] MongoDB Atlas connection (`MONGO_URI`)
- [ ] Secrets audit — `.env` in `.gitignore`, API key in vault
