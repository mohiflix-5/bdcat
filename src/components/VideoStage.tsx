import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Flag,
  RotateCcw,
  SkipForward,
  UserX,
  VideoOff,
} from 'lucide-react';
import type { MediaErrorState } from '../hooks/useWebRTC';
import {
  getConnectionStatusText,
  type CallStatus,
} from '../utils/webrtcLogic';
import { BdcatLogo } from './BdcatLogo';
import { ControlDock } from './ControlDock';

interface VideoStageProps {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  status: CallStatus;
  durationSeconds: number;
  isMicMuted: boolean;
  isCameraOff: boolean;
  isMirrored: boolean;
  mediaError: MediaErrorState | null;
  signalingError: string | null;
  partnerInterests: string[];
  isReportModalOpen: boolean;
  onNext: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onEndCall: () => void;
  onOpenReport: () => void;
  onRetryMedia: () => void;
}

export function VideoStage({
  localStream,
  remoteStream,
  status,
  durationSeconds,
  isMicMuted,
  isCameraOff,
  isMirrored,
  mediaError,
  signalingError,
  partnerInterests,
  isReportModalOpen,
  onNext,
  onToggleMic,
  onToggleCamera,
  onFlipCamera,
  onEndCall,
  onOpenReport,
  onRetryMedia,
}: VideoStageProps) {
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localPipVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [topBarVisible, setTopBarVisible] = useState<boolean>(true);
  const [pipOffset, setPipOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el) return;
    el.srcObject = remoteStream ?? null;
  }, [remoteStream]);

  useEffect(() => {
    const el = localPipVideoRef.current;
    if (!el) return;
    el.srcObject = localStream ?? null;
  }, [localStream, isCameraOff]);

  // Auto-fade top overlay bar when connected & idle
  useEffect(() => {
    if (status !== 'connected' || isReportModalOpen) {
      setTopBarVisible(true);
      return;
    }

    let timeoutId = window.setTimeout(() => {
      setTopBarVisible(false);
    }, 3500);

    const reveal = () => {
      setTopBarVisible(true);
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        setTopBarVisible(false);
      }, 3500);
    };

    window.addEventListener('pointermove', reveal, { passive: true });
    window.addEventListener('touchstart', reveal, { passive: true });

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('pointermove', reveal);
      window.removeEventListener('touchstart', reveal);
    };
  }, [status, isReportModalOpen]);

  // Keyboard shortcuts: Esc / ArrowRight / Space (when not focused on a control)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isReportModalOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isInteractiveElement =
        tag === 'button' ||
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        tag === 'a';

      if (e.key === 'Escape' || e.key === 'ArrowRight') {
        e.preventDefault();
        onNext();
      } else if (e.code === 'Space' && !isInteractiveElement) {
        e.preventDefault();
        onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isReportModalOpen, onNext]);

  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pipOffset.x,
      originY: pipOffset.y,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    const stageBounds = stageRef.current?.getBoundingClientRect();
    const maxOffsetX = stageBounds ? Math.max(80, stageBounds.width - 220) : 400;
    const maxOffsetY = stageBounds ? Math.max(80, stageBounds.height - 260) : 400;

    setPipOffset({
      x: Math.min(40, Math.max(-maxOffsetX, dragStateRef.current.originX + dx)),
      y: Math.min(40, Math.max(-maxOffsetY, dragStateRef.current.originY + dy)),
    });
  };

  const handlePipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    dragStateRef.current.dragging = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const statusText = getConnectionStatusText(status, durationSeconds);
  const statusDotClass =
    status === 'connected'
      ? 'bg-[#10B981]'
      : status === 'error'
      ? 'bg-[#EF4444]'
      : 'bg-[#8B929E]';

  const hasRemoteVideo =
    status === 'connected' && Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);

  return (
    <div
      ref={stageRef}
      data-testid="video-stage"
      data-call-status={status}
      className="h-[100dvh] w-full overflow-hidden bg-[#0B0D10] relative select-none"
    >
      {/* Main Remote Stage */}
      <div className="absolute inset-2 sm:inset-4 rounded-2xl overflow-hidden bg-[#13161B] border border-white/[0.08]">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          aria-label="Remote participant video"
          className={`w-full h-full object-cover transition-opacity duration-300 ${
            hasRemoteVideo ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Searching / Connecting state */}
        {(status === 'searching' || status === 'connecting') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center transition-opacity duration-300">
            <div className="relative flex items-center justify-center w-24 h-24 mb-6">
              <span
                className="absolute inset-0 rounded-full border border-emerald-500/30 animate-subtle-ping"
                aria-hidden="true"
              />
              <div className="w-16 h-16 rounded-full bg-[#0B0D10] border border-white/[0.08] flex items-center justify-center">
                <BdcatLogo compact />
              </div>
            </div>

            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[#F3F4F6] mb-1.5">
              {status === 'connecting' ? 'Connecting…' : 'Finding a match…'}
            </h2>
            <p className="text-sm text-[#8B929E] max-w-xs">
              {status === 'connecting'
                ? 'Setting up your video call.'
                : 'Matching you with someone ready to talk.'}
            </p>
          </div>
        )}

        {/* Stranger left state */}
        {status === 'partner_left' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#13161B]/95">
            <div className="w-14 h-14 rounded-full bg-white/[0.05] border border-white/[0.08] flex items-center justify-center mb-4">
              <UserX className="w-6 h-6 text-[#8B929E]" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-[#F3F4F6] mb-1.5">
              Stranger left
            </h2>
            <p className="text-sm text-[#8B929E] mb-6">
              Tap Next to meet someone else.
            </p>
            <button
              type="button"
              onClick={onNext}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#051B11] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
              Find Next Match
            </button>
          </div>
        )}

        {/* Signaling error state */}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#13161B]/95">
            <div className="w-14 h-14 rounded-full bg-red-500/10 border border-red-500/25 flex items-center justify-center mb-4">
              <AlertCircle className="w-6 h-6 text-[#EF4444]" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-[#F3F4F6] mb-1.5">
              Connection issue
            </h2>
            <p className="text-sm text-[#8B929E] max-w-sm mb-6">
              {signalingError ?? 'Could not connect right now. Please try again.'}
            </p>
            <button
              type="button"
              onClick={onNext}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Try Again
            </button>
          </div>
        )}

        {/* Top Overlay Bar */}
        <header
          className={`absolute top-0 inset-x-0 z-20 px-4 sm:px-6 py-3.5 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex items-center justify-between gap-4 transition-opacity duration-300 ${
            topBarVisible ? 'opacity-100' : 'opacity-0 pointer-events-none focus-within:opacity-100 focus-within:pointer-events-auto'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <BdcatLogo compact />
            <span className="h-4 w-px bg-white/15 shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`}
                aria-hidden="true"
              />
              <span
                className="text-xs sm:text-sm font-medium text-[#F3F4F6] tabular-nums truncate"
                aria-live="polite"
              >
                {statusText}
              </span>
              {status === 'connected' && partnerInterests.length > 0 && (
                <span className="hidden sm:inline text-xs text-[#8B929E] truncate">
                  · {partnerInterests.slice(0, 2).join(', ')}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenReport}
            aria-label="Report user"
            title="Report user"
            className="min-h-[44px] min-w-[44px] rounded-xl text-[#F3F4F6]/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Flag className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Local Picture-in-Picture (PiP) Thumbnail */}
        <div
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerUp}
          onPointerCancel={handlePipPointerUp}
          style={{
            transform: `translate3d(${pipOffset.x}px, ${pipOffset.y}px, 0)`,
          }}
          aria-label="Your camera preview (drag to reposition)"
          className="absolute bottom-20 right-3 sm:bottom-24 sm:right-5 z-20 w-28 h-36 sm:w-44 sm:h-28 md:w-52 md:h-32 rounded-xl overflow-hidden bg-[#0B0D10] border border-white/[0.14] shadow-2xl touch-none cursor-grab active:cursor-grabbing"
        >
          {localStream && !isCameraOff && !mediaError ? (
            <video
              ref={localPipVideoRef}
              autoPlay
              playsInline
              muted
              aria-label="Your local video"
              className={`w-full h-full object-cover ${
                isMirrored ? '-scale-x-100' : ''
              }`}
            />
          ) : mediaError ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-2 text-center bg-[#0B0D10]">
              <VideoOff className="w-4 h-4 text-[#EF4444]" aria-hidden="true" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetryMedia();
                }}
                className="text-[11px] font-medium text-[#10B981] hover:underline cursor-pointer"
              >
                Retry cam
              </button>
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#8B929E] bg-[#0B0D10]">
              <VideoOff className="w-4 h-4" aria-hidden="true" />
              <span className="text-[11px]">Cam off</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating Control Dock */}
      <ControlDock
        isMicMuted={isMicMuted}
        isCameraOff={isCameraOff}
        onNext={onNext}
        onToggleMic={onToggleMic}
        onToggleCamera={onToggleCamera}
        onFlipCamera={onFlipCamera}
        onEndCall={onEndCall}
      />
    </div>
  );
}
