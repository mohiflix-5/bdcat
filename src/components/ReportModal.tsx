import { useEffect, useState } from 'react';
import { X, Flag, CheckCircle2 } from 'lucide-react';
import { REPORT_REASONS } from '../utils/webrtcLogic';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (
    reason: string,
    details: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSkipAfterReport: () => void;
}

export function ReportModal({
  isOpen,
  onClose,
  onSubmit,
  onSkipAfterReport,
}: ReportModalProps) {
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [details, setDetails] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      setSelectedReason('');
      setDetails('');
      setError(null);
      setIsSubmitting(false);
      setSubmitted(false);
      return;
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    const result = await onSubmit(selectedReason, details);
    setIsSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? 'Please select a reason.');
      return;
    }

    setSubmitted(true);
    window.setTimeout(() => {
      onClose();
      onSkipAfterReport();
    }, 900);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#17131F] border border-white/[0.08] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {submitted ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-[#E3C48D] mx-auto" aria-hidden="true" />
            <h2
              id="report-modal-title"
              className="text-lg font-semibold text-[#F7F2EA]"
            >
              Report submitted
            </h2>
            <p className="text-sm text-[#A49DB0]">
              Moving you to a new match now.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <Flag className="w-4 h-4 text-[#EF4444]" aria-hidden="true" />
                <h2
                  id="report-modal-title"
                  className="text-base font-semibold text-[#F7F2EA]"
                >
                  Report session
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close report dialog"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#A49DB0] hover:text-[#F7F2EA] hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-2">
              <p className="text-xs text-[#A49DB0] mb-3">
                Select what happened. Submitting ends this call immediately.
              </p>

              <fieldset className="space-y-2">
                <legend className="sr-only">Report reason</legend>
                {REPORT_REASONS.map((reason) => {
                  const active = selectedReason === reason;
                  return (
                    <label
                      key={reason}
                      className={`flex items-center gap-3 min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                        active
                          ? 'bg-red-500/10 border-red-500/50 text-[#F7F2EA]'
                          : 'bg-[#0D0A12]/60 border-white/[0.08] text-[#F7F2EA]/85 hover:border-white/[0.16]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="report-reason"
                        value={reason}
                        checked={active}
                        onChange={() => {
                          setSelectedReason(reason);
                          setError(null);
                        }}
                        className="accent-[#EF4444] w-4 h-4 shrink-0"
                      />
                      <span>{reason}</span>
                    </label>
                  );
                })}
              </fieldset>

              <div className="pt-2">
                <label
                  htmlFor="report-details"
                  className="block text-xs font-medium text-[#A49DB0] mb-1.5"
                >
                  Additional context {selectedReason === 'Other' ? '(required)' : '(optional)'}
                </label>
                <textarea
                  id="report-details"
                  rows={2}
                  value={details}
                  onChange={(e) => {
                    setDetails(e.target.value);
                    setError(null);
                  }}
                  placeholder="Briefly describe the issue…"
                  className="w-full rounded-xl bg-[#0D0A12] border border-white/[0.08] px-3.5 py-2.5 text-sm text-[#F7F2EA] placeholder:text-[#A49DB0]/60 focus:border-white/25 focus:outline-none resize-none"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-[#EF4444] pt-1">
                  {error}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-white/[0.08] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#A49DB0] hover:text-[#F7F2EA] hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#EF4444] hover:bg-red-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {isSubmitting ? 'Submitting…' : 'Report & Skip'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
