import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  ICE_SERVERS_CONFIG,
  pickBestMatch,
  validateReportSubmission,
  type CallStatus,
  type WaitingUserEntry,
} from '../utils/webrtcLogic';

export interface MediaErrorState {
  type: 'permission' | 'device' | 'unknown';
  message: string;
}

export interface UseWebRTCReturn {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  status: CallStatus;
  durationSeconds: number;
  isMicMuted: boolean;
  isCameraOff: boolean;
  isMirrored: boolean;
  facingMode: 'user' | 'environment';
  mediaError: MediaErrorState | null;
  isRequestingMedia: boolean;
  signalingError: string | null;
  inCall: boolean;
  activeRoomId: string | null;
  partnerInterests: string[];
  initLocalMedia: (mode?: 'user' | 'environment') => Promise<MediaStream | null>;
  toggleMic: () => void;
  toggleCamera: () => void;
  toggleMirror: () => void;
  flipCamera: () => Promise<void>;
  startCall: (interests: string[]) => Promise<void>;
  enterCallStageDirectly: (interests: string[]) => void;
  nextPartner: () => Promise<void>;
  endCall: () => Promise<void>;
  setOutgoingVideoTrack: (track: MediaStreamTrack | null) => void;
  submitReport: (
    reason: string,
    details: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bdcat_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function classifyMediaError(err: unknown): MediaErrorState {
  const errorName = err instanceof Error ? err.name : '';
  if (
    errorName === 'NotAllowedError' ||
    errorName === 'PermissionDeniedError' ||
    errorName === 'SecurityError'
  ) {
    return {
      type: 'permission',
      message:
        'Camera and microphone access was blocked. Enable permissions in your browser bar and retry.',
    };
  }
  if (
    errorName === 'NotFoundError' ||
    errorName === 'DevicesNotFoundError' ||
    errorName === 'OverconstrainedError'
  ) {
    return {
      type: 'device',
      message:
        'No camera or microphone was found on this device. Connect a device and retry.',
    };
  }
  return {
    type: 'unknown',
    message:
      'Unable to access camera or microphone. Close any other app using your camera and retry.',
  };
}

export function useWebRTC(): UseWebRTCReturn {
  const selfUidRef = useRef<string>(createClientId());
  const localStreamRef = useRef<MediaStream | null>(null);
  const outgoingVideoTrackRef = useRef<MediaStreamTrack | null>(null);\n  const outgoingVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  // Share one in-flight media request across effects, retries and the Start button.
  const mediaRequestRef = useRef<Promise<MediaStream | null> | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const unsubsRef = useRef<Unsubscribe[]>([]);
  const activeRoomIdRef = useRef<string | null>(null);
  const activeInterestsRef = useRef<string[]>([]);
  const isLeavingRoomRef = useRef<boolean>(false);
  const remoteDescSetRef = useRef<boolean>(false);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const searchSessionRef = useRef<number>(0);
  const hasJoinedQueueRef = useRef<boolean>(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<CallStatus>('idle');
  const [inCall, setInCall] = useState<boolean>(false);
  const [durationSeconds, setDurationSeconds] = useState<number>(0);
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isCameraOff, setIsCameraOff] = useState<boolean>(false);
  const [isMirrored, setIsMirrored] = useState<boolean>(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mediaError, setMediaError] = useState<MediaErrorState | null>(null);
  const [isRequestingMedia, setIsRequestingMedia] = useState<boolean>(false);
  const [signalingError, setSignalingError] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [partnerInterests, setPartnerInterests] = useState<string[]>([]);

  const clearSubscriptions = useCallback(() => {
    unsubsRef.current.forEach((unsub) => {
      try {
        unsub();
      } catch {
        // Ignore cleanup listener errors
      }
    });
    unsubsRef.current = [];
  }, []);

  const closePeerConnection = useCallback(() => {
    const pc = peerConnectionRef.current;
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.oniceconnectionstatechange = null;
      pc.close();
      peerConnectionRef.current = null;
    }
    remoteDescSetRef.current = false;
    pendingIceCandidatesRef.current = [];
    setRemoteStream(null);
  }, []);

  const deleteRoomCompletely = useCallback(async (roomId: string) => {
    if (!db) return;
    try {
      const callerSnap = await getDocs(
        collection(db, 'rooms', roomId, 'callerCandidates')
      );
      const calleeSnap = await getDocs(
        collection(db, 'rooms', roomId, 'calleeCandidates')
      );
      await Promise.all([
        ...callerSnap.docs.map((d) => deleteDoc(d.ref)),
        ...calleeSnap.docs.map((d) => deleteDoc(d.ref)),
      ]);
      await deleteDoc(doc(db, 'rooms', roomId));
    } catch {
      // Best-effort cleanup
    }
  }, []);

  const cleanupSignaling = useCallback(
    async (options?: { roomAlreadyEnded?: boolean }) => {
      clearSubscriptions();
      closePeerConnection();

      const roomId = activeRoomIdRef.current;
      activeRoomIdRef.current = null;
      setActiveRoomId(null);
      setPartnerInterests([]);

      if (!db) return;

      if (hasJoinedQueueRef.current) {
        hasJoinedQueueRef.current = false;
        try {
          await deleteDoc(doc(db, 'waiting_users', selfUidRef.current));
        } catch {
          // Ignore if doc never existed
        }
      }

      if (roomId) {
        if (options?.roomAlreadyEnded) {
          await deleteRoomCompletely(roomId);
        } else {
          isLeavingRoomRef.current = true;
          try {
            await updateDoc(doc(db, 'rooms', roomId), {
              status: 'ended',
              endedBy: selfUidRef.current,
              endedAt: serverTimestamp(),
            });
          } catch {
            // Room may already be deleted
          }
        }
      }
    },
    [clearSubscriptions, closePeerConnection, deleteRoomCompletely]
  );

  // Live duration timer while connected
  useEffect(() => {
    if (status !== 'connected') {
      setDurationSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setDurationSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  // Cleanup Firestore queue/room on tab close or unmount
  useEffect(() => {
    const handleUnload = () => {
      clearSubscriptions();
      if (!db) return;
      const roomId = activeRoomIdRef.current;
      void deleteDoc(doc(db, 'waiting_users', selfUidRef.current)).catch(() => {});
      if (roomId) {
        void updateDoc(doc(db, 'rooms', roomId), {
          status: 'ended',
          endedBy: selfUidRef.current,
          endedAt: serverTimestamp(),
        }).catch(() => {});
      }
    };

    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      handleUnload();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }
      closePeerConnection();
    };
  }, [clearSubscriptions, closePeerConnection]);

  const initLocalMedia = useCallback(
    async (mode: 'user' | 'environment' = facingMode): Promise<MediaStream | null> => {
      // Reuse a healthy stream instead of reopening the device on every call.
      const existingStream = localStreamRef.current;
      if (
        existingStream &&
        existingStream.getVideoTracks().some((track) => track.readyState === 'live') &&
        existingStream.getAudioTracks().some((track) => track.readyState === 'live')
      ) {
        return existingStream;
      }

      // App startup, Start Call and Retry can happen close together. All callers
      // must await the same getUserMedia request rather than opening parallel prompts.
      if (mediaRequestRef.current) {
        return mediaRequestRef.current;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        const error = {
          type: 'device' as const,
          message:
            'Camera and microphone access requires HTTPS (or localhost) and a supported browser.',
        };
        setMediaError(error);
        return null;
      }

      setIsRequestingMedia(true);
      setMediaError(null);

      const request = (async (): Promise<MediaStream | null> => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: mode,
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });

          if (!stream.getVideoTracks().length || !stream.getAudioTracks().length) {
            stream.getTracks().forEach((track) => track.stop());
            throw new Error('Required camera or microphone track was not provided.');
          }

          // Preserve the user's current mute/camera preferences on the new stream.
          stream.getAudioTracks().forEach((track) => {
            track.enabled = !isMicMuted;
          });
          stream.getVideoTracks().forEach((track) => {
            track.enabled = !isCameraOff;
          });

          const previousStream = localStreamRef.current;
          if (previousStream && previousStream !== stream) {
            previousStream.getTracks().forEach((track) => track.stop());
          }

          localStreamRef.current = stream;
          setLocalStream(stream);
          return stream;
        } catch (err) {
          setMediaError(classifyMediaError(err));
          return null;
        } finally {
          setIsRequestingMedia(false);
        }
      })();

      mediaRequestRef.current = request;
      try {
        return await request;
      } finally {
        if (mediaRequestRef.current === request) {
          mediaRequestRef.current = null;
        }
      }
    },
    [facingMode, isCameraOff, isMicMuted]
  );

  const setOutgoingVideoTrack = useCallback((track: MediaStreamTrack | null) => {\n    outgoingVideoTrackRef.current = track;\n    const pc = peerConnectionRef.current;\n    if (!pc || !track) return;\n    const sender = pc.getSenders().find((item) => item.track?.kind === 'video');\n    if (sender) void sender.replaceTrack(track).catch((error) => console.warn('Could not replace outgoing video track:', error));\n  }, []);\n\n  const setOutgoingVideoTrack = useCallback((track: MediaStreamTrack | null) => {
    outgoingVideoTrackRef.current = track;
    const pc = peerConnectionRef.current;
    if (!pc || !track) return;
    const sender = pc.getSenders().find((item) => item.track?.kind === 'video');
    if (sender) {
      void sender.replaceTrack(track).catch((error) =>
        console.warn('Could not replace outgoing video track:', error)
      );
    }
  }, []);

  const toggleMic = useCallback(() => {
    setIsMicMuted((prev) => {
      const nextMuted = !prev;
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = !nextMuted;
        });
      }
      return nextMuted;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setIsCameraOff((prev) => {
      const nextOff = !prev;
      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((track) => {
          track.enabled = !nextOff;
        });
      }
      return nextOff;
    });
  }, []);

  const toggleMirror = useCallback(() => {
    setIsMirrored((prev) => !prev);
  }, []);

  const flipCamera = useCallback(async () => {
    const nextMode: 'user' | 'environment' =
      facingMode === 'user' ? 'environment' : 'user';

    // Wait for initial preview/startup access to finish before switching cameras.
    if (mediaRequestRef.current) {
      await mediaRequestRef.current;
    }

    const currentStream = localStreamRef.current;
    if (!currentStream) {
      // A video-only stream here would make Start Call think the microphone
      // already exists. Initialize both tracks when no complete stream is active.
      const stream = await initLocalMedia(nextMode);
      if (stream) {
        setFacingMode(nextMode);
        setIsMirrored(nextMode === 'user');
      }
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setMediaError({
        type: 'device',
        message: 'Camera switching is unavailable in this browser context. Use HTTPS or localhost.',
      });
      return;
    }

    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { exact: nextMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      const newVideoTrack = videoStream.getVideoTracks()[0];
      if (!newVideoTrack) {
        videoStream.getTracks().forEach((track) => track.stop());
        throw new Error('The selected camera did not provide a video track.');
      }

      newVideoTrack.enabled = !isCameraOff;
      const oldVideoTracks = currentStream.getVideoTracks();
      oldVideoTracks.forEach((oldTrack) => {
        currentStream.removeTrack(oldTrack);
        oldTrack.stop();
      });
      currentStream.addTrack(newVideoTrack);

      // Keep React state and the stream used by WebRTC in sync.
      localStreamRef.current = currentStream;
      setLocalStream(new MediaStream(currentStream.getTracks()));

      const pc = peerConnectionRef.current;
      if (pc) {
        const videoSender = pc
          .getSenders()
          .find((sender) => sender.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newVideoTrack);
        }
      }

      setFacingMode(nextMode);
      setIsMirrored(nextMode === 'user');
      setMediaError(null);
    } catch (err) {
      // Keep the current working camera stream if the requested camera is unavailable.
      console.warn('Could not switch camera:', err);
    }
  }, [facingMode, initLocalMedia, isCameraOff]);

  const flushPendingIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (!remoteDescSetRef.current) return;
    const queued = [...pendingIceCandidatesRef.current];
    pendingIceCandidatesRef.current = [];
    for (const candidateInit of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
      } catch {
        // Ignore stale candidate errors
      }
    }
  }, []);

  const createPeerConnectionForRoom = useCallback(
    (roomId: string, role: 'caller' | 'callee', sessionId: number) => {
      const pc = new RTCPeerConnection(ICE_SERVERS_CONFIG);
      peerConnectionRef.current = pc;
      remoteDescSetRef.current = false;
      pendingIceCandidatesRef.current = [];

      const incomingStream = new MediaStream();

      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((track) =>
          pc.addTrack(track, localStreamRef.current!)
        );
        const videoTrack =
          outgoingVideoTrackRef.current ?? localStreamRef.current.getVideoTracks()[0];
        if (videoTrack) pc.addTrack(videoTrack, new MediaStream([videoTrack]));
      }

      pc.ontrack = (event) => {
        if (searchSessionRef.current !== sessionId) return;
        event.streams[0]?.getTracks().forEach((track) => {
          if (!incomingStream.getTracks().some((t) => t.id === track.id)) {
            incomingStream.addTrack(track);
          }
        });
        if (event.track && !incomingStream.getTracks().some((t) => t.id === event.track.id)) {
          incomingStream.addTrack(event.track);
        }
        setRemoteStream(new MediaStream(incomingStream.getTracks()));
      };

      const candidateSubcollection =
        role === 'caller' ? 'callerCandidates' : 'calleeCandidates';

      pc.onicecandidate = (event) => {
        if (!event.candidate || !db) return;
        void addDoc(
          collection(db, 'rooms', roomId, candidateSubcollection),
          event.candidate.toJSON()
        ).catch(() => {});
      };

      const handleStateUpdate = () => {
        if (searchSessionRef.current !== sessionId) return;
        const connState: string = pc.connectionState || pc.iceConnectionState;
        if (connState === 'connected' || connState === 'completed') {
          setStatus('connected');
        } else if (connState === 'connecting' || connState === 'checking') {
          setStatus((prev) => (prev === 'connected' ? prev : 'connecting'));
        } else if (
          (connState === 'disconnected' ||
            connState === 'failed' ||
            connState === 'closed') &&
          !isLeavingRoomRef.current
        ) {
          setStatus((prev) => (prev === 'connected' ? 'partner_left' : prev));
        }
      };

      pc.onconnectionstatechange = handleStateUpdate;
      pc.oniceconnectionstatechange = handleStateUpdate;

      return pc;
    },
    []
  );

  const joinRoomAsCaller = useCallback(
    async (roomId: string, sessionId: number) => {
      if (!db || searchSessionRef.current !== sessionId) return;

      isLeavingRoomRef.current = false;
      activeRoomIdRef.current = roomId;
      setActiveRoomId(roomId);
      setStatus('connecting');

      const pc = createPeerConnectionForRoom(roomId, 'caller', sessionId);
      const roomRef = doc(db, 'rooms', roomId);

      // Listen for remote answer and room status
      const unsubRoom = onSnapshot(roomRef, async (snapshot) => {
        if (searchSessionRef.current !== sessionId) return;
        if (!snapshot.exists()) {
          if (!isLeavingRoomRef.current) {
            setStatus('partner_left');
          }
          return;
        }
        const data = snapshot.data();
        if (data.status === 'ended' && !isLeavingRoomRef.current) {
          closePeerConnection();
          setStatus('partner_left');
          return;
        }

        if (data.answer && !pc.currentRemoteDescription) {
          try {
            const answerDesc = new RTCSessionDescription(data.answer);
            await pc.setRemoteDescription(answerDesc);
            remoteDescSetRef.current = true;
            await flushPendingIceCandidates(pc);
          } catch {
            // Ignore race on close
          }
        }
      });
      unsubsRef.current.push(unsubRoom);

      // Listen for callee ICE candidates
      const unsubCalleeCandidates = onSnapshot(
        collection(db, 'rooms', roomId, 'calleeCandidates'),
        (snapshot) => {
          if (searchSessionRef.current !== sessionId) return;
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const candidateData = change.doc.data() as RTCIceCandidateInit;
              if (remoteDescSetRef.current) {
                void pc.addIceCandidate(new RTCIceCandidate(candidateData)).catch(() => {});
              } else {
                pendingIceCandidatesRef.current.push(candidateData);
              }
            }
          });
        }
      );
      unsubsRef.current.push(unsubCalleeCandidates);

      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        if (searchSessionRef.current !== sessionId) return;
        await pc.setLocalDescription(offer);
        await updateDoc(roomRef, {
          offer: {
            type: offer.type,
            sdp: offer.sdp,
          },
          status: 'active',
        });
      } catch {
        if (searchSessionRef.current === sessionId) {
          setSignalingError('Could not start the video call. Please try again.');
          setStatus('error');
        }
      }
    },
    [closePeerConnection, createPeerConnectionForRoom, flushPendingIceCandidates]
  );

  const joinRoomAsCallee = useCallback(
    async (roomId: string, sessionId: number) => {
      if (!db || searchSessionRef.current !== sessionId) return;

      isLeavingRoomRef.current = false;
      activeRoomIdRef.current = roomId;
      setActiveRoomId(roomId);
      setStatus('connecting');

      const pc = createPeerConnectionForRoom(roomId, 'callee', sessionId);
      const roomRef = doc(db, 'rooms', roomId);

      // Listen for caller offer and room status
      const unsubRoom = onSnapshot(roomRef, async (snapshot) => {
        if (searchSessionRef.current !== sessionId) return;
        if (!snapshot.exists()) {
          if (!isLeavingRoomRef.current) {
            setStatus('partner_left');
          }
          return;
        }
        const data = snapshot.data();
        if (Array.isArray(data.interests)) {
          setPartnerInterests(data.interests);
        }
        if (data.status === 'ended' && !isLeavingRoomRef.current) {
          closePeerConnection();
          setStatus('partner_left');
          return;
        }

        if (data.offer && !pc.currentRemoteDescription) {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
            remoteDescSetRef.current = true;
            await flushPendingIceCandidates(pc);

            const answer = await pc.createAnswer();
            if (searchSessionRef.current !== sessionId) return;
            await pc.setLocalDescription(answer);
            await updateDoc(roomRef, {
              answer: {
                type: answer.type,
                sdp: answer.sdp,
              },
            });
          } catch {
            if (searchSessionRef.current === sessionId) {
              setSignalingError('Could not connect to your match. Please try again.');
              setStatus('error');
            }
          }
        }
      });
      unsubsRef.current.push(unsubRoom);

      // Listen for caller ICE candidates
      const unsubCallerCandidates = onSnapshot(
        collection(db, 'rooms', roomId, 'callerCandidates'),
        (snapshot) => {
          if (searchSessionRef.current !== sessionId) return;
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const candidateData = change.doc.data() as RTCIceCandidateInit;
              if (remoteDescSetRef.current) {
                void pc.addIceCandidate(new RTCIceCandidate(candidateData)).catch(() => {});
              } else {
                pendingIceCandidatesRef.current.push(candidateData);
              }
            }
          });
        }
      );
      unsubsRef.current.push(unsubCallerCandidates);
    },
    [closePeerConnection, createPeerConnectionForRoom, flushPendingIceCandidates]
  );

  const runMatchmaking = useCallback(
    async (interests: string[]) => {
      const sessionId = ++searchSessionRef.current;
      activeInterestsRef.current = interests;
      setSignalingError(null);
      setStatus('searching');
      setInCall(true);

      try {
        const waitingRef = collection(db, 'waiting_users');
        const q = query(
          waitingRef,
          where('status', '==', 'waiting'),
          limit(20)
        );
        const snapshot = await getDocs(q);

        if (searchSessionRef.current !== sessionId) return;

        const candidates: WaitingUserEntry[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const createdTs =
            data.createdAt instanceof Timestamp
              ? data.createdAt.toMillis()
              : Date.now();
          return {
            uid: docSnap.id,
            interests: Array.isArray(data.interests) ? data.interests : [],
            status: data.status === 'matched' ? 'matched' : 'waiting',
            roomId: typeof data.roomId === 'string' ? data.roomId : null,
            createdAtMs: createdTs,
          };
        });

        const bestMatch = pickBestMatch(
          selfUidRef.current,
          interests,
          candidates,
          Date.now()
        );

        if (bestMatch) {
          const newRoomRef = doc(collection(db, 'rooms'));
          const claimed = await runTransaction(db, async (tx) => {
            const candidateDocRef = doc(db!, 'waiting_users', bestMatch.uid);
            const candidateDoc = await tx.get(candidateDocRef);
            if (!candidateDoc.exists()) return false;
            const candidateData = candidateDoc.data();
            if (candidateData.status !== 'waiting') return false;

            tx.update(candidateDocRef, {
              status: 'matched',
              roomId: newRoomRef.id,
              matchedWith: selfUidRef.current,
            });
            tx.set(newRoomRef, {
              callerUid: selfUidRef.current,
              calleeUid: bestMatch.uid,
              interests: bestMatch.interests,
              status: 'waiting_offer',
              createdAt: serverTimestamp(),
            });
            return true;
          });

          if (claimed && searchSessionRef.current === sessionId) {
            setPartnerInterests(bestMatch.interests);
            await joinRoomAsCaller(newRoomRef.id, sessionId);
            return;
          }
        }

        // No available match claimed: enqueue self and wait for a caller
        const selfQueueRef = doc(db, 'waiting_users', selfUidRef.current);
        hasJoinedQueueRef.current = true;
        await setDoc(selfQueueRef, {
          uid: selfUidRef.current,
          interests,
          status: 'waiting',
          roomId: null,
          createdAt: serverTimestamp(),
        });

        const unsubWait = onSnapshot(selfQueueRef, async (docSnap) => {
          if (searchSessionRef.current !== sessionId) return;
          if (!docSnap.exists()) return;
          const data = docSnap.data();
          if (data.status === 'matched' && typeof data.roomId === 'string') {
            unsubWait();
            hasJoinedQueueRef.current = false;
            try {
              await deleteDoc(selfQueueRef);
            } catch {
              // Ignore
            }
            if (searchSessionRef.current === sessionId) {
              await joinRoomAsCallee(data.roomId, sessionId);
            }
          }
        });
        unsubsRef.current.push(unsubWait);
      } catch (err) {
        console.error('Matchmaking error:', err);
        if (searchSessionRef.current === sessionId) {
          setSignalingError('Could not connect right now. Please try again in a moment.');
          setStatus('error');
        }
      }
    },
    [joinRoomAsCallee, joinRoomAsCaller]
  );

  const startCall = useCallback(
    async (interests: string[]) => {
      // initLocalMedia reuses a healthy stream and repairs a missing/ended one.
      const stream = await initLocalMedia();
      if (!stream) {
        return;
      }
      setSignalingError(null);
      setStatus('searching');
      setInCall(true);
      await cleanupSignaling();
      await runMatchmaking(interests);
    },
    [cleanupSignaling, initLocalMedia, runMatchmaking]
  );

  const enterCallStageDirectly = useCallback(
    (interests: string[]) => {
      setSignalingError(null);
      setStatus('searching');
      setInCall(true);
      void cleanupSignaling().then(() => runMatchmaking(interests));
    },
    [cleanupSignaling, runMatchmaking]
  );

  const nextPartner = useCallback(async () => {
    const roomEnded = status === 'partner_left';
    setSignalingError(null);
    setStatus('searching');
    await cleanupSignaling({ roomAlreadyEnded: roomEnded });
    await runMatchmaking(activeInterestsRef.current);
  }, [cleanupSignaling, runMatchmaking, status]);

  const endCall = useCallback(async () => {
    searchSessionRef.current += 1;
    const roomEnded = status === 'partner_left';
    await cleanupSignaling({ roomAlreadyEnded: roomEnded });
    setStatus('idle');
    setInCall(false);
    setSignalingError(null);
  }, [cleanupSignaling, status]);

  const submitReport = useCallback(
    async (
      reason: string,
      details: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const check = validateReportSubmission(reason, details);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      try {
        await addDoc(collection(db, 'reports'), {
          roomId: activeRoomIdRef.current ?? 'none',
          reporterUid: selfUidRef.current,
          reason: reason.trim(),
          details: details.trim(),
          createdAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (err) {
        console.error('Report submission error:', err);
        return {
          ok: false,
          error: 'Could not send your report right now. Please try again.',
        };
      }
    },
    []
  );

  return {
    localStream,
    remoteStream,
    status,
    durationSeconds,
    isMicMuted,
    isCameraOff,
    isMirrored,
    facingMode,
    mediaError,
    isRequestingMedia,
    signalingError,
    inCall,
    activeRoomId,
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
  };
}
