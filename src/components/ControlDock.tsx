import {
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  SkipForward,
  Video,
  VideoOff,
} from 'lucide-react';

interface ControlDockProps {
  isMicMuted: boolean;
  isCameraOff: boolean;
  onNext: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onEndCall: () => void;
}

export function ControlDock({
  isMicMuted,
  isCameraOff,
  onNext,
  onToggleMic,
  onToggleCamera,
  onFlipCamera,
  onEndCall,
}: ControlDockProps) {
  return (
    <div className="fixed bottom-4 sm:bottom-6 inset-x-0 z-30 flex justify-center px-4 pointer-events-none">
      <nav
        aria-label="Call controls"
        className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 p-1.5 rounded-full bg-[#17131F]/95 backdrop-blur-md border border-white/[0.08] shadow-2xl"
      >
        <button
          type="button"
          onClick={onNext}
          aria-label="Next person"
          className="min-h-[44px] px-4 sm:px-5 rounded-full bg-[#E3C48D] hover:bg-[#D2AD6E] active:scale-[0.97] text-[#1E1508] font-semibold text-sm inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <SkipForward className="w-4 h-4" aria-hidden="true" />
          <span>Next</span>
          <kbd className="hidden md:inline-block text-[11px] font-medium px-1.5 py-0.5 rounded bg-black/15 text-[#1E1508]/80">
            Esc
          </kbd>
        </button>

        <button
          type="button"
          onClick={onToggleMic}
          aria-label={isMicMuted ? 'Unmute microphone' : 'Mute microphone'}
          aria-pressed={!isMicMuted}
          className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            isMicMuted
              ? 'bg-[#EF4444]/20 text-red-200 hover:bg-[#EF4444]/30'
              : 'bg-white/[0.06] text-[#F7F2EA] hover:bg-white/[0.12]'
          }`}
        >
          {isMicMuted ? (
            <MicOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleCamera}
          aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
          aria-pressed={!isCameraOff}
          className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            isCameraOff
              ? 'bg-[#EF4444]/20 text-red-200 hover:bg-[#EF4444]/30'
              : 'bg-white/[0.06] text-[#F7F2EA] hover:bg-white/[0.12]'
          }`}
        >
          {isCameraOff ? (
            <VideoOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Video className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onFlipCamera}
          aria-label="Flip camera"
          className="min-h-[44px] min-w-[44px] rounded-full bg-white/[0.06] text-[#F7F2EA] hover:bg-white/[0.12] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onEndCall}
          aria-label="End call"
          className="min-h-[44px] min-w-[44px] rounded-full bg-[#EF4444] hover:bg-red-600 active:scale-[0.97] text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
        >
          <PhoneOff className="w-4 h-4" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
