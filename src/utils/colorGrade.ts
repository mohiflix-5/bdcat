import type { CameraFilter } from '../components/CameraFilterPicker';

// GPU color grading. ctx.filter is missing in some browsers (notably Safari),
// so the colors are computed in a WebGL shader and work the same everywhere.
export interface Grade {
  brightness?: number;
  contrast?: number;
  saturate?: number;
  sepia?: number;
  hue?: number; // degrees
  gray?: number;
  tint?: [number, number, number];
}

export const GRADES: Record<CameraFilter, Grade> = {
  none: {},
  bright: { brightness: 1.3, contrast: 1.1, saturate: 1.3 },
  warm: { sepia: 0.3, saturate: 1.45, brightness: 1.08, tint: [1.12, 1, 0.82] },
  bw: { gray: 1, contrast: 1.35, brightness: 1.05 },
  vintage: { sepia: 0.75, contrast: 0.95, saturate: 0.8, brightness: 1.05 },
  cool: { saturate: 1.15, contrast: 1.08, tint: [0.82, 1, 1.22] },
  dreamy: { brightness: 1.2, saturate: 1.25, contrast: 0.8, tint: [1.08, 0.96, 1.12] },
  'soft-glam': { brightness: 1.14, contrast: 1.04, saturate: 1.2, tint: [1.07, 0.98, 0.97] },
  'rosy-glow': { brightness: 1.13, saturate: 1.3, tint: [1.13, 0.93, 1.02] },
  'golden-glam': { brightness: 1.12, saturate: 1.3, sepia: 0.2, tint: [1.12, 1.02, 0.84] },
  'k-beauty': { brightness: 1.24, contrast: 0.9, saturate: 1.08, tint: [1.02, 0.98, 1.04] },
  'rose-matte': { brightness: 1.04, contrast: 1.14, sepia: 0.15, saturate: 1.05, tint: [1.1, 0.92, 0.95] },
};

const VERTEX = `
attribute vec2 p;
varying vec2 uv;
void main() {
  uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec2 uv;
uniform sampler2D frame;
uniform float brightness, contrast, saturation, sepia, hue, gray;
uniform vec3 tint;

vec3 saturateColor(vec3 c, float s) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(l), c, s);
}

void main() {
  vec3 c = texture2D(frame, uv).rgb * brightness;
  c = (c - 0.5) * contrast + 0.5;
  c = clamp(saturateColor(c, saturation), 0.0, 1.0);
  vec3 s = vec3(
    dot(c, vec3(0.393, 0.769, 0.189)),
    dot(c, vec3(0.349, 0.686, 0.168)),
    dot(c, vec3(0.272, 0.534, 0.131)));
  c = mix(c, min(s, 1.0), sepia);
  // Hue rotation around the gray axis.
  vec3 k = vec3(0.57735);
  c = c * cos(hue) + cross(k, c) * sin(hue) + k * dot(k, c) * (1.0 - cos(hue));
  c = saturateColor(c, 1.0 - gray);
  gl_FragColor = vec4(clamp(c * tint, 0.0, 1.0), 1.0);
}`;

export function createColorGrader() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return null;

  const program = gl.createProgram()!;
  for (const [type, code] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    brightness: uniform('brightness'),
    contrast: uniform('contrast'),
    saturation: uniform('saturation'),
    sepia: uniform('sepia'),
    hue: uniform('hue'),
    gray: uniform('gray'),
    tint: uniform('tint'),
  };

  return {
    /** Returns the graded frame, or the raw video if the GPU context is lost. */
    render(video: HTMLVideoElement, grade: Grade, width: number, height: number): CanvasImageSource {
      if (gl.isContextLost()) return video;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      gl.uniform1f(u.brightness, grade.brightness ?? 1);
      gl.uniform1f(u.contrast, grade.contrast ?? 1);
      gl.uniform1f(u.saturation, grade.saturate ?? 1);
      gl.uniform1f(u.sepia, grade.sepia ?? 0);
      gl.uniform1f(u.hue, ((grade.hue ?? 0) * Math.PI) / 180);
      gl.uniform1f(u.gray, grade.gray ?? 0);
      gl.uniform3fv(u.tint, grade.tint ?? [1, 1, 1]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return canvas;
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
