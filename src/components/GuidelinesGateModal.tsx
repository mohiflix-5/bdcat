import { ShieldCheck } from 'lucide-react';
import { BdcatLogo } from './BdcatLogo';

interface GuidelinesGateModalProps {
  isOpen: boolean;
  onAccept: () => void;
  onOpenFullGuidelines: () => void;
}

export function GuidelinesGateModal({
  isOpen,
  onAccept,
  onOpenFullGuidelines,
}: GuidelinesGateModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gate-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#13161B] border border-white/[0.08] p-6 sm:p-7 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <BdcatLogo />
          <span className="text-xs font-medium text-[#8B929E] tabular-nums">
            18+ Community
          </span>
        </div>

        <h2
          id="gate-modal-title"
          className="text-xl font-semibold tracking-tight text-[#F3F4F6] mb-2"
        >
          Before you join a video chat
        </h2>
        <p className="text-sm text-[#8B929E] leading-relaxed mb-5">
          Bdcat connects adults for live 1-on-1 video conversations. To keep the space welcoming for everyone:
        </p>

        <ul className="space-y-3 text-sm text-[#F3F4F6]/90 mb-6">
          <li className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
            <span>You must be 18 years or older to start a session.</span>
          </li>
          <li className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
            <span>Treat people with respect. Harassment, hate speech, and explicit behavior are strictly prohibited.</span>
          </li>
          <li className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
            <span>Use Next to skip anytime, or Report to flag anyone breaking the rules.</span>
          </li>
        </ul>

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={onAccept}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.99] text-[#051B11] font-semibold text-sm transition-all cursor-pointer whitespace-nowrap"
          >
            I am 18+ and agree
          </button>
          <button
            type="button"
            onClick={onOpenFullGuidelines}
            className="w-full min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium text-[#8B929E] hover:text-[#F3F4F6] transition-colors cursor-pointer whitespace-nowrap"
          >
            Read full Safety &amp; Guidelines
          </button>
        </div>
      </div>
    </div>
  );
}
