import { cameraMatrix, groundAt, Mesh, mix, project } from './world-mesh.mjs';
import { advancePose, createPose, updatePose } from './world-motion.mjs';
import { actorMesh, BLOCKED_TILES, gridMesh, terrainMesh, tileType } from './world-terrain.mjs';

const PREVIEW = {
  id: 'preview', name: 'Hollowwatch Crossing', width: 17, height: 13, spawn: { x: 7, y: 10 },
  tiles: [
    'TTT...TT...:~~:TT',
    'TT..#####...:~~:T',
    'T...#www#T..:~~:T',
    'T...#www#T..:~~:T',
    'TT..##w##....:~~:',
    'TT..ssssssTT.:~~:',
    'T..ss==sss.T.:~~:',
    'T..ss==s=======ww',
    'T...s==s.TTT.:~~:',
    'TT...==..TTT.:~~:',
    'TTT..==.TT...:~~:',
    'T....==..T..:~~:T',
    'TTT..==.TTT.:~~:T',
  ].map(row => Array.from(row, value => ({ T: 'tree', '#': 'wall', w: 'wood', s: 'stone', '=': 'road', '~': 'water', ':': 'sand', '.': 'grass' })[value])),
};

const PREVIEW_ACTORS = [
  { id: 'preview-guide', mapId: PREVIEW.id, name: 'Watchkeeper Iona', kind: 'npc', x: 6, y: 6, color: '#d6a953' },
  { id: 'preview-scout', mapId: PREVIEW.id, name: 'Briar Scout', kind: 'enemy', x: 8, y: 8, color: '#c76d52', monsterId: 'goblin' },
];

const KEY_AXES = new Map([
  ['w', [0, 1]], ['arrowup', [0, 1]], ['s', [0, -1]], ['arrowdown', [0, -1]],
  ['a', [-1, 0]], ['arrowleft', [-1, 0]], ['d', [1, 0]], ['arrowright', [1, 0]],
]);

const VERTEX = `
attribute vec3 a_position;
attribute vec3 a_normal;
attribute vec4 a_color;
uniform mat4 u_matrix;
uniform vec3 u_eye;
varying vec4 v_color;
varying float v_distance;
void main() {
  vec3 sunlight = normalize(vec3(-0.58, 0.79, 0.38));
  float direct = max(dot(a_normal, sunlight), 0.0);
  float sideLight = max(dot(a_normal, vec3(0.45, 0.35, -0.37)), 0.0);
  vec3 ambient = vec3(0.69, 0.74, 0.71);
  v_color = vec4(a_color.rgb * (ambient + direct * 0.43 + sideLight * 0.09), a_color.a);
  v_distance = distance(u_eye, a_position);
  gl_Position = u_matrix * vec4(a_position, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec4 v_color;
varying float v_distance;
uniform float u_fog;
void main() {
  vec3 haze = vec3(0.29, 0.33, 0.27);
  float fog = smoothstep(7.0, 34.0, v_distance) * u_fog;
  gl_FragColor = vec4(mix(v_color.rgb, haze, fog), v_color.a);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(error);
  }
  return shader;
}

function createGraphics(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return null;
  const program = gl.createProgram();
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const position = gl.getAttribLocation(program, 'a_position');
  const normal = gl.getAttribLocation(program, 'a_normal');
  const tint = gl.getAttribLocation(program, 'a_color');
  const matrix = gl.getUniformLocation(program, 'u_matrix');
  const eye = gl.getUniformLocation(program, 'u_eye');
  const fog = gl.getUniformLocation(program, 'u_fog');

  gl.useProgram(program);
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(normal);
  gl.enableVertexAttribArray(tint);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  const terrain = gl.createBuffer();
  const overlay = gl.createBuffer();
  const actors = gl.createBuffer();
  let terrainCount = 0;
  let overlayCount = 0;

  function upload(buffer, mesh, usage) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.values), usage);
    return mesh.values.length / 10;
  }

  function draw(buffer, count) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 40, 0);
    gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 40, 12);
    gl.vertexAttribPointer(tint, 4, gl.FLOAT, false, 40, 24);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  return {
    setTerrain(map) {
      terrainCount = upload(terrain, terrainMesh(map), gl.STATIC_DRAW);
      overlayCount = upload(overlay, gridMesh(map), gl.STATIC_DRAW);
    },
    paint(camera, objects, grid) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(matrix, false, camera.matrix);
      gl.uniform3fv(eye, camera.eye);
      gl.uniform1f(fog, camera.perspective ? 0.68 : 0);
      draw(terrain, terrainCount);
      if (grid) {
        gl.depthMask(false);
        draw(overlay, overlayCount);
        gl.depthMask(true);
      }
      const count = upload(actors, objects, gl.DYNAMIC_DRAW);
      draw(actors, count);
    },
    destroy() {
      gl.deleteBuffer(terrain);
      gl.deleteBuffer(overlay);
      gl.deleteBuffer(actors);
      gl.deleteProgram(program);
    },
  };
}

const FALLBACK_COLORS = {
  wall: '#4b5148', grass: '#4a563d', water: '#365b62', wood: '#795638',
  road: '#75654a', stone: '#61665a', tree: '#344a38', sand: '#867657',
};

function fallbackTerrain(ctx, camera, map, width, height, grid) {
  const squares = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const points = [[x, 0, y], [x + 1, 0, y], [x + 1, 0, y + 1], [x, 0, y + 1]]
        .map(point => project(camera, point, width, height));
      if (points.every(Boolean)) squares.push({ points, tile: tileType(map, x, y) });
    }
  }
  squares.sort((first, second) => second.points[0].depth - first.points[0].depth);
  ctx.lineWidth = 0.9;
  for (const { points, tile } of squares) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.fillStyle = FALLBACK_COLORS[tile];
    ctx.strokeStyle = grid ? '#21291c' : ctx.fillStyle;
    ctx.fill();
    ctx.stroke();
  }
}

function actorLabel(overlay, actor) {
  const wrapper = document.createElement('div');
  const name = document.createElement('div');
  const health = document.createElement('div');
  const fill = document.createElement('div');
  wrapper.dataset.actorId = actor.id;
  wrapper.style.cssText = 'position:absolute;top:0;left:0;white-space:nowrap;display:grid;justify-items:center;gap:3px;pointer-events:none';
  name.style.cssText = 'padding:3px 6px;border:1px solid #c2a77748;background:#1c2119eb;border-radius:4px;color:#f0e4cc;font:600 10px/1.05 system-ui,sans-serif;box-shadow:0 2px 7px #0b100966';
  health.style.cssText = 'background:#151b17;width:27px;height:3px;border-radius:5px;overflow:hidden';
  fill.style.cssText = 'height:100%';
  health.append(fill);
  wrapper.append(name, health);
  overlay.append(wrapper);
  return { wrapper, name, health, fill, id: actor.id };
}

const clamp = (number, min, max) => Math.min(max, Math.max(min, number));

function cameraInputsAllowed(event) {
  const target = event.target;
  return !target?.closest?.('input,select,textarea,[contenteditable],dialog') && !document.querySelector('dialog[open]');
}

export function createWorld(element, { onTile, onActor, onStep, onError } = {}) {
  const canvas = document.createElement('canvas');
  const labels = document.createElement('div');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D game map');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  labels.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
  labels.setAttribute('aria-hidden', 'true');
  element.replaceChildren(canvas, labels);

  let graphics;
  let context2d;
  try {
    graphics = createGraphics(canvas);
  } catch (error) {
    console.error('Unable to start the 3D renderer', error);
  }
  const backup = document.createElement('canvas');
  if (!graphics) {
    backup.style.cssText = canvas.style.cssText;
    backup.style.position = 'absolute';
    backup.style.inset = '0';
    backup.style.pointerEvents = 'none';
    element.insertBefore(backup, canvas);
    context2d = backup.getContext('2d');
    queueMicrotask(() => onError?.('WebGL is unavailable. Turn on graphics acceleration for 3D characters.'));
  }

  let map = PREVIEW;
  let actors = PREVIEW_ACTORS;
  let layout = '';
  let controlledId;
  let selectedId;
  let mode = 'overhead';
  let combat;
  let width = 1;
  let height = 1;
  let ratio = 1;
  let camera;
  let hover;
  let hitBoxes = [];
  let yaw = -0.49;
  let pitch = 0.52;
  let zoom = 1;
  let panX = 0;
  let panZ = 0;
  let followX;
  let followZ;
  let pointer;
  let frame;
  let movementClock = 0;
  let disposed = false;
  const pose = new Map();
  const keyState = new Set();
  const actorLabels = new Map();
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function schedule() {
    if (!frame && !disposed) frame = requestAnimationFrame(paint);
  }

  function updateTerrain() {
    const key = `${map.id}:${map.width}:${map.height}:${map.tiles.map(row => row.join(',')).join(';')}`;
    if (layout === key) return;
    layout = key;
    graphics?.setTerrain(map);
  }

  function update(state = {}) {
    const nextMap = state.map || PREVIEW;
    const nextMode = state.mode === 'follow' && state.controlledId ? 'follow' : 'overhead';
    const mapChanged = nextMap.id !== map.id;
    if (mapChanged || mode !== nextMode) {
      panX = 0;
      panZ = 0;
      zoom = 1;
      pitch = 0.52;
      yaw = nextMode === 'follow' ? -0.34 : -0.49;
      hover = undefined;
      keyState.clear();
    }
    if (mapChanged || state.resetMotion) pose.clear();
    if (mapChanged || state.resetMotion || state.controlledId !== controlledId || mode !== nextMode) {
      followX = undefined;
      followZ = undefined;
    }
    map = nextMap;
    actors = state.map ? (state.actors ?? []).filter(actor => actor.mapId == null || actor.mapId === map.id) : PREVIEW_ACTORS;
    controlledId = state.controlledId;
    selectedId = state.selectedId;
    mode = nextMode;
    combat = state.combat;
    const liveIds = new Set(actors.map(actor => actor.id));
    for (const [id, label] of actorLabels) {
      if (!liveIds.has(id)) {
        label.wrapper.remove();
        actorLabels.delete(id);
      }
    }
    for (const id of pose.keys()) {
      if (!liveIds.has(id)) pose.delete(id);
    }
    const now = performance.now();
    for (const actor of actors) {
      const visual = pose.get(actor.id);
      if (!visual) {
        pose.set(actor.id, createPose(actor, -yaw));
      } else if (updatePose(visual, actor, now) && actor.id === controlledId) {
        followX = undefined;
        followZ = undefined;
      }
    }
    updateTerrain();
    schedule();
  }

  function resize() {
    const bounds = element.getBoundingClientRect();
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (context2d) {
      backup.width = canvas.width;
      backup.height = canvas.height;
    }
    schedule();
  }

  function cameraForFrame(animations) {
    const aspect = width / height;
    const follow = pose.get(controlledId);
    if (mode === 'follow' && follow && graphics) {
      const tracking = reducedMotion.matches ? 1 : 0.26;
      followX = mix(followX ?? follow.x, follow.x, tracking);
      followZ = mix(followZ ?? follow.z, follow.z, tracking);
      if (Math.hypot(followX - follow.x, followZ - follow.z) > 0.009) animations.active = true;
      const distance = 5.7 * zoom;
      const axisX = Math.sin(yaw);
      const axisZ = Math.cos(yaw);
      const eye = [
        followX + axisX * distance * Math.cos(pitch),
        0.85 + distance * Math.sin(pitch),
        followZ + axisZ * distance * Math.cos(pitch),
      ];
      const target = [followX - axisX * 1.07, 0.67, followZ - axisZ * 1.07];
      return cameraMatrix(eye, target, aspect);
    }
    const mx = map.width / 2 + panX;
    const mz = map.height / 2 + panZ;
    const focus = [mx, 0, mz];
    const elevation = 1.04;
    const span = Math.max(map.width, map.height) + 15;
    const cosine = Math.abs(Math.cos(yaw));
    const sine = Math.abs(Math.sin(yaw));
    const projectedWidth = map.width * cosine + map.height * sine;
    const projectedHeight = (map.height * cosine + map.width * sine) * Math.sin(elevation);
    const shownHeight = Math.max(projectedHeight, projectedWidth / aspect) * 1.10 + 0.7;
    return cameraMatrix(
      [mx + Math.sin(yaw) * span * Math.cos(elevation), span * Math.sin(elevation), mz + Math.cos(yaw) * span * Math.cos(elevation)],
      focus, aspect, { perspective: false, height: shownHeight * zoom },
    );
  }

  function move(now) {
    const controlled = actors.find(actor => actor.id === controlledId);
    if (!controlled || mode !== 'follow' || !keyState.size || !camera || document.querySelector('dialog[open]')) return;
    if (combat && (combat.activeId !== controlledId || combat.movement < 5)) return;
    if (now - movementClock < 164) return;
    movementClock = now;
    let sideways = 0;
    let forwards = 0;
    for (const key of keyState) {
      const [x, y] = KEY_AXES.get(key);
      sideways += x;
      forwards += y;
    }
    if (!sideways && !forwards) return;
    const x = Math.cos(yaw) * sideways - Math.sin(yaw) * forwards;
    const z = -Math.sin(yaw) * sideways - Math.cos(yaw) * forwards;
    const sector = Math.round(Math.atan2(x, z) / (Math.PI / 4)) * (Math.PI / 4);
    const dx = Math.round(Math.sin(sector));
    const dy = Math.round(Math.cos(sector));
    const nextX = controlled.x + dx;
    const nextY = controlled.y + dy;
    if (nextX < 0 || nextY < 0 || nextX >= map.width || nextY >= map.height) return;
    if (BLOCKED_TILES.has(tileType(map, nextX, nextY))) return;
    if (dx && dy && (BLOCKED_TILES.has(tileType(map, nextX, controlled.y)) || BLOCKED_TILES.has(tileType(map, controlled.x, nextY)))) return;
    if (actors.some(actor => !actor.hidden && actor.id !== controlledId && actor.x === nextX && actor.y === nextY && actor.hp !== 0)) return;
    onStep?.(dx, dy);
  }

  function paint(now) {
    frame = undefined;
    const animations = { active: false };
    for (const visual of pose.values()) {
      if (advancePose(visual, now)) animations.active = true;
    }

    camera = cameraForFrame(animations);
    move(now);
    const mesh = new Mesh();
    const tile = hover?.tile;
    if (tile && !hover.actor) {
      const tint = BLOCKED_TILES.has(tileType(map, tile.x, tile.y)) ? [0.85, 0.40, 0.25] : [0.91, 0.77, 0.49];
      for (const offset of [0.03, 0.97]) {
        mesh.box(tile.x + 0.5, 0.058, tile.y + offset, 0.96, 0.007, 0.031, tint);
        mesh.box(tile.x + offset, 0.058, tile.y + 0.5, 0.031, 0.007, 0.96, tint);
      }
    }
    const seen = [];
    for (const actor of actors) {
      const visual = pose.get(actor.id);
      const highlighted = actor.id === hover?.actor;
      const modelHeight = graphics ? actorMesh(mesh, actor, visual, {
        selected: selectedId === actor.id, hovering: highlighted,
        active: combat?.activeId === actor.id, controlled: controlledId === actor.id,
        reducedMotion: reducedMotion.matches,
      }) : 1.1;
      const feet = project(camera, [visual.x, 0.10, visual.z], width, height);
      const modelTop = project(camera, [visual.x, modelHeight, visual.z], width, height);
      const edge = project(camera, [
        visual.x + 0.40 * camera.right[0], 0.60, visual.z + 0.40 * camera.right[2],
      ], width, height);
      const center = project(camera, [visual.x, 0.6, visual.z], width, height);
      const onScreen = feet && modelTop && center && edge && feet.x > -25 && feet.x < width + 25 && feet.y > -25 && modelTop.y < height + 20;
      const label = actorLabels.get(actor.id) ?? actorLabel(labels, actor);
      actorLabels.set(actor.id, label);
      label.wrapper.hidden = !onScreen;
      label.wrapper.style.display = onScreen ? 'grid' : 'none';
      if (!onScreen) continue;
      label.wrapper.style.opacity = actor.hidden ? '0.61' : actor.hp === 0 ? '0.56' : '1';
      label.wrapper.style.zIndex = highlighted ? '3' : '0';
      if (label.name.textContent !== actor.name) {
        label.name.textContent = actor.name;
        label.width = undefined;
      }
      label.name.style.borderColor = combat?.activeId === actor.id ? '#e8b768' : highlighted ? '#e1d0a2' : '#c2a77748';
      const hasHealth = Number.isFinite(actor.maxHp) && actor.maxHp > 0 && Number.isFinite(actor.hp);
      label.health.hidden = !hasHealth;
      const health = hasHealth ? clamp(actor.hp / actor.maxHp, 0, 1) : 0;
      label.fill.style.width = `${health * 100}%`;
      label.fill.style.background = actor.kind === 'enemy' || health < 0.35 ? '#d48364' : '#98b886';
      const horizontal = Math.max(11, Math.abs(center.x - edge.x));
      seen.push({
        id: actor.id, actor, center, feet, modelTop, label,
        left: Math.min(modelTop.x, feet.x) - horizontal,
        right: Math.max(modelTop.x, feet.x) + horizontal,
        top: Math.min(modelTop.y - 18, feet.y - 12),
        bottom: Math.max(feet.y + 6, modelTop.y + 12),
        depth: feet.depth,
      });
    }
    seen.sort((first, second) => first.depth - second.depth);
    const placed = [];
    for (const { label, modelTop } of seen) {
      label.width ??= label.wrapper.offsetWidth;
      const height = label.health.hidden ? label.name.offsetHeight : label.name.offsetHeight + 6;
      const left = clamp(modelTop.x - label.width / 2, 1, Math.max(1, width - label.width - 1));
      const right = left + label.width;
      let top = modelTop.y - 4 - height;
      for (const other of placed) {
        if (right + 3 > other.left && left - 3 < other.right && top + height > other.top - 3 && top < other.bottom + 3) {
          top = other.top - height - 3;
        }
      }
      placed.push({ left, right, top, bottom: top + height });
      label.wrapper.style.transform = `translate3d(${left}px,${top}px,0)`;
    }
    hitBoxes = seen;
    if (graphics) {
      graphics.paint(camera, mesh, mode === 'overhead');
    } else if (context2d) {
      context2d.setTransform(ratio, 0, 0, ratio, 0, 0);
      context2d.clearRect(0, 0, width, height);
      fallbackTerrain(context2d, camera, map, width, height, mode === 'overhead');
      for (const entry of [...seen].reverse()) {
        context2d.beginPath();
        context2d.arc(entry.feet.x, entry.feet.y - 4, 6, 0, 2 * Math.PI);
        context2d.fillStyle = entry.actor.color || '#e0c187';
        context2d.strokeStyle = '#1d231a';
        context2d.fill();
        context2d.stroke();
      }
    }
    if (animations.active || keyState.size) schedule();
  }

  function hitAt(clientX, clientY) {
    if (!camera) return {};
    const bounds = element.getBoundingClientRect();
    const x = clientX - bounds.left;
    const y = clientY - bounds.top;
    const labelHit = hitBoxes.find(entry => {
      const bounds = actorLabels.get(entry.id)?.wrapper.getBoundingClientRect();
      return bounds && clientX >= bounds.left && clientX <= bounds.right && clientY >= bounds.top && clientY <= bounds.bottom;
    });
    const hitBox = labelHit ?? hitBoxes.find(entry => actorLabels.has(entry.id) && x >= entry.left && x <= entry.right && y >= entry.top && y <= entry.bottom);
    const tile = groundAt(camera, x, y, width, height);
    const valid = tile && tile.x >= 0 && tile.y >= 0 && tile.x < map.width && tile.y < map.height;
    return { actor: hitBox?.id, tile: valid ? tile : undefined };
  }

  function hoverAt(event) {
    const next = hitAt(event.clientX, event.clientY);
    const changed = next.actor !== hover?.actor || next.tile?.x !== hover?.tile?.x || next.tile?.y !== hover?.tile?.y;
    hover = next;
    canvas.style.cursor = next.actor ? 'pointer' : next.tile ? 'crosshair' : 'grab';
    if (changed) schedule();
  }

  canvas.addEventListener('pointerdown', event => {
    if (![0, 1, 2].includes(event.button)) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false, canDrag: event.button !== 0 || event.altKey || event.pointerType === 'touch' || mode === 'follow' };
    if (pointer.canDrag) {
      canvas.setPointerCapture(event.pointerId);
      if (event.button !== 0) event.preventDefault();
    }
  }, options);

  canvas.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId && pointer.canDrag) {
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      if (pointer.dragging || Math.hypot(dx, dy) > 4) {
        pointer.dragging = true;
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        canvas.style.cursor = 'grabbing';
        if (mode === 'follow' || event.altKey) {
          yaw -= dx * 0.011;
          pitch = clamp(pitch + dy * 0.006, 0.28, 1.15);
        } else {
          const scale = (camera?.height ?? map.height) / height;
          panX = clamp(panX - Math.cos(yaw) * dx * scale + Math.sin(yaw) * dy * scale, -map.width, map.width);
          panZ = clamp(panZ + Math.sin(yaw) * dx * scale + Math.cos(yaw) * dy * scale, -map.height, map.height);
        }
        schedule();
      }
    } else {
      hoverAt(event);
    }
  }, options);

  canvas.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    const wasClick = event.button === 0 && !pointer.dragging && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) <= 7;
    pointer = undefined;
    hoverAt(event);
    if (!wasClick || map === PREVIEW) return;
    if (hover.actor && !(event.shiftKey && hover.tile)) onActor?.(hover.actor);
    else if (hover.tile) onTile?.(hover.tile.x, hover.tile.y);
  }, options);

  canvas.addEventListener('contextmenu', event => event.preventDefault(), options);
  canvas.addEventListener('pointercancel', () => { pointer = undefined; }, options);
  canvas.addEventListener('pointerleave', () => { hover = undefined; schedule(); }, options);
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom = clamp(zoom * Math.exp(event.deltaY * 0.0013), mode === 'follow' ? 0.57 : 0.38, 2.3);
    schedule();
  }, { ...options, passive: false });

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    onError?.('The 3D device was reset. Waiting for your browser to restore it.');
  }, options);
  canvas.addEventListener('webglcontextrestored', () => {
    graphics = createGraphics(canvas);
    graphics?.setTerrain(map);
    schedule();
  }, options);

  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (!controlledId || mode !== 'follow' || !KEY_AXES.has(key) || !cameraInputsAllowed(event) || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    keyState.add(key);
    if (!event.repeat && keyState.size === 1) movementClock = Number.NEGATIVE_INFINITY;
    schedule();
  }, options);
  window.addEventListener('keyup', event => keyState.delete(event.key.toLowerCase()), options);
  window.addEventListener('blur', () => { keyState.clear(); }, options);
  reducedMotion.addEventListener('change', schedule, options);

  const observer = new ResizeObserver(resize);
  observer.observe(element);
  update();
  resize();

  return {
    update,
    rotate(amount) {
      if (!Number.isFinite(amount)) return;
      yaw += amount;
      schedule();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(frame);
      listeners.abort();
      observer.disconnect();
      graphics?.destroy();
      element.replaceChildren();
    },
  };
}
