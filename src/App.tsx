import { useCallback, useEffect, useState } from 'react';
import { CameraFilterPicker, type CameraFilter } from './components/CameraFilterPicker';
import { GuidelinesGateModal } from './components/GuidelinesGateModal';
import { LandingScreen } from './components/LandingScreen';
import { ReportModal } from './components/ReportModal';
import { SafetyModal } from './components/SafetyModal';
import { VideoStage } from './components/VideoStage';
import { useWebRTC } from './hooks/useWebRTC';
import { useMakeupCamera } from './hooks/useMakeupCamera';
import {
  GUIDELINES_STORAGE_KEY,
  INTERESTS_STORAGE_KEY,
} from './utils/webrtcLogic';

function readStoredBoolean(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function readStoredInterests(): string[] {
  try {
    const raw = window.localStorage.getItem(INTERESTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function isAutostartEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export default function App() {
  const autostart = isAutostartEnabled();
  const [guidelinesAccepted, setGuidelinesAccepted] = useState<boolean>(() =>
    autostart ? true : readStoredBoolean(GUIDELINES_STORAGE_KEY)
  );
  const [selectedInterests, setSelectedInterests] = useState<string[]>(() =>
    readStoredInterests()
  );
  const [isSafetyOpen, setIsSafetyOpen] = useState<boolean>(false);
  const [isReportOpen, setIsReportOpen] = useState<boolean>(false);
  const [cameraFilter, setCameraFilter] = useState<CameraFilter>('none');

  const {
    localStream,
    remoteStream,
    status,
    durationSeconds,
    isMicMuted,
    isCameraOff,
    isMirrored,
    mediaError,
    isRequestingMedia,
    signalingError,
    inCall,
    partnerInterests,
    initLocalMedia,
    toggleMic,
    toggleCamera,
    toggleMirror,
    flipCamera,
    startCall,
    enterCallStageDirectly,
    nextPartner,
    endCall,
    submitReport,
    setOutgoingVideoTrack,
  } = useWebRTC();

  const displayStream = useMakeupCamera(localStream, cameraFilter);

  useEffect(() => {
    const processedTrack = displayStream?.getVideoTracks()[0] ?? null;
    setOutgoingVideoTrack(processedTrack);
    return () => setOutgoingVideoTrack(null);
  }, [displayStream, setOutgoingVideoTrack]);

  useEffect(() => {\n    const processedTrack = displayStream?.getVideoTracks()[0] ?? null;\n    setOutgoingVideoTrack(processedTrack);\n    return () => setOutgoingVideoTrack(null);\n  }, [displayStream, setOutgoingVideoTrack]);

  // Support ?autostart=1 for immediate jump to active video stage
  useEffect(() => {
    if (autostart) {
      enterCallStageDirectly(selectedInterests);
    }
    // Run once on mount when ?autostart=1 is present
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAcceptGuidelines = useCallback(() => {
    try {
      window.localStorage.setItem(GUIDELINES_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage quota errors
    }
    setGuidelinesAccepted(true);
  }, []);

  const handleToggleInterest = useCallback((interest: string) => {
    setSelectedInterests((prev) => {
      const next = prev.includes(interest)
        ? prev.filter((item) => item !== interest)
        : [...prev, interest];
      try {
        window.localStorage.setItem(INTERESTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleClearInterests = useCallback(() => {
    setSelectedInterests([]);
    try {
      window.localStorage.removeItem(INTERESTS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleStartCall = useCallback(() => {
    void startCall(selectedInterests);
  }, [selectedInterests, startCall]);

  return (
    <div data-app-view={inCall ? 'call' : 'landing'} data-camera-filter={cameraFilter}>
      <style>{`
        [data-camera-filter="soft-glam"] video[aria-label="Local camera preview"],
        [data-camera-filter="soft-glam"] div[aria-label^="Your camera preview"] video {
          filter: brightness(1.08) contrast(1.04) saturate(1.16) sepia(.035);
        }
        [data-camera-filter="rosy-glow"] video[aria-label="Local camera preview"],
        [data-camera-filter="rosy-glow"] div[aria-label^="Your camera preview"] video {
          filter: brightness(1.08) sepia(.10) hue-rotate(-9deg) saturate(1.28);
        }
        [data-camera-filter="golden-glam"] video[aria-label="Local camera preview"],
        [data-camera-filter="golden-glam"] div[aria-label^="Your camera preview"] video {
          filter: brightness(1.07) sepia(.18) saturate(1.24) contrast(1.04);
        }
        [data-camera-filter="k-beauty"] video[aria-label="Local camera preview"],
        [data-camera-filter="k-beauty"] div[aria-label^="Your camera preview"] video {
          filter: brightness(1.12) saturate(1.12) contrast(.94);
        }
        [data-camera-filter="rose-matte"] video[aria-label="Local camera preview"],
        [data-camera-filter="rose-matte"] div[aria-label^="Your camera preview"] video {
          filter: brightness(1.04) sepia(.12) hue-rotate(-12deg) saturate(1.08) contrast(1.08);
        }
        [data-camera-filter="bright"] video[aria-label="Local camera preview"],
        [data-camera-filter="bright"] div[aria-label^="Your camera preview"] video {
          filter: brightness(1.14) contrast(1.06) saturate(1.18);
        }
        [data-camera-filter="warm"] video[aria-label="Local camera preview"],
        [data-camera-filter="warm"] div[aria-label^="Your camera preview"] video {
          filter: sepia(0.22) saturate(1.2) brightness(1.04);
        }
        [data-camera-filter="bw"] video[aria-label="Local camera preview"],
        [data-camera-filter="bw"] div[aria-label^="Your camera preview"] video {
          filter: grayscale(1) contrast(1.08);
        }
        [data-camera-filter="vintage"] video[aria-label="Local camera preview"],
        [data-camera-filter="vintage"] div[aria-label^="Your camera preview"] video {
          filter: sepia(0.42) contrast(1.08) saturate(0.82);
        }
        [data-camera-filter="cool"] video[aria-label="Local camera preview"],
        [data-camera-filter="cool"] div[aria-label^="Your camera preview"] video {
          filter: hue-rotate(12deg) saturate(1.08) brightness(1.03);
        }
        [data-camera-filter="dreamy"] video[aria-label="Local camera preview"],
        [data-camera-filter="dreamy"] div[aria-label^="Your camera preview"] video {
          filter: brightness(1.08) saturate(1.18) contrast(0.92);
        }
        video[aria-label="Local camera preview"],
        div[aria-label^="Your camera preview"] video {
          transition: filter 180ms ease;
        }
      `}</style>

      <CameraFilterPicker value={cameraFilter} onChange={setCameraFilter} />

      {inCall ? (
        <VideoStage
          localStream={displayStream}
          remoteStream={remoteStream}
          status={status}
          durationSeconds={durationSeconds}
          isMicMuted={isMicMuted}
          isCameraOff={isCameraOff}
          isMirrored={isMirrored}
          mediaError={mediaError}
          signalingError={signalingError}
          partnerInterests={partnerInterests}
          isReportModalOpen={isReportOpen}
          onNext={() => void nextPartner()}
          onToggleMic={toggleMic}
          onToggleCamera={toggleCamera}
          onFlipCamera={() => void flipCamera()}
          onEndCall={() => void endCall()}
          onOpenReport={() => setIsReportOpen(true)}
          onRetryMedia={() => void initLocalMedia()}
        />
      ) : (
        <LandingScreen
          localStream={displayStream}
          isMicMuted={isMicMuted}
          isCameraOff={isCameraOff}
          isMirrored={isMirrored}
          mediaError={mediaError}
          isRequestingMedia={isRequestingMedia}
          selectedInterests={selectedInterests}
          onToggleInterest={handleToggleInterest}
          onClearInterests={handleClearInterests}
          onToggleMic={toggleMic}
          onToggleCamera={toggleCamera}
          onToggleMirror={toggleMirror}
          onRetryMedia={() => void initLocalMedia()}
          onStartCall={handleStartCall}
          onOpenSafety={() => setIsSafetyOpen(true)}
        />
      )}

      <GuidelinesGateModal
        isOpen={!guidelinesAccepted && !isSafetyOpen}
        onAccept={handleAcceptGuidelines}
        onOpenFullGuidelines={() => setIsSafetyOpen(true)}
      />

      <SafetyModal
        isOpen={isSafetyOpen}
        onClose={() => setIsSafetyOpen(false)}
      />

      <ReportModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        onSubmit={submitReport}
        onSkipAfterReport={() => void nextPartner()}
      />
    </div>
  );
}
