import { useEffect, useRef, useState } from 'react';
import type { CameraFilter } from '../components/CameraFilterPicker';

type MakeupLook = CameraFilter;

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm';

const LIP = [61, 146, 78, 91, 181, 84, 17, 314, 405, 321, 375, 291, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78, 191];
const LEFT_CHEEK = [50, 101, 118, 117, 123, 147, 187, 205, 36];
const RIGHT_CHEEK = [280, 330, 347, 346, 352, 376, 411, 425, 266];
const LEFT_EYE = [46, 53, 52, 65, 55, 107, 66, 105];
const RIGHT_EYE = [276, 283, 282, 295, 285, 336, 296, 334];

function polygon(ctx: CanvasRenderingContext2D, points: Array<{x:number;y:number}>, ids: number[], w: number, h: number, color: string, blur = 0) {
  ctx.beginPath();
  ids.forEach((id, i) => {
    const p = points[id];
    if (!p) return;
    const x = p.x * w, y = p.y * h;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.save();
  ctx.fillStyle = color;
  if (blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
  ctx.fill();
  ctx.restore();
}

export function useMakeupCamera(source: MediaStream | null, look: MakeupLook) {
  const [processedStream, setProcessedStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!source) {
      setProcessedStream(null);
      return;
    }
    let stopped = false;
    let raf = 0;
    let landmarker: { detectForVideo: (video: HTMLVideoElement, time: number) => { faceLandmarks?: Array<Array<{x:number;y:number}>> }; close: () => void } | null = null;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = source;
    videoRef.current = video;
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    canvasRef.current = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    const isMakeup = ['soft-glam', 'rosy-glow', 'golden-glam', 'k-beauty', 'rose-matte'].includes(look);
    if (!ctx) return;

    const output = canvas.captureStream(24);
    source.getAudioTracks().forEach(track => output.addTrack(track));
    setProcessedStream(output);

    const draw = () => {
      if (stopped) return;
      if (video.readyState >= 2) {
        const w = canvas.width, h = canvas.height;
        const sourceVideoTrack = source.getVideoTracks()[0];
        if (!sourceVideoTrack?.enabled) {
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.drawImage(video, 0, 0, w, h);
        }
        if (sourceVideoTrack?.enabled && isMakeup && landmarker) {
          try {
            const result = landmarker.detectForVideo(video, performance.now());
            const face = result.faceLandmarks?.[0];
            if (face) {
              const lipstick = look === 'golden-glam' ? 'rgba(180,25,62,.78)' : look === 'k-beauty' ? 'rgba(224,72,112,.68)' : 'rgba(196,35,82,.76)';
              const blush = look === 'rose-matte' ? 'rgba(224,92,126,.25)' : 'rgba(245,105,137,.30)';
              const shadow = look === 'golden-glam' ? 'rgba(150,91,44,.38)' : 'rgba(145,78,130,.30)';
              polygon(ctx, face, LEFT_CHEEK, w, h, blush, 14);
              polygon(ctx, face, RIGHT_CHEEK, w, h, blush, 14);
              polygon(ctx, face, LEFT_EYE, w, h, shadow, 5);
              polygon(ctx, face, RIGHT_EYE, w, h, shadow, 5);
              polygon(ctx, face, LIP, w, h, lipstick, 3);
              if (look === 'soft-glam' || look === 'rosy-glow' || look === 'k-beauty' || look === 'golden-glam' || look === 'rose-matte') {
                ctx.save();
                ctx.globalCompositeOperation = 'soft-light';
                ctx.fillStyle = look === 'golden-glam' ? 'rgba(255,205,145,.10)' : 'rgba(255,190,205,.10)';
                ctx.fillRect(0, 0, w, h);
                ctx.restore();
              }
            }
          } catch { /* Keep the camera flowing if face detection drops a frame. */ }
        }
        if (sourceVideoTrack?.enabled && (look === 'bright' || look === 'soft-glam' || look === 'k-beauty')) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = 'rgba(255,220,220,.055)';
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(draw);
    };

    const start = async () => {
      try {
        await video.play();
        const vision = await import('@mediapipe/tasks-vision');
        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        const options = {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' as const },
          runningMode: 'VIDEO' as const,
          numFaces: 1,
          outputFaceBlendshapes: false,
        };
        try {
          landmarker = await vision.FaceLandmarker.createFromOptions(fileset, options);
        } catch {
          landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
            ...options,
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          });
        }
      } catch (error) {
        console.warn('Makeup face tracking unavailable; camera video will continue without tracked makeup.', error);
      }
      if (!stopped) draw();
    };
    void start();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      landmarker?.close();
      output.getTracks().forEach(track => { if (!source.getTracks().includes(track)) track.stop(); });
      video.pause();
      video.srcObject = null;
      videoRef.current = null;
      canvasRef.current = null;
    };
  }, [source, look]);

  return processedStream ?? source;
}
