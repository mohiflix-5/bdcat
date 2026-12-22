import { useState } from 'react';
import { X } from 'lucide-react';

export type CameraFilter =
  | 'none'
  | 'bright'
  | 'warm'
  | 'bw'
  | 'vintage'
  | 'cool'
  | 'dreamy'
  | 'soft-glam'
  | 'rosy-glow'
  | 'golden-glam'
  | 'k-beauty'
  | 'rose-matte';

interface CameraFilterPickerProps {
  value: CameraFilter;
  onChange: (filter: CameraFilter) => void;
}

const FILTERS: { id: CameraFilter; label: string; preview: string }[] = [
  { id: 'none', label: 'Original', preview: 'none' },
  { id: 'soft-glam', label: 'Soft Glam', preview: 'brightness(1.08) contrast(1.04) saturate(1.16)' },
  { id: 'rosy-glow', label: 'Rosy Glow', preview: 'brightness(1.08) sepia(.10) hue-rotate(-9deg) saturate(1.28)' },
  { id: 'golden-glam', label: 'Golden Glam', preview: 'brightness(1.07) sepia(.18) saturate(1.24) contrast(1.04)' },
  { id: 'k-beauty', label: 'K-Beauty', preview: 'brightness(1.12) saturate(1.12) contrast(.94)' },
  { id: 'rose-matte', label: 'Rose Matte', preview: 'brightness(1.04) sepia(.12) hue-rotate(-12deg) saturate(1.08) contrast(1.08)' },
  { id: 'bright', label: 'Bright', preview: 'brightness(1.14) contrast(1.06) saturate(1.18)' },
  { id: 'warm', label: 'Warm', preview: 'sepia(0.22) saturate(1.2) brightness(1.04)' },
  { id: 'dreamy', label: 'Dreamy', preview: 'brightness(1.08) saturate(1.18) contrast(0.92)' },
  { id: 'vintage', label: 'Vintage', preview: 'sepia(0.42) contrast(1.08) saturate(0.82)' },
  { id: 'cool', label: 'Cool', preview: 'hue-rotate(12deg) saturate(1.08) brightness(1.03)' },
  { id: 'bw', label: 'B&W', preview: 'grayscale(1) contrast(1.08)' },
];

export function CameraFilterPicker({ value, onChange }: CameraFilterPickerProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="fixed top-[76px] right-3 sm:right-5 z-[60]">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close camera filters' : 'Open camera filters'}
        className="min-h-10 px-3.5 rounded-xl border border-white/15 bg-[#11151B]/95 text-white shadow-lg backdrop-blur-md inline-flex items-center gap-2 text-xs sm:text-sm font-semibold hover:bg-[#202630] transition-colors"
      >
        {isOpen ? <X className="w-4 h-4" /> : <span aria-hidden="true" className="text-base leading-none">✨</span>}
        {isOpen ? 'Close' : 'Filters'}
      </button>

      {isOpen && (
        <div className="mt-2 w-[270px] max-w-[calc(100vw-24px)] rounded-2xl border border-white/10 bg-[#11151B]/[.97] p-3 shadow-2xl backdrop-blur-xl">
          <div className="mb-2">
            <p className="text-sm font-semibold text-white">Makeup-inspired looks</p>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Face-tracked makeup appears in your preview and is sent to the person on the call.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 max-h-[min(58vh,390px)] overflow-y-auto pr-0.5">
            {FILTERS.map((filter) => {
              const selected = value === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => onChange(filter.id)}
                  aria-pressed={selected}
                  className={`min-h-10 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    selected
                      ? 'border-emerald-400/70 bg-emerald-400/15 text-emerald-200'
                      : 'border-white/10 bg-white/[.04] text-slate-200 hover:bg-white/[.09]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20 bg-gradient-to-br from-amber-200 via-rose-300 to-sky-300"
                      style={{ filter: filter.preview }}
                    />
                    {filter.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
