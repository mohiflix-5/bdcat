import { useEffect } from 'react';
import { X, Shield, EyeOff, Flag } from 'lucide-react';

interface SafetyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SafetyModal({ isOpen, onClose }: SafetyModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#13161B] border border-white/[0.08] p-6 sm:p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <h2
            id="safety-modal-title"
            className="text-lg font-semibold tracking-tight text-[#F3F4F6]"
          >
            Safety &amp; Guidelines
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close safety guidelines"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#8B929E] hover:text-[#F3F4F6] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-5 space-y-5 text-sm text-[#8B929E] leading-relaxed">
          <div className="flex items-start gap-3.5">
            <Shield className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="font-medium text-[#F3F4F6] mb-1">Respectful conduct</h3>
              <p>
                Bdcat is strictly for adults (18+). Nudity, harassment, threats, hate speech, and spam are not allowed.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <EyeOff className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="font-medium text-[#F3F4F6] mb-1">Your privacy</h3>
              <p>
                Conversations happen live without accounts or saved call recordings. Avoid sharing personal details like your address or phone number.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <Flag className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="font-medium text-[#F3F4F6] mb-1">Instant skip &amp; reporting</h3>
              <p>
                If a conversation feels uncomfortable, tap Next (or press Esc) to leave immediately, or use the Report button in the top bar to flag the session.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.08] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.12] text-[#F3F4F6] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
