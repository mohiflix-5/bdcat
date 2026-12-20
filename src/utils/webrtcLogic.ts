export const INTEREST_OPTIONS = [
  'Chill',
  'Music',
  'Gaming',
  'Late Night',
] as const;

export type InterestTag = (typeof INTEREST_OPTIONS)[number];

export type CallStatus =
  | 'idle'
  | 'searching'
  | 'connecting'
  | 'connected'
  | 'partner_left'
  | 'error';

export interface WaitingUserEntry {
  uid: string;
  interests: string[];
  status: 'waiting' | 'matched';
  roomId?: string | null;
  createdAtMs: number;
}

/**
 * WebRTC ICE server configuration.
 * Uses Google's public STUN servers by default.
 * Add your TURN server entry below for symmetric NAT / restrictive mobile networks.
 */
export const ICE_SERVERS_CONFIG: RTCConfiguration = {
  iceServers: [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
      ],
    },
    // Drop-in TURN server configuration:
    // {
    //   urls: ['turn:your-turn-server.example.com:3478'],
    //   username: 'TURN_USERNAME',
    //   credential: 'TURN_PASSWORD',
    // },
  ],
  iceCandidatePoolSize: 10,
};

export const GUIDELINES_STORAGE_KEY = 'bdcat_guidelines_accepted_v1';
export const INTERESTS_STORAGE_KEY = 'bdcat_selected_interests_v1';
export const STALE_QUEUE_THRESHOLD_MS = 120_000;

export function formatCallDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function getConnectionStatusText(
  status: CallStatus,
  durationSeconds: number
): string {
  switch (status) {
    case 'searching':
      return 'Looking for someone…';
    case 'connecting':
      return 'Connecting…';
    case 'connected':
      return `Connected • ${formatCallDuration(durationSeconds)}`;
    case 'partner_left':
      return 'Stranger left';
    case 'error':
      return 'Connection issue';
    case 'idle':
    default:
      return 'Ready';
  }
}

export function countSharedInterests(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a.map((item) => item.toLowerCase()));
  let count = 0;
  for (const item of b) {
    if (setA.has(item.toLowerCase())) {
      count += 1;
    }
  }
  return count;
}

export function pickBestMatch(
  selfUid: string,
  selfInterests: string[],
  candidates: WaitingUserEntry[],
  nowMs: number = Date.now()
): WaitingUserEntry | null {
  const eligible = candidates.filter((entry) => {
    if (!entry.uid || entry.uid === selfUid) return false;
    if (entry.status !== 'waiting') return false;
    if (nowMs - entry.createdAtMs > STALE_QUEUE_THRESHOLD_MS) return false;
    return true;
  });

  if (eligible.length === 0) {
    return null;
  }

  // Prefer candidates with overlapping interests, breaking ties by oldest queue entry.
  const sorted = [...eligible].sort((a, b) => {
    const overlapDiff =
      countSharedInterests(selfInterests, b.interests) -
      countSharedInterests(selfInterests, a.interests);
    if (overlapDiff !== 0) return overlapDiff;
    return a.createdAtMs - b.createdAtMs;
  });

  return sorted[0];
}

export const REPORT_REASONS = [
  'Inappropriate behavior or nudity',
  'Harassment or hate speech',
  'Spam or automated bot',
  'Underage user',
  'Other',
] as const;

export function validateReportSubmission(
  reason: string,
  details: string
): { valid: boolean; error?: string } {
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    return { valid: false, error: 'Please select a reason for this report.' };
  }
  if (trimmedReason === 'Other' && details.trim().length < 6) {
    return {
      valid: false,
      error: 'Please add a short note describing the issue.',
    };
  }
  return { valid: true };
}
