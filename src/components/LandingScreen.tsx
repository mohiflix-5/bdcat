import { useEffect, useRef } from 'react';
import {
  CameraOff,
  FlipHorizontal2,
  Mic,
  MicOff,
  RotateCcw,
  Video,
  VideoOff,
} from 'lucide-react';
import type { MediaErrorState } from '../hooks/useWebRTC';
import { INTEREST_OPTIONS } from '../utils/webrtcLogic';
import { BdcatLogo } from './BdcatLogo';

interface LandingScreenProps {
  localStream: MediaStream | null;
  isMicMuted: boolean;
  isCameraOff: boolean;
  isMirrored: boolean;
  mediaError: MediaErrorState | null;
  isRequestingMedia: boolean;
  selectedInterests: string[];
  onToggleInterest: (interest: string) => void;
  onClearInterests: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleMirror: () => void;
  onRetryMedia: () => void;
  onStartCall: () => void;
  onOpenSafety: () => void;
}

export function LandingScreen({
  localStream,
  isMicMuted,
  isCameraOff,
  isMirrored,
  mediaError,
  isRequestingMedia,
  selectedInterests,
  onToggleInterest,
  onClearInterests,
  onToggleMic,
  onToggleCamera,
  onToggleMirror,
  onRetryMedia,
  onStartCall,
  onOpenSafety,
}: LandingScreenProps) {
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = previewVideoRef.current;
    if (!videoEl) return;
    if (localStream) {
      videoEl.srcObject = localStream;
    } else {
      videoEl.srcObject = null;
    }
  }, [localStream, isCameraOff]);

  return (
    <div className="min-h-[100dvh] bg-[#0B0D10] text-[#F3F4F6] flex flex-col">
      <header className="w-full border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <BdcatLogo />

          <div className="flex items-center gap-3.5 sm:gap-7 shrink-0">
            <div
              className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm text-[#8B929E] whitespace-nowrap"
              aria-label="Live now"
            >
              <span
                className="w-2 h-2 rounded-full bg-[#10B981] shrink-0"
                aria-hidden="true"
              />
              <span>Live now</span>
            </div>

            <button
              type="button"
              onClick={onOpenSafety}
              className="min-h-[44px] flex items-center text-[11px] sm:text-sm font-medium text-[#8B929E] hover:text-[#F3F4F6] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Safety &amp; Guidelines
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 sm:py-10 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Local camera preview stage */}
            <div className="lg:col-span-7">
              <div className="relative min-h-[300px] sm:min-h-0 aspect-[4/3] sm:aspect-video w-full rounded-2xl bg-[#13161B] border border-white/[0.08] overflow-hidden shadow-2xl">
                {localStream && !isCameraOff && !mediaError ? (
                  <video
                    ref={previewVideoRef}
                    autoPlay
                    playsInline
                    muted
                    aria-label="Local camera preview"
                    className={`w-full h-full object-cover transition-transform duration-200 ${
                      isMirrored ? '-scale-x-100' : ''
                    }`}
                  />
                ) : null}

                {/* Camera off state */}
                {!mediaError && isCameraOff && (
                  <div className="absolute inset-x-0 top-0 bottom-16 flex flex-col items-center justify-center gap-2.5 bg-[#13161B] text-[#8B929E] p-6">
                    <div className="w-12 h-12 rounded-full bg-white/[0.05] border border-white/[0.08] flex items-center justify-center">
                      <VideoOff className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-medium text-[#F3F4F6]">
                      Camera is off
                    </p>
                    <p className="text-xs text-[#8B929E]">
                      Turn your camera back on anytime below.
                    </p>
                  </div>
                )}

                {/* Ask for media access only after an explicit tap */}
                {!mediaError && !localStream && !isCameraOff && (
                  <div className="absolute inset-x-0 top-0 bottom-16 flex flex-col items-center justify-center gap-3 bg-[#13161B] text-[#8B929E] p-6 text-center">
                    <div className="w-12 h-12 rounded-full bg-white/[0.05] border border-white/[0.08] flex items-center justify-center">
                      <Video className="w-5 h-5 text-[#10B981]" aria-hidden="true" />
                    </div>
                    <p className="text-sm font-medium text-[#F3F4F6]">
                      {isRequestingMedia
                        ? 'Checking camera & microphone…'
                        : 'Enable camera and microphone to continue'}
                    </p>
                    {!isRequestingMedia && (
                      <button
                        type="button"
                        onClick={onRetryMedia}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#051B11] text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Enable Camera &amp; Microphone
                      </button>
                    )}
                  </div>
                )}

                {/* Permission / Hardware error UI */}
                {mediaError && (
                  <div
                    role="alert"
                    className="absolute inset-x-0 top-0 bottom-16 flex flex-col items-center justify-center gap-3 bg-[#13161B] px-5 py-4 text-center"
                  >
                    <div className="w-11 h-11 rounded-full bg-red-500/10 border border-red-500/25 flex items-center justify-center shrink-0">
                      <CameraOff className="w-5 h-5 text-[#EF4444]" aria-hidden="true" />
                    </div>
                    <div className="max-w-sm space-y-1">
                      <p className="text-sm font-semibold text-[#F3F4F6]">
                        Camera or mic unavailable
                      </p>
                      <p className="text-xs text-[#8B929E] leading-relaxed">
                        {mediaError.message}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onRetryMedia}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Retry Camera &amp; Mic
                    </button>
                  </div>
                )}

                {/* Pre-check controls bar */}
                <div className="absolute bottom-0 inset-x-0 px-4 py-3.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleMic}
                      aria-label={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                      aria-pressed={!isMicMuted}
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-medium border transition-colors cursor-pointer ${
                        isMicMuted
                          ? 'bg-[#EF4444]/20 border-[#EF4444]/40 text-red-200 hover:bg-[#EF4444]/30'
                          : 'bg-[#13161B]/85 border-white/[0.12] text-[#F3F4F6] hover:bg-[#191D24]'
                      }`}
                    >
                      {isMicMuted ? (
                        <MicOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Mic className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span className="hidden sm:inline whitespace-nowrap">
                        {isMicMuted ? 'Muted' : 'Mic on'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleCamera}
                      aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
                      aria-pressed={!isCameraOff}
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-medium border transition-colors cursor-pointer ${
                        isCameraOff
                          ? 'bg-[#EF4444]/20 border-[#EF4444]/40 text-red-200 hover:bg-[#EF4444]/30'
                          : 'bg-[#13161B]/85 border-white/[0.12] text-[#F3F4F6] hover:bg-[#191D24]'
                      }`}
                    >
                      {isCameraOff ? (
                        <VideoOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Video className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span className="hidden sm:inline whitespace-nowrap">
                        {isCameraOff ? 'Cam off' : 'Cam on'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleMirror}
                    aria-label={isMirrored ? 'Disable mirror preview' : 'Mirror preview'}
                    aria-pressed={isMirrored}
                    className={`min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      isMirrored
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#13161B]/85 border-white/[0.12] text-[#8B929E] hover:text-[#F3F4F6]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-4 h-4" aria-hidden="true" />
                    <span>Mirror</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Setup & Launch Column */}
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3">
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.15] text-[#F3F4F6] text-balance">
                  Meet someone new, face to face.
                </h1>
                <p className="text-sm sm:text-base text-[#8B929E] leading-relaxed">
                  Tap Start to meet someone new. Live 1-on-1 video with instant skip and zero sign-up.
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#8B929E]">
                  <span>Interests (optional)</span>
                  {selectedInterests.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearInterests}
                      className="text-[#8B929E] hover:text-[#F3F4F6] transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="Optional conversation interests"
                >
                  {INTEREST_OPTIONS.map((interest) => {
                    const isSelected = selectedInterests.includes(interest);
                    return (
                      <button
                        key={interest}
                        type="button"
                        onClick={() => onToggleInterest(interest)}
                        aria-pressed={isSelected}
                        className={`min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                            : 'bg-[#13161B] border-white/[0.08] text-[#8B929E] hover:text-[#F3F4F6] hover:border-white/[0.16]'
                        }`}
                      >
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={onStartCall}
                  className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.99] text-[#051B11] font-semibold text-base transition-all inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <Video className="w-4 h-4" aria-hidden="true" />
                  Start Video Chat
                </button>

                <div className="flex items-center gap-2 text-xs text-[#8B929E]">
                  <span>18+ only</span>
                  <span aria-hidden="true">·</span>
                  <span>Free &amp; anonymous</span>
                  <span aria-hidden="true">·</span>
                  <span>Skip anytime</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
