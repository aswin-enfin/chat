import { useEffect, useMemo, useRef, useState } from 'react';
import { useCall, useChatContext } from '@enfin/chat';
import './call-overlay.css';

export default function CallOverlay() {
  const {
    activeCall,
    callState,
    callError,
    remoteStream,
    isMuted,
    acceptCall,
    rejectCall,
    endCall,
    mute,
    unmute,
  } = useCall();
  const { userId, users } = useChatContext();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playAttemptsRef = useRef(0);

  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [duration, setDuration] = useState('00:00');
  const [speakerOn, setSpeakerOn] = useState(false);

  const peer = useMemo(() => {
    if (!activeCall) return null;
    const peerId =
      activeCall.initiatorId === userId
        ? activeCall.participantId
        : activeCall.initiatorId;
    return users.find((u) => u.userId === peerId) ?? null;
  }, [activeCall, userId, users]);

  const isInitiator = activeCall?.initiatorId === userId;
  const peerName = peer?.name ?? 'Unknown';
  const peerInitial = (peer?.name?.[0] ?? '?').toUpperCase();
  const isPeerOnline = peer?.isOnline === true;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (remoteStream && el.srcObject !== remoteStream) {
      el.srcObject = remoteStream;
      el.muted = false;
      el.volume = 1.0;
      const tryPlay = () => {
        el.play().catch((err) => {
          console.warn(
            '[CallOverlay] Audio autoplay blocked, will retry on user gesture:',
            err?.message,
          );
          playAttemptsRef.current += 1;
          if (playAttemptsRef.current < 10) {
            const retry = () => {
              el.play()
                .then(() => {
                  document.removeEventListener('click', retry);
                  document.removeEventListener('keydown', retry);
                  document.removeEventListener('touchstart', retry);
                })
                .catch(() => {});
            };
            document.addEventListener('click', retry, { once: true });
            document.addEventListener('keydown', retry, { once: true });
            document.addEventListener('touchstart', retry, { once: true });
          }
        });
      };
      tryPlay();
    } else if (!remoteStream) {
      el.srcObject = null;
    }
  }, [remoteStream]);

  useEffect(() => {
    if (callState === 'connected' && connectedAt === null) {
      setConnectedAt(Date.now());
    } else if (callState !== 'connected' && connectedAt !== null) {
      setConnectedAt(null);
      setDuration('00:00');
    }
  }, [callState, connectedAt]);

  useEffect(() => {
    if (connectedAt === null) return;
    const tick = () => {
      const secs = Math.floor((Date.now() - connectedAt) / 1000);
      const m = String(Math.floor(secs / 60)).padStart(2, '0');
      const s = String(secs % 60).padStart(2, '0');
      setDuration(`${m}:${s}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [connectedAt]);

  const toggleSpeaker = async () => {
    const el = audioRef.current;
    if (!el) return;
    const next = !speakerOn;
    setSpeakerOn(next);
    try {
      const audioEl = el as HTMLAudioElement & {
        setSinkId?: (deviceId: string) => Promise<void>;
      };
      if (typeof audioEl.setSinkId === 'function') {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const speakers = devices.filter((d) => d.kind === 'audiooutput');
        const target = next ? speakers[1] ?? speakers[0] : speakers[0];
        if (target?.deviceId) {
          await audioEl.setSinkId(target.deviceId);
        }
      } else {
        el.volume = next ? 1.0 : 0.6;
      }
    } catch {
      // best-effort
    }
  };

  if (!activeCall) return null;

  const status = activeCall.status;
  const isRinging = status === 'ringing';
  const isActive = status === 'active';
  const isFailed = callState === 'failed';
  const isConnected = callState === 'connected';

  let subtitle: string;
  if (callError && (isActive || isRinging)) {
    subtitle = callError;
  } else if (isRinging && isInitiator) {
    subtitle = 'Calling…';
  } else if (isRinging && !isInitiator) {
    subtitle = 'Incoming voice call';
  } else if (isActive && isFailed) {
    subtitle = 'Call failed';
  } else if (isActive && isConnected) {
    subtitle = duration;
  } else if (isActive) {
    subtitle = 'Connecting…';
  } else {
    subtitle = '';
  }

  const showRingingActions = isRinging && !isInitiator;
  const showCallingActions = isRinging && isInitiator;
  const showConnectedControls = isActive && (isConnected || (!isFailed && callState !== 'idle'));

  return (
    <>
      <div className="echo-call-overlay" role="status" aria-label="In call">
        <div className="echo-call-stage">
          <div className="echo-call-avatar">
            <span>{peerInitial}</span>
            {isPeerOnline && <span className="echo-call-online-dot" title="Online" />}
          </div>
          <h2 className="echo-call-name">{peerName}</h2>
          <p className="echo-call-subtitle">{subtitle}</p>
          {callError && isActive && !showRingingActions && (
            <p className="echo-call-error">⚠️ {callError}</p>
          )}
        </div>

        <div className="echo-call-controls">
          {showRingingActions && (
            <>
              <button
                type="button"
                className="echo-call-btn echo-call-btn-reject"
                onClick={rejectCall}
                aria-label="Reject call"
                title="Reject"
              >
                <span className="echo-call-btn-icon">✕</span>
              </button>
              <button
                type="button"
                className="echo-call-btn echo-call-btn-accept"
                onClick={acceptCall}
                aria-label="Accept call"
                title="Accept"
              >
                <span className="echo-call-btn-icon">📞</span>
              </button>
            </>
          )}

          {showCallingActions && (
            <button
              type="button"
              className="echo-call-btn echo-call-btn-end"
              onClick={endCall}
              aria-label="Cancel call"
              title="Cancel"
            >
              <span className="echo-call-btn-icon">✕</span>
            </button>
          )}

          {showConnectedControls && (
            <>
              <button
                type="button"
                className={`echo-call-btn ${isMuted ? 'echo-call-btn-active' : ''}`}
                onClick={isMuted ? unmute : mute}
                disabled={!isConnected}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                <span className="echo-call-btn-icon">{isMuted ? '🔇' : '🔊'}</span>
              </button>
              <button
                type="button"
                className={`echo-call-btn ${speakerOn ? 'echo-call-btn-active' : ''}`}
                onClick={toggleSpeaker}
                disabled={!isConnected}
                aria-label="Toggle speaker"
                title="Speaker"
              >
                <span className="echo-call-btn-icon">📢</span>
              </button>
              <button
                type="button"
                className="echo-call-btn echo-call-btn-end"
                onClick={endCall}
                aria-label="End call"
                title="End"
              >
                <span className="echo-call-btn-icon">✕</span>
              </button>
            </>
          )}

          {isActive && isFailed && (
            <button
              type="button"
              className="echo-call-btn echo-call-btn-end"
              onClick={endCall}
              aria-label="End call"
              title="End"
            >
              <span className="echo-call-btn-icon">✕</span>
            </button>
          )}
        </div>
      </div>
      <audio
        ref={audioRef}
        autoPlay
        playsInline
        style={{ display: 'none' }}
      />
    </>
  );
}