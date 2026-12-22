import { useEffect, useRef, useState } from 'react';
import type { CameraFilter } from '../components/CameraFilterPicker';
import { createColorGrader, GRADES } from '../utils/colorGrade';

type Landmark = { x: number; y: number };

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';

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
  if (blur > 0) {
    // Draw the shape off-canvas and keep only its soft shadow.
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = width * 2;
    ctx.translate(-width * 2, 0);
    color = '#000';
  }
  ctx.fillStyle = color;
  // Path must be traced after the translate to land off-canvas.
  tracePolygon(ctx, points, ids, width, height);
  ctx.fill();
  ctx.restore();
}

const MAKEUP_LOOKS: CameraFilter[] = ['soft-glam', 'rosy-glow', 'golden-glam', 'k-beauty', 'rose-matte'];
const FRAME_MS = 1000 / 24;

type Landmarker = {
  detectForVideo: (video: HTMLVideoElement, time: number) => { faceLandmarks?: Landmark[][] };
};

// Loaded once and reused, so switching looks never downloads the model again.
let landmarkerPromise: Promise<Landmarker> | null = null;

function loadLandmarker(): Promise<Landmarker> {
  landmarkerPromise ??= (async () => {
    const vision = await import('@mediapipe/tasks-vision');
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
    const create = (delegate: 'GPU' | 'CPU') =>
      vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
      });
    return create('GPU').catch(() => create('CPU'));
  })().catch((error) => {
    landmarkerPromise = null; // allow a retry on the next selection
    throw error;
  });
  return landmarkerPromise;
}

// requestAnimationFrame stops in a background tab, which would freeze the video
// the partner sees. A worker timer keeps ticking.
function startTicker(tick: () => void): () => void {
  try {
    const url = URL.createObjectURL(
      new Blob([`setInterval(() => postMessage(0), ${FRAME_MS})`], { type: 'text/javascript' })
    );
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = tick;
    return () => worker.terminate();
  } catch {
    const timer = window.setInterval(tick, FRAME_MS);
    return () => window.clearInterval(timer);
  }
}

export function useMakeupCamera(source: MediaStream | null, look: CameraFilter) {
  const [processed, setProcessed] = useState<{ source: MediaStream; stream: MediaStream } | null>(null);
  // The draw loop reads the ref, so changing filters does not rebuild the video track.
  const lookRef = useRef(look);
  lookRef.current = look;
  // With "Original" selected the raw camera is sent and no processing runs.
  const active = look !== 'none';

  useEffect(() => {
    if (!active || !source) return;
    if (!('captureStream' in HTMLCanvasElement.prototype)) return;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    const grader = createColorGrader();

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = source;

    let stopped = false;
    let stopTicker = () => {};
    let output: MediaStream | null = null;
    let landmarker: Landmarker | null = null;
    let loading = false;
    let nextDetectionAt = 0;
    // Skin softening scales the face down and back up, far cheaper than ctx.filter blur.
    const soft = document.createElement('canvas');
    const softCtx = soft.getContext('2d')!;
    let cachedFace: Landmark[] | null = null;

    const resize = () => {
      const sourceWidth = video.videoWidth || 640;
      const sourceHeight = video.videoHeight || 480;
      const scale = Math.min(1, 640 / Math.max(sourceWidth, sourceHeight));
      const width = Math.max(1, Math.round(sourceWidth * scale));
      const height = Math.max(1, Math.round(sourceHeight * scale));
      // Follows phone rotation without stretching the picture.
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };

    const draw = () => {
      const current = lookRef.current;
      const cameraTrack = source.getVideoTracks()[0];

      if (video.readyState < 2 || !cameraTrack?.enabled) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        cachedFace = null;
        return;
      }

      resize();
      const { width, height } = canvas;
      const frame = grader ? grader.render(video, GRADES[current], width, height) : video;
      ctx.drawImage(frame, 0, 0, width, height);

      if (!MAKEUP_LOOKS.includes(current)) return;

      if (!landmarker) {
        if (!loading) {
          loading = true;
          loadLandmarker()
            .then((loaded) => {
              landmarker = loaded;
              loading = false;
            })
            .catch((error) => {
              // Color grading keeps working; "loading" stays set to avoid a retry every frame.
              console.warn('Face makeup tracking is unavailable.', error);
            });
        }
        return;
      }

      const now = performance.now();
      if (now >= nextDetectionAt) {
                try {
          cachedFace = landmarker.detectForVideo(video, now).faceLandmarks?.[0] ?? null;
        } catch {
          // Keep the previous landmarks if detection skips a frame.
        }
        const cost = performance.now() - now;
        nextDetectionAt = now + Math.max(100, cost * 4);
      }

      if (cachedFace) {
          const look = current;
          // Subtle face-only softening. The source image and facial geometry stay unchanged.
          ctx.save();
          tracePolygon(ctx, cachedFace, FACE_OVAL, width, height);
          ctx.clip();
          ctx.globalAlpha = 0.5;
          soft.width = Math.round(width / 3);
          soft.height = Math.round(height / 3);
          softCtx.drawImage(frame, 0, 0, soft.width, soft.height);
          ctx.drawImage(soft, 0, 0, width, height);
          ctx.restore();

          const lipstick = look === 'golden-glam'
            ? 'rgba(185,15,55,.75)'
            : look === 'k-beauty'
              ? 'rgba(232,55,105,.68)'
              : 'rgba(200,20,75,.72)';
          const blush = look === 'rose-matte'
            ? 'rgba(224,75,115,.36)'
            : 'rgba(250,85,125,.4)';
          const shadow = look === 'golden-glam'
            ? 'rgba(165,95,30,.45)'
            : 'rgba(135,55,125,.38)';

          fillLandmarkPolygon(ctx, cachedFace, LEFT_CHEEK, width, height, blush, width * 0.035);
          fillLandmarkPolygon(ctx, cachedFace, RIGHT_CHEEK, width, height, blush, width * 0.035);
          fillLandmarkPolygon(ctx, cachedFace, LEFT_EYE, width, height, shadow, 2);
          fillLandmarkPolygon(ctx, cachedFace, RIGHT_EYE, width, height, shadow, 2);
          fillLandmarkPolygon(ctx, cachedFace, LIP, width, height, lipstick, 1);

          if (look === 'golden-glam') {
            ctx.save();
            ctx.globalCompositeOperation = 'soft-light';
            ctx.fillStyle = 'rgba(255,195,110,.25)';
            ctx.fillRect(0, 0, width, height);
            ctx.restore();
          }
      }
    };

    const start = async () => {
      try {
        await video.play();
        if (stopped) return;
        resize();
        draw();
        output = canvas.captureStream(24);
        source.getAudioTracks().forEach((track) => output?.addTrack(track));
        stopTicker = startTicker(draw);
        setProcessed({ source, stream: output });
      } catch (error) {
        console.warn('Could not start the processed camera stream.', error);
      }
    };

    void start();

    return () => {
      stopped = true;
      stopTicker();
      // Audio tracks belong to the source stream and must stay alive.
      output?.getVideoTracks().forEach((track) => track.stop());
      grader?.dispose();
      video.pause();
      video.srcObject = null;
      setProcessed(null);
    };
  }, [source, active]);

  return active && processed && processed.source === source ? processed.stream : source;
}
