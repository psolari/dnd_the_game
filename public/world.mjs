import { cameraMatrix, groundAt, Mesh, mix, project } from './world-mesh.mjs';
import { advancePose, createPose, updatePose } from './world-motion.mjs';
import { createCombatTimeline, tileCenter } from './world-combat.mjs';
import { bakeLighting, describeRooms, makeRoofs } from './world-lighting.mjs';
import { drawCombatEffect } from './world-effects.mjs';
import { propAnchor, propElevation, propGlow, propMesh } from './world-props.mjs';
import { propBlocks, propCovers, propTiles, propType } from './prop-catalog.mjs';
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
uniform mediump float u_emission;
varying vec4 v_color;
varying float v_distance;
varying vec2 v_ground;
void main() {
  vec3 sunlight = normalize(vec3(-0.58, 0.79, 0.38));
  float direct = max(dot(a_normal, sunlight), 0.0);
  float sideLight = max(dot(a_normal, vec3(0.45, 0.35, -0.37)), 0.0);
  vec3 ambient = vec3(0.69, 0.74, 0.71);
  vec3 lit = a_color.rgb * (ambient + direct * 0.43 + sideLight * 0.09);
  v_color = vec4(mix(lit, a_color.rgb * 1.14, u_emission), a_color.a);
  v_distance = distance(u_eye, a_position);
  v_ground = a_position.xz;
  gl_Position = u_matrix * vec4(a_position, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec4 v_color;
varying float v_distance;
varying vec2 v_ground;
uniform float u_fog;
uniform mediump float u_emission;
uniform float u_roof;
uniform vec2 u_scene_size;
uniform vec3 u_sky;
uniform sampler2D u_lightmap;
void main() {
  vec3 shade = texture2D(u_lightmap, clamp(v_ground / u_scene_size, 0.0, 1.0)).rgb * 1.5;
  shade = mix(shade, u_sky, u_roof);
  vec3 haze = vec3(0.29, 0.33, 0.31) * u_sky;
  float fog = smoothstep(7.0, 34.0, v_distance) * u_fog;
  vec3 color = v_color.rgb * mix(shade, vec3(1.0), u_emission);
  gl_FragColor = vec4(mix(color, haze, fog), v_color.a);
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
  const emission = gl.getUniformLocation(program, 'u_emission');
  const roofPass = gl.getUniformLocation(program, 'u_roof');
  const lightmap = gl.getUniformLocation(program, 'u_lightmap');
  const dimensions = gl.getUniformLocation(program, 'u_scene_size');
  const sky = gl.getUniformLocation(program, 'u_sky');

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
  const props = gl.createBuffer();
  const effects = gl.createBuffer();
  const roof = gl.createBuffer();
  const light = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, light);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(lightmap, 0);
  let roofCount = 0;
  let propCount = 0;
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
    setProps(mesh) {
      propCount = upload(props, mesh, gl.STATIC_DRAW);
    },
    setLighting(map, atlas) {
      gl.bindTexture(gl.TEXTURE_2D, light);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, atlas.width, atlas.height, 0, gl.RGB, gl.UNSIGNED_BYTE, atlas.bytes);
      gl.uniform2f(dimensions, map.width, map.height);
      const atmosphere = { dusk: [.68, .61, .72], night: [.40, .48, .66] }[map.lighting] ?? [.95, .97, .95];
      gl.uniform3fv(sky, atmosphere);
    },
    setRoofs(mesh) {
      roofCount = upload(roof, mesh, gl.STATIC_DRAW);
    },
    paint(camera, objects, visualEffects, grid) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(matrix, false, camera.matrix);
      gl.uniform3fv(eye, camera.eye);
      gl.uniform1f(fog, camera.perspective ? 0.68 : 0);
      gl.uniform1f(emission, 0);
      gl.uniform1f(roofPass, 0);
      draw(terrain, terrainCount);
      draw(props, propCount);
      if (grid) {
        gl.depthMask(false);
        draw(overlay, overlayCount);
        gl.depthMask(true);
      }
      const count = upload(actors, objects, gl.DYNAMIC_DRAW);
      draw(actors, count);
      if (roofCount) {
        gl.uniform1f(roofPass, 1);
        draw(roof, roofCount);
        gl.uniform1f(roofPass, 0);
      }
      if (visualEffects.values.length) {
        gl.uniform1f(emission, .83);
        gl.uniform1f(fog, camera.perspective ? .24 : 0);
        gl.depthMask(false);
        draw(effects, upload(effects, visualEffects, gl.DYNAMIC_DRAW));
        gl.depthMask(true);
      }
    },
    destroy() {
      gl.deleteBuffer(terrain);
      gl.deleteBuffer(overlay);
      gl.deleteBuffer(actors);
      gl.deleteBuffer(props);
      gl.deleteBuffer(effects);
      gl.deleteBuffer(roof);
      gl.deleteTexture(light);
      gl.deleteProgram(program);
    },
  };
}

const FALLBACK_COLORS = {
  wall: '#4b5148', grass: '#4a563d', water: '#365b62', wood: '#795638',
  road: '#75654a', stone: '#61665a', tree: '#344a38', sand: '#867657',
};

function fallbackTerrain(ctx, camera, map, width, height, grid, atlas) {
  const squares = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const points = [[x, 0, y], [x + 1, 0, y], [x + 1, 0, y + 1], [x, 0, y + 1]]
        .map(point => project(camera, point, width, height));
      if (points.every(Boolean)) squares.push({ points, tile: tileType(map, x, y), x, y });
    }
  }
  squares.sort((first, second) => second.points[0].depth - first.points[0].depth);
  ctx.lineWidth = 0.9;
  for (const { points, tile, x, y } of squares) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    const ground = FALLBACK_COLORS[tile] ?? '#4a563d';
    const sample = atlas.at(x, y);
    const channels = [1, 3, 5].map((offset, index) => Math.round(Math.min(255, parseInt(ground.slice(offset, offset + 2), 16) * (sample[index] ?? .6))));
    ctx.fillStyle = `rgb(${channels.join(',')})`;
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

export function createWorld(element, { onTile, onActor, onObject, onPaint, onStep, onError } = {}) {
  const canvas = document.createElement('canvas');
  const labels = document.createElement('div');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D game map');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  labels.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
  labels.setAttribute('aria-hidden', 'true');
  const objectLabel = document.createElement('div');
  objectLabel.className = 'world-prop-label';
  objectLabel.hidden = true;
  labels.append(objectLabel);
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
  let propLayout = '';
  let artLayout = '';
  let rooms;
  let atlas;
  let roofs;
  let uncovered;
  let showInteriors = false;
  let sceneObjects = [];
  let objectHits = [];
  let editor;
  let selectedObjectId;
  const propVisuals = new Map();
  const combatTimeline = createCombatTimeline();
  let controlledId;
  let allowSelfTarget;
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

  function indoorsBlocked(x, y) {
    const room = rooms?.roomAt(x, y) ?? 0;
    return room !== 0 && uncovered !== 'all' && uncovered !== room;
  }

  function updateArchitecture() {
    const key = `${layout}|${propLayout}|${map.lighting ?? 'day'}|${JSON.stringify(map.roofOverrides ?? {})}`;
    if (key === artLayout) return;
    artLayout = key;
    rooms = describeRooms(map);
    atlas = bakeLighting(map, rooms);
    graphics?.setLighting(map, atlas);
    element.dataset.lighting = map.lighting ?? 'day';
    roofs = null;
  }

  function syncRoofs() {
    const viewer = pose.get(controlledId);
    const next = showInteriors ? 'all' : viewer ? rooms.roomAt(Math.floor(viewer.x), Math.floor(viewer.z)) : 0;
    if (roofs && uncovered === next) return;
    uncovered = next;
    roofs = makeRoofs(map, rooms, uncovered);
    graphics?.setRoofs(roofs.mesh);
    element.dataset.coveredRooms = String(rooms.rooms.length - (next === 'all' ? rooms.rooms.length : Number(Boolean(next))));
    renderStaticProps();
  }

  function renderStaticProps() {
    if (!graphics) return;
    const mesh = new Mesh();
    for (const { object, elevation, start } of propVisuals.values()) {
      if (start === null && !indoorsBlocked(object.x, object.y)) propMesh(mesh, object, { elevation });
    }
    graphics.setProps(mesh);
  }

  function updateProps(next, now, reset) {
    const key = JSON.stringify(next.map(object => [
      object.id, object.type, object.x, object.y, object.rotation,
      object.hidden, object.open, object.locked, object.lit, object.armed, object.on, object.spent,
      object.items?.length, object.coins,
    ]));
    sceneObjects = next;
    if (key === propLayout && !reset) return;
    propLayout = key;
    if (reset) propVisuals.clear();
    const live = new Set(next.map(object => object.id));
    for (const id of propVisuals.keys()) if (!live.has(id)) propVisuals.delete(id);
    for (const object of next) {
      const previous = propVisuals.get(object.id);
      const elevation = propElevation(object, next);
      const flipped = previous && object.open !== previous.object.open && !reducedMotion.matches;
      const start = flipped ? now : previous?.start ?? null;
      const current = previous?.current ?? Number(previous?.object.open ?? object.open);
      const from = flipped ? current : previous?.from ?? current;
      propVisuals.set(object.id, { object, elevation, start, current, from });
    }
    renderStaticProps();
  }

  function tileBlocked(x, y) {
    const terrain = tileType(map, x, y);
    const occupying = sceneObjects.filter(object => propCovers(object, x, y));
    if (occupying.some(propBlocks)) return true;
    return BLOCKED_TILES.has(terrain) && !(terrain === 'water' && occupying.some(object => propType(object.type)?.bridge));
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
    allowSelfTarget = state.allowSelfTarget;
    selectedId = state.selectedId;
    mode = nextMode;
    combat = state.combat;
    editor = state.editor;
    selectedObjectId = state.selectedObjectId;
    showInteriors = Boolean(state.showInteriors);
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
    updateProps(map.objects ?? [], now, mapChanged);
    combatTimeline.update(state.combatAnimations, map.id, now, mapChanged);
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
    updateArchitecture();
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
    if (tileBlocked(nextX, nextY)) return;
    if (dx && dy && (tileBlocked(nextX, controlled.y) || tileBlocked(controlled.x, nextY))) return;
    if (actors.some(actor => !actor.hidden && actor.id !== controlledId && actor.x === nextX && actor.y === nextY && actor.hp !== 0)) return;
    onStep?.(dx, dy);
  }

  function sceneCoordinates(object, height = 0) {
    const at = propAnchor(object, height);
    return [at.x, at.height, at.z];
  }

  function markTile(mesh, tile, tint) {
    if (tile.x < 0 || tile.y < 0 || tile.x >= map.width || tile.y >= map.height) return;
    for (const offset of [0.039, 0.961]) {
      mesh.box(tile.x + .5, .061, tile.y + offset, .93, .011, .031, tint);
      mesh.box(tile.x + offset, .061, tile.y + .5, .031, .011, .93, tint);
    }
  }

  function paintProps(mesh, effects, now, animations) {
    let finished = false;
    const screenObjects = [];
    for (const visual of propVisuals.values()) {
      const { object, elevation } = visual;
      if (indoorsBlocked(object.x, object.y)) continue;
      if (visual.start !== null) {
        const progress = reducedMotion.matches ? 1 : clamp((now - visual.start) / 390, 0, 1);
        visual.current = mix(visual.from, Number(object.open), progress * progress * (3 - 2 * progress));
        if (progress < 1) {
          animations.active = true;
          propMesh(mesh, object, { elevation, openness: visual.current });
        } else {
          visual.start = null;
          finished = true;
        }
      }
      const anchor = propAnchor(object, elevation);
      const top = project(camera, [anchor.x, anchor.height, anchor.z], width, height);
      const ground = project(camera, [anchor.x, Math.max(.06, elevation), anchor.z], width, height);
      const edge = project(camera, [anchor.x + camera.right[0] * anchor.radius, elevation + anchor.height * .42, anchor.z + camera.right[2] * anchor.radius], width, height);
      if (!top || !ground || !edge || ground.x < -60 || ground.x > width + 60 || ground.y < -90 || top.y > height + 36) continue;
      if (propGlow(effects, object, now, elevation, reducedMotion.matches)) animations.active = true;
      const half = Math.max(8, Math.abs(ground.x - edge.x));
      if (editor || propType(object.type)?.interaction) {
        screenObjects.push({ id: object.id, object, top, ground, anchor, depth: ground.depth,
          left: Math.min(top.x, ground.x) - half, right: Math.max(top.x, ground.x) + half,
          topEdge: top.y - 6, bottom: Math.max(top.y + 8, ground.y + 5) });
      }
    }
    if (finished) renderStaticProps();
    objectHits = screenObjects.sort((a, b) => a.depth - b.depth);
    const label = screenObjects.find(entry => entry.id === (hover?.object ?? selectedObjectId));
    objectLabel.hidden = !label || Boolean(editor?.tool && editor.tool !== 'select');
    if (label && !objectLabel.hidden) {
      objectLabel.textContent = label.object.name;
      objectLabel.dataset.objectId = label.id;
      objectLabel.style.transform = `translate3d(${clamp(label.top.x, 45, width - 45)}px,${Math.max(20, label.top.y - 9)}px,0) translate(-50%,-100%)`;
      const tint = label.id === selectedObjectId ? [1, .78, .40] : [.91, .78, .55];
      for (const tile of propTiles(label.object)) markTile(effects, tile, tint);
    }
  }

  function tilePreview(mesh, effects) {
    const tile = hover?.tile;
    if (!tile) return;
    const tool = editor?.tool;
    if (tool === 'prop' && editor.objectType) {
      const object = { type: editor.objectType, x: tile.x, y: tile.y, rotation: editor.rotation };
      if (!propType(object.type)) return;
      const cells = propTiles(object);
      const canPlace = cells.every(({ x, y }) => x >= 0 && y >= 0 && x < map.width && y < map.height
        && (!BLOCKED_TILES.has(tileType(map, x, y)) || (tileType(map, x, y) === 'water' && propType(object.type).bridge))
        && !sceneObjects.some(entry => entry.id !== editor.movingId && propType(entry.type).layer === propType(object.type).layer && propCovers(entry, x, y)));
      propMesh(effects, object, { elevation: propElevation(object, sceneObjects), alpha: canPlace ? .52 : .23 });
      for (const cell of cells) markTile(effects, cell, canPlace ? [.67, .86, .55, .86] : [.99, .38, .25, .86]);
    } else if (tool === 'paint' || tool === 'roof') {
      const radius = Math.floor((editor.brushSize ?? 1) / 2);
      for (const center of pointer?.cells?.values() ?? [tile]) {
        for (let y = center.y - radius; y <= center.y + radius; y++) {
          for (let x = center.x - radius; x <= center.x + radius; x++) markTile(effects, { x, y }, tool === 'roof' ? [.65, .68, 1, .72] : [.98, .73, .45, .6]);
        }
      }
    } else if (!hover.actor && !hover.object) {
      markTile(mesh, tile, tileBlocked(tile.x, tile.y) ? [.85, .40, .25] : [.91, .77, .49]);
    }
  }

  function paint(now) {
    frame = undefined;
    const animations = { active: false };
    for (const visual of pose.values()) {
      if (advancePose(visual, now)) animations.active = true;
    }

    syncRoofs();
    const activeCombat = combatTimeline.frame(now, pose);
    animations.active ||= activeCombat.active;
    camera = cameraForFrame(animations);
    move(now);
    const mesh = new Mesh();
    const effects = new Mesh();
    paintProps(mesh, effects, now, animations);
    tilePreview(mesh, effects);
    const anchors = new Map();
    const seen = [];
    for (const actor of actors) {
      const visual = pose.get(actor.id);
      if (indoorsBlocked(Math.floor(visual.x), Math.floor(visual.z))) {
        const label = actorLabels.get(actor.id);
        if (label) label.wrapper.hidden = true;
        continue;
      }
      const highlighted = actor.id === hover?.actor;
      const attack = activeCombat.attacks.get(actor.id);
      if (attack?.yaw != null && !visual.moving) visual.yaw = attack.yaw;
      visual.seatBlend ??= actor.seatedAt ? 1 : 0;
      const seated = actor.seatedAt && propVisuals.get(actor.seatedAt)?.object;
      if (seated) {
        visual.seatHeight = propType(seated.type)?.seatHeight ?? .37;
        visual.seatYaw = (seated.rotation ?? 0) * Math.PI / 2;
      }
      const goal = Number(Boolean(seated && !visual.moving));
      visual.seatBlend = reducedMotion.matches ? goal : mix(visual.seatBlend, goal, .22);
      if (Math.abs(visual.seatBlend - goal) > .012) animations.active = true;
      const reaction = activeCombat.reactions.get(actor.id);
      const model = graphics ? actorMesh(mesh, actor, visual, {
        selected: selectedId === actor.id, hovering: highlighted,
        active: combat?.activeId === actor.id, controlled: controlledId === actor.id,
        reducedMotion: reducedMotion.matches, action: attack, reaction,
        seat: visual.seatBlend > .012 ? { blend: visual.seatBlend, height: visual.seatHeight, yaw: visual.moving ? visual.yaw : visual.seatYaw } : null,
      }) : { height: 1.1 };
      const modelHeight = model.height;
      anchors.set(actor.id, { ...model, center: [visual.x, .63, visual.z], ground: [visual.x, .05, visual.z] });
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
    const atTile = tile => tile ? { center: tileCenter(tile, .63), ground: tileCenter(tile, .05) } : null;
    for (const clip of activeCombat.frames) {
      const { event, elapsed, releaseAt, impactAt, blade } = clip;
      if (event.from && indoorsBlocked(event.from.x, event.from.y) || event.to && indoorsBlocked(event.to.x, event.to.y)) continue;
      const source = anchors.get(event.actorId) ?? atTile(event.from);
      const target = anchors.get(event.targetId) ?? atTile(event.to);
      if (source && elapsed >= releaseAt) {
        clip.rememberLaunch(event.kind === 'spell' ? source.tip ?? source.center : source.hand ?? source.center);
        if (source.grip && source.tip && elapsed <= impactAt + 84 && blade.at(-1)?.elapsed !== elapsed) {
          blade.push({ grip: source.grip, tip: source.tip, elapsed });
        }
      }
      while (blade.length && elapsed - blade[0].elapsed > 227) blade.shift();
      drawCombatEffect(effects, clip, source, target, reducedMotion.matches);
    }
    if (graphics) {
      graphics.paint(camera, mesh, effects, mode === 'overhead');
    } else if (context2d) {
      context2d.setTransform(ratio, 0, 0, ratio, 0, 0);
      context2d.clearRect(0, 0, width, height);
      fallbackTerrain(context2d, camera, map, width, height, mode === 'overhead', atlas);
      for (const object of sceneObjects) {
        if (indoorsBlocked(object.x, object.y)) continue;
        const point = project(camera, sceneCoordinates(object), width, height);
        if (!point) continue;
        const color = propType(object.type)?.color ?? '#ad885c';
        context2d.fillStyle = color;
        context2d.fillRect(point.x - 5, point.y - 5, 10, 10);
        context2d.strokeStyle = '#1e2520';
        context2d.strokeRect(point.x - 5, point.y - 5, 10, 10);
      }
      for (const entry of [...seen].reverse()) {
        context2d.beginPath();
        context2d.arc(entry.feet.x, entry.feet.y - 4, 6, 0, 2 * Math.PI);
        context2d.fillStyle = entry.actor.color || '#e0c187';
        context2d.strokeStyle = '#1d231a';
        context2d.fill();
        context2d.stroke();
      }
      const projectedRoofs = roofs.faces.map(({ points, tint }) => ({
        corners: points.map(point => project(camera, point, width, height)), tint,
      })).filter(face => face.corners.every(Boolean));
      projectedRoofs.sort((a, b) => b.corners[0].depth - a.corners[0].depth);
      for (const { corners, tint } of projectedRoofs) {
        context2d.beginPath();
        context2d.moveTo(corners[0].x, corners[0].y);
        for (const point of corners.slice(1)) context2d.lineTo(point.x, point.y);
        context2d.closePath();
        context2d.fillStyle = `rgb(${tint.map(value => Math.round(value * 255)).join(',')})`;
        context2d.fill();
      }
    }
    if (animations.active || keyState.size) schedule();
  }

  function hitAt(clientX, clientY) {
    if (!camera) return {};
    const bounds = element.getBoundingClientRect();
    const x = clientX - bounds.left;
    const y = clientY - bounds.top;
    const eligibleActors = hitBoxes.filter(entry => allowSelfTarget || entry.id !== controlledId);
    const labelHit = eligibleActors.find(entry => {
      const bounds = actorLabels.get(entry.id)?.wrapper.getBoundingClientRect();
      return bounds && clientX >= bounds.left && clientX <= bounds.right && clientY >= bounds.top && clientY <= bounds.bottom;
    });
    const hitBox = labelHit ?? eligibleActors.find(entry => actorLabels.has(entry.id) && x >= entry.left && x <= entry.right && y >= entry.top && y <= entry.bottom);
    const object = objectHits.find(entry => x >= entry.left && x <= entry.right && y >= entry.topEdge && y <= entry.bottom);
    const tile = groundAt(camera, x, y, width, height);
    const valid = tile && tile.x >= 0 && tile.y >= 0 && tile.x < map.width && tile.y < map.height;
    const prioritizeActor = labelHit || (hitBox && (!object || hitBox.depth <= object.depth));
    return { actor: prioritizeActor ? hitBox?.id : undefined, object: prioritizeActor ? undefined : object?.id, tile: valid ? tile : undefined };
  }

  function hoverAt(event) {
    const next = hitAt(event.clientX, event.clientY);
    const changed = next.actor !== hover?.actor || next.object !== hover?.object || next.tile?.x !== hover?.tile?.x || next.tile?.y !== hover?.tile?.y;
    hover = next;
    canvas.style.cursor = (next.actor || next.object) && (!editor || editor.tool === 'select') ? 'pointer' : next.tile ? 'crosshair' : 'grab';
    if (changed) schedule();
  }

  canvas.addEventListener('pointerdown', event => {
    if (![0, 1, 2].includes(event.button)) return;
    const painting = ['paint', 'roof'].includes(editor?.tool) && event.button === 0 && !event.altKey;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false, painting,
      canDrag: event.button !== 0 || event.altKey || event.pointerType === 'touch' || mode === 'follow' };
    if (painting) {
      pointer.cells = new Map();
      capturePaint(event);
    }
    if (pointer.canDrag || painting) {
      canvas.setPointerCapture(event.pointerId);
      if (event.button !== 0) event.preventDefault();
    }
  }, options);

  function capturePaint(event) {
    hoverAt(event);
    const next = hover?.tile;
    if (!next) return;
    const previous = pointer.lastTile ?? next;
    const steps = Math.max(1, Math.abs(next.x - previous.x), Math.abs(next.y - previous.y));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(mix(previous.x, next.x, i / steps));
      const y = Math.round(mix(previous.y, next.y, i / steps));
      pointer.cells.set(`${x},${y}`, { x, y });
    }
    pointer.lastTile = next;
    schedule();
  }

  canvas.addEventListener('pointermove', event => {
    if (pointer?.id === event.pointerId && pointer.painting) {
      capturePaint(event);
      return;
    }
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
    if (pointer.painting) {
      capturePaint(event);
      const cells = [...pointer.cells.values()];
      pointer = undefined;
      if (cells.length) onPaint?.(cells);
      schedule();
      return;
    }
    const wasClick = event.button === 0 && !pointer.dragging && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) <= 7;
    pointer = undefined;
    hoverAt(event);
    if (!wasClick || map === PREVIEW) return;
    const tileOnly = event.shiftKey || (editor?.tool && !['select', 'erase-prop'].includes(editor.tool));
    if (!tileOnly && hover.actor) onActor?.(hover.actor);
    else if (!tileOnly && hover.object) onObject?.(hover.object);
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
    if (atlas) graphics?.setLighting(map, atlas);
    if (roofs) graphics?.setRoofs(roofs.mesh);
    renderStaticProps();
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
    revealCombat(id) {
      combatTimeline.reveal(id, performance.now());
      schedule();
    },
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
