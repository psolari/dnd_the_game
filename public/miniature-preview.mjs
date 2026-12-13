import { actorMesh } from './world-terrain.mjs';
import { cameraMatrix, Mesh, normalize, project } from './world-mesh.mjs';

const LIGHT = normalize([-.58, .89, -.66]);
const FRONT_ANGLE = .52;
const PEDESTAL = [.23, .24, .21];

function webglRenderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, `
    attribute vec3 a_position;
    attribute vec3 a_normal;
    attribute vec4 a_tint;
    uniform mat4 u_matrix;
    uniform vec3 u_light;
    varying mediump vec4 v_tint;
    void main() {
      float light = .63 + .54 * max(0.0, dot(a_normal, u_light));
      v_tint = vec4(a_tint.rgb * light, a_tint.a);
      gl_Position = u_matrix * vec4(a_position, 1.0);
    }`], [gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying mediump vec4 v_tint;
    void main() { gl_FragColor = v_tint; }`]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [name, count, offset] of [['a_position', 3, 0], ['a_normal', 3, 12], ['a_tint', 4, 24]]) {
    const index = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, count, gl.FLOAT, false, 40, offset);
  }
  const matrix = gl.getUniformLocation(program, 'u_matrix');
  gl.uniform3fv(gl.getUniformLocation(program, 'u_light'), LIGHT);

  return (mesh, camera) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(matrix, false, camera.matrix);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.values), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.values.length / 10);
  };
}

function canvasRenderer(canvas) {
  const context = canvas.getContext('2d');
  return (mesh, camera) => {
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    const triangles = [];
    const { values } = mesh;
    for (let start = 0; start < values.length; start += 30) {
      const corners = [start, start + 10, start + 20].map(index => project(camera, values.slice(index, index + 3), width, height));
      if (corners.some(point => !point)) continue;
      const depth = corners.reduce((sum, point) => sum + point.depth, 0);
      const light = .63 + .54 * Math.max(0, LIGHT.reduce((sum, channel, index) => sum + channel * values[start + 3 + index], 0));
      const tint = values.slice(start + 6, start + 9).map(channel => Math.min(255, Math.round(channel * light * 255)));
      triangles.push({ corners, depth, tint: `rgba(${tint.join(',')},${values[start + 9]})` });
    }
    triangles.sort((a, b) => b.depth - a.depth);
    for (const { corners: [a, b, c], tint } of triangles) {
      context.fillStyle = tint;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.lineTo(c.x, c.y);
      context.fill();
    }
  };
}

export function createMiniaturePreview() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '3D miniature preview');
  let paint = webglRenderer(canvas) ?? canvasRenderer(canvas);
  let actor;
  let yaw = FRONT_ANGLE;
  let frame;
  let drag;

  function draw() {
    frame = undefined;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (!actor || !width || !height || !paint) return;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const aspect = width / height;
    const camera = cameraMatrix([0, 1.84, -4.4], [0, .79, 0], aspect, { perspective: false, height: Math.max(2.34, 1.78 / aspect) });
    const mesh = new Mesh();
    mesh.pillar(0, -.14, 0, .56, .56, .055, [.27, .22, .15], 28);
    mesh.pillar(0, -.085, 0, .56, .51, .115, PEDESTAL, 28);
    mesh.ring(0, .032, 0, .484, .010, [.60, .46, .27], 28);
    actorMesh(mesh, actor, { x: 0, z: 0, floor: 0, yaw, phase: 0, gait: 0 }, { reducedMotion: true });
    paint(mesh, camera);
  }

  function schedule() {
    if (frame === undefined) frame = requestAnimationFrame(draw);
  }

  function turn(radians) {
    yaw = (yaw + radians) % (2 * Math.PI);
    schedule();
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    drag = { id: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    turn((event.clientX - drag.x) * .018);
    drag.x = event.clientX;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    paint = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    paint = webglRenderer(canvas);
    schedule();
  });
  new ResizeObserver(schedule).observe(canvas);
  return {
    canvas, turn,
    update(next) { actor = next; schedule(); },
    resetView() { yaw = FRONT_ANGLE; schedule(); },
  };
}
