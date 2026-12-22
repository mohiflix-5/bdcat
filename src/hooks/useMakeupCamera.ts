import { useEffect, useState } from 'react';
import type { CameraFilter } from '../components/CameraFilterPicker';

type MakeupLook = CameraFilter;
type Landmark = { x: number; y: number };

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm';

const LIP = [61, 146, 78, 91, 181, 84, 17, 314, 405, 321, 375, 291, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78, 191];
const LEFT_CHEEK = [50, 101, 118, 117, 123, 147, 187, 205, 36];
const RIGHT_CHEEK = [280, 330, 347, 346, 352, 376, 411, 425, 266];
const LEFT_EYE = [46, 53, 52, 65, 55, 107, 66, 105];
const RIGHT_EYE = [276, 283, 282, 295, 285, 336, 296, 334];
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

function tracePolygon(
  ctx: CanvasRenderingContext2D,
  points: Landmark[],
  ids: number[],
  width: number,
  height: number
) {
  ctx.beginPath();
  ids.forEach((id, index) => {
    const point = points[id];
    if (!point) return;
    const x = point.x * width;
    const y = point.y * height;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function fillLandmarkPolygon(
  ctx: CanvasRenderingContext2D,
  points: Landmark[],
  ids: number[],
  width: number,
  height: number,
  color: string,
  blur = 0
) {
  ctx.save();
  tracePolygon(ctx, points, ids, width, height);
  ctx.fillStyle = color;
  if (blur > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }
  ctx.fill();
  ctx.restore();
}

export function useMakeupCamera(source: MediaStream | null, look: MakeupLook) {
  const [processedStream, setProcessedStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    if (!source) {
      setProcessedStream(null);
      return;
    }

    let stopped = false;
    let animationFrame = 0;
    let output: MediaStream | null = null;
    let landmarker: {
      detectForVideo: (video: HTMLVideoElement, time: number) => { faceLandmarks?: Landmark[][] };
      close: () => void;
    } | null = null;
    let lastDetectionAt = 0;
    let cachedFace: Landmark[] | null = null;

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = source;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const hasMakeup = ['soft-glam', 'rosy-glow', 'golden-glam', 'k-beauty', 'rose-matte'].includes(look);

    const draw = (now: number) => {
      if (stopped || !output) return;

      const width = canvas.width;
      const height = canvas.height;
      const cameraTrack = source.getVideoTracks()[0];

      if (video.readyState >= 2 && cameraTrack?.enabled) {
        ctx.drawImage(video, 0, 0, width, height);

        if (landmarker && (now - lastDetectionAt >= 66 || !cachedFace)) {
          lastDetectionAt = now;
          try {
            cachedFace = landmarker.detectForVideo(video, now).faceLandmarks?.[0] ?? null;
          } catch {
            // Keep the previous frame's landmarks if detection skips a frame.
          }
        }

        if (cachedFace && hasMakeup) {
          // Subtle face-only softening. The source image and facial geometry stay unchanged.
          ctx.save();
          tracePolygon(ctx, cachedFace, FACE_OVAL, width, height);
          ctx.clip();
          ctx.globalAlpha = 0.16;
          ctx.filter = 'blur(1.35px)';
          ctx.drawImage(video, 0, 0, width, height);
          ctx.restore();
          ctx.filter = 'none';

          const lipstick = look === 'golden-glam'
            ? 'rgba(180,25,62,.56)'
            : look === 'k-beauty'
              ? 'rgba(224,72,112,.48)'
              : 'rgba(196,35,82,.52)';
          const blush = look === 'rose-matte'
            ? 'rgba(224,92,126,.19)'
            : 'rgba(245,105,137,.22)';
          const shadow = look === 'golden-glam'
            ? 'rgba(150,91,44,.25)'
            : 'rgba(145,78,130,.20)';

          fillLandmarkPolygon(ctx, cachedFace, LEFT_CHEEK, width, height, blush, 10);
          fillLandmarkPolygon(ctx, cachedFace, RIGHT_CHEEK, width, height, blush, 10);
          fillLandmarkPolygon(ctx, cachedFace, LEFT_EYE, width, height, shadow, 2);
          fillLandmarkPolygon(ctx, cachedFace, RIGHT_EYE, width, height, shadow, 2);
          fillLandmarkPolygon(ctx, cachedFace, LIP, width, height, lipstick, 1);

          if (look === 'golden-glam') {
            ctx.save();
            ctx.globalCompositeOperation = 'soft-light';
            ctx.fillStyle = 'rgba(255,205,145,.07)';
            ctx.fillRect(0, 0, width, height);
            ctx.restore();
          }
        }
      } else {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
        cachedFace = null;
      }

      animationFrame = requestAnimationFrame(draw);
    };

    const start = async () => {
      try {
        await video.play();
        if (video.readyState < 1) {
          await new Promise<void>((resolve) => {
            video.addEventListener('loadedmetadata', () => resolve(), { once: true });
          });
        }
        if (stopped) return;

        // Preserve the camera's native aspect ratio; never stretch every feed to 16:9.
        const sourceWidth = video.videoWidth || 640;
        const sourceHeight = video.videoHeight || 480;
        const scale = Math.min(1, 1280 / Math.max(sourceWidth, sourceHeight));
        canvas.width = Math.max(1, Math.round(sourceWidth * scale));
        canvas.height = Math.max(1, Math.round(sourceHeight * scale));

        output = canvas.captureStream(24);
        source.getAudioTracks().forEach((track) => output?.addTrack(track));
        setProcessedStream(output);
        animationFrame = requestAnimationFrame(draw);

        if (hasMakeup) {
          try {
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
            console.warn('Face makeup tracking is unavailable; the camera will continue without face-tracked makeup.', error);
          }
        }
      } catch (error) {
        console.warn('Could not start the processed camera stream.', error);
        if (!stopped) setProcessedStream(source);
      }
    };

    void start();

    return () => {
      stopped = true;
      cancelAnimationFrame(animationFrame);
      landmarker?.close();
      output?.getTracks().forEach((track) => {
        if (!source.getTracks().includes(track)) track.stop();
      });
      video.pause();
      video.srcObject = null;
    };
  }, [source, look]);

  return processedStream ?? source;
}
