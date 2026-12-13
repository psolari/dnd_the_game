import { actorMesh } from './world-terrain.mjs';
import { cameraMatrix, Mesh, normalize, project } from './world-mesh.mjs';

const LIGHT = normalize([-.58, .89, -.66]);
const FRONT_ANGLE = .52;
const PEDESTAL = [.23, .24, .21];
const THUMBNAIL_WIDTH = 168;
const THUMBNAIL_HEIGHT = 144;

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
  if (!context) return null;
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

function previewActor(actor, view) {
  if (view === 'outfit') return { ...actor, armorId: 'unarmored', weaponId: 'unarmed-strike', shieldId: null };
  if (view === 'face') {
    return { ...actor, weaponId: 'unarmed-strike', shieldId: null, miniature: { ...actor.miniature, showHelmet: false } };
  }
  return actor;
}

function paintMiniature(paint, canvas, actor, { yaw, view, thumbnail = false }) {
  const aspect = canvas.width / canvas.height;
  const mesh = new Mesh();
  const bounds = actorMesh(mesh, actor, { x: 0, z: 0, floor: 0, yaw, phase: 0, gait: 0 }, { reducedMotion: true });
  let { height, radius = .5 } = bounds;
  const ground = bounds.ground?.[1] ?? .035;
  const [x, , z] = bounds.center ?? [0, 0, 0];
  let target;
  let cameraHeight;
  let elevation;
  if (view === 'face') {
    target = bounds.head ?? [x, ground + height * .825, z];
    const portraitHeight = thumbnail ? Math.max(.35, height * .405) : Math.max(.39, height * .49);
    cameraHeight = portraitHeight * Math.max(1, .96 / aspect);
    elevation = .36;
  } else {
    const player = actor.kind === 'player';
    const pedestalRadius = player ? .56 : Math.max(.56, radius * .87);
    if (!thumbnail) {
      if (player) {
        let radiusSquared = radius * radius;
        for (let offset = 0; offset < mesh.values.length; offset += 10) {
          const dx = mesh.values[offset] - x;
          const dz = mesh.values[offset + 2] - z;
          radiusSquared = Math.max(radiusSquared, dx * dx + dz * dz);
          height = Math.max(height, mesh.values[offset + 1] - ground);
        }
        radius = Math.sqrt(radiusSquared);
      }
      mesh.pillar(x, ground - .175, z, pedestalRadius, pedestalRadius, .055, [.27, .22, .15], 28);
      mesh.pillar(x, ground - .12, z, pedestalRadius, pedestalRadius * .925, .115, PEDESTAL, 28);
      mesh.ring(x, ground - .003, z, pedestalRadius * .87, .010, [.60, .46, .27], 28);
    }
    target = [x, ground + height * .45, z];
    const minimumHeight = thumbnail ? .87 : 1.48;
    const subjectWidth = thumbnail ? radius * 2.38 : Math.max(1.38, radius * 2.47);
    cameraHeight = Math.max(minimumHeight, height * (thumbnail ? 1.2 : 1.31), subjectWidth / aspect);
    elevation = thumbnail ? .63 : 1.02;
  }
  const camera = cameraMatrix([target[0], target[1] + elevation, target[2] - 4.5], target, aspect, {
    perspective: false, height: cameraHeight,
  });
  paint(mesh, camera);
}

export function createMiniatureThumbnails() {
  const source = document.createElement('canvas');
  source.width = THUMBNAIL_WIDTH;
  source.height = THUMBNAIL_HEIGHT;
  let paint = webglRenderer(source);
  const displayed = new WeakMap();
  let pending = [];
  let frame;

  function draw() {
    frame = undefined;
    for (const { canvas, actor, yaw, view, imageKey } of pending.splice(0, 4)) {
      if (!canvas.isConnected) continue;
      canvas.width = THUMBNAIL_WIDTH;
      canvas.height = THUMBNAIL_HEIGHT;
      if (paint) {
        paintMiniature(paint, source, actor, { yaw, view, thumbnail: true });
        canvas.getContext('2d')?.drawImage(source, 0, 0);
      } else {
        const fallback = canvasRenderer(canvas);
        if (fallback) paintMiniature(fallback, canvas, actor, { yaw, view, thumbnail: true });
      }
      displayed.set(canvas, imageKey);
    }
    if (pending.length) frame = requestAnimationFrame(draw);
  }

  source.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    paint = null;
  });
  source.addEventListener('webglcontextrestored', () => { paint = webglRenderer(source); });
  return (actor, tiles) => {
    pending = [];
    for (const { canvas, field, value } of tiles) {
      const head = ['hairStyle', 'facialHair', 'headDetail'].includes(field);
      const view = head ? 'face' : 'outfit';
      const outfit = previewActor({ ...actor, miniature: { ...actor.miniature, [field]: value } }, 'outfit');
      const candidate = previewActor(outfit, view);
      const hairAngle = ['tied', 'bun', 'swept'].includes(value) ? 1.02 : .74;
      const yaw = field === 'outfit' ? .84 : field === 'hairStyle' ? hairAngle : field === 'facialHair' ? .14 : .48;
      const imageKey = JSON.stringify([candidate, yaw, view]);
      if (displayed.get(canvas) !== imageKey) pending.push({ canvas, actor: candidate, yaw, view, imageKey });
    }
    if (pending.length && frame === undefined) frame = requestAnimationFrame(draw);
  };
}

export function createMiniaturePreview() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '3D miniature preview');
  canvas.title = 'Drag to rotate';
  let paint = webglRenderer(canvas) ?? canvasRenderer(canvas);
  let actor;
  let view = 'equipped';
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
    paintMiniature(paint, canvas, previewActor(actor, view), { yaw, view });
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
    setView(next) { view = next; schedule(); },
    resetView() { yaw = FRONT_ANGLE; schedule(); },
  };
}
