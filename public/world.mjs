import { buildingSight, roomPropVisible } from './building-sight.mjs';
import { createMapCoordinateGuides } from './map-coordinate-guides.mjs';
import { createTableVisuals, drawTableCue } from './table-visuals.mjs';
import { ropeSpan } from './prop-mechanics.mjs';
import { objectDamageStage } from './object-interactions.mjs';
import { deepWaterAt } from './swimming.mjs';
import { spellObscurement } from './spell-area.mjs';
import { cameraMatrix, groundAt, Mesh, mix, project } from './world-mesh.mjs';
import { advancePose, createPose, defeatPose, defeatState, displayedPose, sleepingPose, SLEEP_TRANSITION_MS, updatePose } from './world-motion.mjs';
import { createCombatTimeline, tileCenter } from './world-combat.mjs';
import { createManoeuvreTimeline, drawManoeuvreCues, isRecentManoeuvre, MANOEUVRE_CONTACT, poseGrapples } from './world-manoeuvres.mjs';
import { bakeLighting, describeRooms, makeRoofs, roofView, ROOM_CEILING_HEIGHT } from './world-lighting.mjs';
import { customSpellAreaColor, drawCombatEffect } from './world-effects.mjs';
import { drawEnvironmentalImpact, mechanismAngle, propAnchor, propElevation, propGlow, propMesh } from './world-props.mjs';
import { propBlocks, propCovers, propTiles, propType } from './prop-catalog.mjs';
import { actorMesh, BLOCKED_TILES, gridMesh, shallowWaterJoins, terrainMesh, tileType, travelFloorColors } from './world-terrain.mjs';
import { elevationAt, planDungeon } from './map-geometry.mjs';
import { planElevationRoute } from './elevation-route.mjs';
import { miniatureHeight } from './miniature.mjs';
import { storeyOf } from './storeys.mjs';
import { drunkCameraSway } from './drunkenness.mjs';
import { actorLevel, isAirborne } from './flight.mjs';
import { gridWidth, sizeModelScale, spaceContains, spaceGap, spaceTiles, spaceWidth } from './creature-size.mjs';
import { createMovementPreview, movementTone } from './movement-preview.mjs';
import { movementBoundary } from './movement-planning.mjs';
import { createMapPingMarkers } from './map-pings.mjs';
import { createTavernTimeline } from './tavern-motion.mjs';
import { drawTavernProps, tavernBlocking } from './world-tavern.mjs';
import { emoteById } from './emotes.mjs';
import { emotePose } from './emote-motion.mjs';
import { carryWeaponId, drawsWeapon, weaponCarryBlend } from './weapon-carry.mjs';
import { footprintTiles, spellFootprint } from './spell-area.mjs';
import { createTravelPlayback, TRAVEL_PADDING, travelFrame, travelScenery, travelSightLevels } from './travel-route.mjs';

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

const TRAVEL_DRAW = { scenery: 1, floor: 2, border: 3 };

const VERTEX = `
attribute vec3 a_position;
attribute vec3 a_normal;
attribute vec4 a_color;
uniform mat4 u_matrix;
uniform vec3 u_eye;
uniform mediump float u_emission;
uniform mediump float u_travel_shift;
uniform mediump float u_travel_padding;
uniform mediump float u_travel_draw;
varying vec4 v_color;
varying float v_distance;
varying vec2 v_ground;
varying float v_floor_detail;
void main() {
  vec3 sunlight = normalize(vec3(-0.58, 0.79, 0.38));
  float direct = max(dot(a_normal, sunlight), 0.0);
  float sideLight = max(dot(a_normal, vec3(0.45, 0.35, -0.37)), 0.0);
  vec3 ambient = vec3(0.69, 0.74, 0.71);
  vec3 lit = a_color.rgb * (ambient + direct * 0.43 + sideLight * 0.09);
  v_color = vec4(mix(lit, a_color.rgb * 1.14, u_emission), a_color.a);
  float slide = u_travel_draw == ${TRAVEL_DRAW.scenery}.0 ? u_travel_shift - u_travel_padding : 0.0;
  vec3 position = a_position + vec3(0.0, 0.0, slide);
  v_ground = position.xz;
  v_floor_detail = a_normal.y > 0.9 && abs(a_position.y) < 0.135 ? 1.0 : 0.0;
  v_distance = distance(u_eye, position);
  gl_Position = u_matrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec4 v_color;
varying float v_distance;
varying vec2 v_ground;
varying float v_floor_detail;
uniform float u_fog;
uniform mediump float u_emission;
uniform mediump float u_travel_shift;
uniform mediump float u_travel_padding;
uniform mediump float u_travel_draw;
uniform float u_roof;
uniform float u_airborne;
uniform vec2 u_scene_size;
uniform vec3 u_sky;
uniform sampler2D u_lightmap;
uniform sampler2D u_visibility;
uniform sampler2D u_floor_colors;
uniform vec2 u_travel_sight_fade;

vec3 terrainColor(vec3 tint, vec3 color, vec3 haze, float fog, float sight) {
  if (sight < 0.1) return vec3(0.019, 0.020, 0.028);
  float gray = dot(tint, vec3(0.22, 0.70, 0.08));
  if (sight < 0.4) return gray * vec3(0.20, 0.22, 0.30);
  if (sight < 0.6) return vec3(gray * 0.57);
  return mix(color * (sight < 0.9 ? 0.74 : 1.0), haze, fog);
}

void main() {
  if (u_travel_draw == ${TRAVEL_DRAW.border}.0) {
    gl_FragColor = vec4(v_color.rgb * u_sky, v_color.a);
    return;
  }
  vec2 boardSize = u_scene_size - vec2(0.0, u_travel_padding * 2.0);
  if (u_travel_draw == ${TRAVEL_DRAW.scenery}.0
      && (any(lessThan(v_ground, vec2(0.0))) || any(greaterThan(v_ground, boardSize)))) discard;

  vec2 sceneryGround = v_ground + vec2(0.0, u_travel_padding - u_travel_shift);
  vec3 tint = v_color.rgb;
  if (u_travel_draw == ${TRAVEL_DRAW.floor}.0) {
    vec4 material = texture2D(u_floor_colors, sceneryGround / u_scene_size);
    if (material.a < 0.5) discard;
    tint *= material.rgb;
  }
  if (u_travel_draw == ${TRAVEL_DRAW.floor}.0 || (u_travel_draw == ${TRAVEL_DRAW.scenery}.0 && v_floor_detail > 0.99)) {
    vec2 tile = fract(v_ground);
    vec2 edge = min(tile, 1.0 - tile);
    float seam = smoothstep(0.015, 0.057, min(edge.x, edge.y));
    tint *= mix(0.78, 1.0, seam);
  }
  vec3 shade = texture2D(u_lightmap, clamp(sceneryGround / u_scene_size, 0.0, 1.0)).rgb * 1.5;
  shade = mix(shade, u_sky, max(u_roof, u_airborne));
  vec3 haze = vec3(0.29, 0.33, 0.31) * u_sky;
  float fog = smoothstep(7.0, 34.0, v_distance) * u_fog;
  vec3 color = tint * mix(shade, vec3(1.0), u_emission);
  vec2 sightGround = u_travel_draw > 0.0 ? sceneryGround : v_ground + vec2(0.0, u_travel_padding);
  vec3 sight = texture2D(u_visibility, clamp((floor(sightGround) + 0.5) / u_scene_size, 0.0, 1.0)).rgb;
  if (u_roof > 0.5 && sight.r < 0.4) discard;
  vec3 result = terrainColor(tint, color, haze, fog, max(sight.r, u_airborne));
  if (u_travel_draw > 0.0 && any(greaterThan(u_travel_sight_fade, vec2(0.0)))) {
    // Fade newly visible scenery in after the boundary and obscured scenery out before it.
    // The current view always limits what can be drawn.
    vec2 fade = u_travel_sight_fade * (1.0 - step(sight.rr, sight.gb));
    vec2 hidden = 1.0 - step(vec2(0.1), sight.gb);
    float occlusion = dot(fade, hidden);
    if (u_travel_draw == ${TRAVEL_DRAW.scenery}.0 && occlusion > 0.0
        && texture2D(u_floor_colors, sceneryGround / u_scene_size).a > 0.5) {
      // Let geometry fade away above the changing floor instead of leaving a solid black silhouette.
      float threshold = fract(dot(mod(gl_FragCoord.xy, 13.0), vec2(0.754877, 0.56984)));
      if (threshold >= 1.0 - occlusion) discard;
      fade *= 1.0 - hidden;
    }
    if (fade.x > 0.0) {
      result = mix(result, terrainColor(tint, color, haze, fog, sight.g), fade.x);
    }
    if (fade.y > 0.0) {
      result = mix(result, terrainColor(tint, color, haze, fog, sight.b), fade.y);
    }
  }
  gl_FragColor = vec4(result, v_color.a);
}`;

function travelBorder(width, height) {
  const mesh = new Mesh();
  const edge = [0.20, 0.22, 0.18];
  for (const x of [-.07, width + .07]) mesh.box(x, -.43, height / 2, .14, .40, height + .28, edge);
  for (const z of [-.07, height + .07]) mesh.box(width / 2, -.43, z, width, .40, .14, edge);
  return mesh;
}

function travelSurface(width, height) {
  const mesh = new Mesh();
  mesh.quad([0, 0, 0], [0, 0, height], [width, 0, height], [width, 0, 0], [1, 1, 1]);
  return mesh;
}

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
  const airbornePass = gl.getUniformLocation(program, 'u_airborne');
  const lightmap = gl.getUniformLocation(program, 'u_lightmap');
  const visibilityMap = gl.getUniformLocation(program, 'u_visibility');
  const travelShift = gl.getUniformLocation(program, 'u_travel_shift');
  const travelPadding = gl.getUniformLocation(program, 'u_travel_padding');
  const travelDraw = gl.getUniformLocation(program, 'u_travel_draw');
  const travelSightFade = gl.getUniformLocation(program, 'u_travel_sight_fade');
  const floorColors = gl.getUniformLocation(program, 'u_floor_colors');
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
  const board = gl.createBuffer();
  const floor = gl.createBuffer();
  const terrain = gl.createBuffer();
  const overlay = gl.createBuffer();
  const actors = gl.createBuffer();
  const props = gl.createBuffer();
  const effects = gl.createBuffer();
  const roof = gl.createBuffer();
  const light = gl.createTexture();
  const sight = gl.createTexture();
  const palette = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, light);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(lightmap, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, sight);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(visibilityMap, 1);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, palette);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.uniform1i(floorColors, 2);
  let roofCount = 0;
  let propCount = 0;
  let boardCount = 0;
  let boardKey;
  let floorCount = 0;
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
    setTerrain(map, scenery) {
      const route = map.travel ? `${map.id}:${map.width}:${map.height}` : null;
      if (!route || boardKey !== route) {
        boardCount = upload(board, route ? travelBorder(map.width, map.height) : terrainMesh(map, { scenery: false }), gl.STATIC_DRAW);
        if (route) floorCount = upload(floor, travelSurface(map.width, map.height), gl.STATIC_DRAW);
      }
      boardKey = route;
      terrainCount = upload(terrain, terrainMesh(scenery ?? map, { board: false, travelFloor: Boolean(scenery) }), gl.STATIC_DRAW);
      if (scenery) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, palette);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, scenery.width, scenery.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, travelFloorColors(scenery));
      } else {
        overlayCount = upload(overlay, gridMesh(map), gl.STATIC_DRAW);
      }
    },
    setProps(mesh) {
      propCount = upload(props, mesh, gl.STATIC_DRAW);
    },
    setLighting(map, atlas) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, light);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, atlas.width, atlas.height, 0, gl.RGB, gl.UNSIGNED_BYTE, atlas.bytes);
      gl.uniform2f(dimensions, map.width, map.height);
      const atmosphere = { dusk: [.68, .61, .72], night: [.40, .48, .66] }[map.lighting] ?? [.95, .97, .95];
      gl.uniform3fv(sky, atmosphere);
    },
    setVisibility(grid, width, height, travelLevels) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sight);
      const format = travelLevels ? gl.RGB : gl.LUMINANCE;
      const data = travelLevels ?? (grid ? Uint8Array.from(grid.flat(), level => Math.round(level * 255 / 4)) : Uint8Array.of(255));
      gl.texImage2D(gl.TEXTURE_2D, 0, format, grid ? width : 1, grid ? height : 1, 0, format, gl.UNSIGNED_BYTE, data);
    },
    setRoofs(mesh) {
      roofCount = upload(roof, mesh, gl.STATIC_DRAW);
    },
    paint(camera, objects, flyers, visualEffects, aerialEffects, grid, shift, traveling, travelSight) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(matrix, false, camera.matrix);
      gl.uniform3fv(eye, camera.eye);
      gl.uniform1f(fog, camera.perspective ? 0.68 : 0);
      gl.uniform1f(emission, 0);
      gl.uniform1f(roofPass, 0);
      gl.uniform1f(airbornePass, 0);
      gl.uniform1f(travelShift, shift);
      gl.uniform1f(travelPadding, traveling ? TRAVEL_PADDING : 0);
      gl.uniform2f(travelSightFade, travelSight?.reveal ?? 0, travelSight?.conceal ?? 0);
      gl.uniform1f(travelDraw, boardKey ? TRAVEL_DRAW.border : 0);
      draw(board, boardCount);
      if (traveling) {
        gl.uniform1f(travelDraw, TRAVEL_DRAW.floor);
        draw(floor, floorCount);
      }
      gl.uniform1f(travelDraw, traveling ? TRAVEL_DRAW.scenery : 0);
      draw(terrain, terrainCount);
      draw(props, propCount);
      if (grid) {
        gl.depthMask(false);
        draw(overlay, overlayCount);
        gl.depthMask(true);
      }
      const count = upload(actors, objects, gl.DYNAMIC_DRAW);
      gl.uniform1f(travelDraw, 0);
      draw(actors, count);
      if (roofCount) {
        gl.uniform1f(roofPass, 1);
        draw(roof, roofCount);
        gl.uniform1f(roofPass, 0);
      }
      if (flyers.values.length) {
        gl.uniform1f(airbornePass, 1);
        draw(actors, upload(actors, flyers, gl.DYNAMIC_DRAW));
        gl.uniform1f(airbornePass, 0);
      }
      if (visualEffects.values.length || aerialEffects.values.length) {
        gl.uniform1f(emission, .83);
        gl.uniform1f(fog, camera.perspective ? .24 : 0);
        gl.depthMask(false);
        if (visualEffects.values.length) draw(effects, upload(effects, visualEffects, gl.DYNAMIC_DRAW));
        if (aerialEffects.values.length) {
          gl.uniform1f(airbornePass, 1);
          draw(effects, upload(effects, aerialEffects, gl.DYNAMIC_DRAW));
          gl.uniform1f(airbornePass, 0);
        }
        gl.depthMask(true);
      }
    },
    destroy() {
      gl.deleteBuffer(terrain);
      gl.deleteBuffer(board);
      gl.deleteBuffer(floor);
      gl.deleteBuffer(overlay);
      gl.deleteBuffer(actors);
      gl.deleteBuffer(props);
      gl.deleteBuffer(effects);
      gl.deleteBuffer(roof);
      gl.deleteTexture(light);
      gl.deleteTexture(sight);
      gl.deleteTexture(palette);
      gl.deleteProgram(program);
    },
  };
}

const FALLBACK_COLORS = {
  wall: '#4b5148', grass: '#4a563d', water: '#365b62', wood: '#795638',
  road: '#75654a', stone: '#61665a', tree: '#344a38', sand: '#867657',
  rubble: '#74685e', 'shallow-water': '#3f6661', ice: '#6599a7', pit: '#18151d',
  lava: '#9e421f', grate: '#635a4f', unseen: '#11121b',
};

function fallbackShade(base, sample, sight) {
  const gray = base[0] * .22 + base[1] * .70 + base[2] * .08;
  if (sight === 0) return [5, 5, 7];
  if (sight === 1) return [gray * .20, gray * .22, gray * .30];
  if (sight === 2) return [gray * .57, gray * .57, gray * .57];
  return base.map((channel, index) => Math.min(255, channel * (sample[index] ?? .6) * (sight === 3 ? .74 : 1)));
}

function fallbackTerrain(ctx, camera, map, width, height, grid, atlas, shift, boardHeight, travelSight) {
  const squares = [];
  const board = [[0, -.1, 0], [map.width, -.1, 0], [map.width, -.1, boardHeight], [0, -.1, boardHeight]]
    .map(point => project(camera, point, width, height));
  const outline = new Path2D();
  if (board.every(Boolean)) {
    for (const [index, point] of board.entries()) outline[index ? 'lineTo' : 'moveTo'](point.x, point.y);
    outline.closePath();
    ctx.fillStyle = '#2a2b25';
    ctx.fill(outline);
  }
  for (let y = 0; y < map.height; y++) {
    const start = Math.max(0, y + shift);
    const end = Math.min(boardHeight, y + 1 + shift);
    if (start >= end) continue;
    for (let x = 0; x < map.width; x++) {
      const level = elevationAt(map, x, y);
      const points = [[x, level, start], [x + 1, level, start], [x + 1, level, end], [x, level, end]]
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
    const sight = map.visibility?.[y]?.[x] ?? 4;
    const base = [1, 3, 5].map(offset => parseInt(ground.slice(offset, offset + 2), 16));
    let channels = fallbackShade(base, sample, sight);
    if (travelSight?.reveal || travelSight?.conceal) {
      const index = (y * map.width + x) * 3;
      for (const [offset, weight] of [[1, travelSight.reveal], [2, travelSight.conceal]]) {
        const nearby = Math.round(travelSight.levels[index + offset] * 4 / 255);
        if (!weight || nearby >= sight) continue;
        const other = fallbackShade(base, sample, nearby);
        channels = channels.map((channel, i) => mix(channel, other[i], weight));
      }
    }
    ctx.fillStyle = `rgb(${channels.map(Math.round).join(',')})`;
    ctx.strokeStyle = grid && tile !== 'shallow-water' ? '#21291c' : ctx.fillStyle;
    ctx.fill();
    ctx.stroke();
    if (grid && tile === 'shallow-water') {
      ctx.beginPath();
      for (const [index, [dx, dy]] of [[0, -1], [1, 0], [0, 1], [-1, 0]].entries()) {
        if (shallowWaterJoins(map, x, y, x + dx, y + dy)) continue;
        const from = points[index], to = points[(index + 1) % points.length];
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
      }
      ctx.strokeStyle = '#21291c';
      ctx.stroke();
    }
  }
  if (map.travel && board.every(Boolean)) {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#393a30';
    ctx.stroke(outline);
  }
}

function actorLabel(overlay, actor) {
  const wrapper = document.createElement('div');
  const name = document.createElement('div');
  const health = document.createElement('div');
  const fill = document.createElement('div');
  const gesture = document.createElement('div');
  wrapper.dataset.actorId = actor.id;
  wrapper.style.cssText = 'position:absolute;top:0;left:0;white-space:nowrap;display:grid;justify-items:center;gap:3px;pointer-events:none';
  name.style.cssText = 'padding:3px 6px;border:1px solid #c2a77748;background:#1c2119eb;border-radius:4px;color:#f0e4cc;font:600 10px/1.05 system-ui,sans-serif;box-shadow:0 2px 7px #0b100966';
  health.style.cssText = 'background:#151b17;width:27px;height:3px;border-radius:5px;overflow:hidden';
  fill.style.cssText = 'height:100%';
  health.append(fill);
  gesture.className = 'actor-emote';
  gesture.hidden = true;
  wrapper.append(gesture, name, health);
  overlay.append(wrapper);
  return { wrapper, name, health, fill, gesture, id: actor.id };
}

const clamp = (number, min, max) => Math.min(max, Math.max(min, number));

function cameraInputsAllowed(target) {
  return !target?.closest?.('input,select,textarea,[contenteditable],dialog') && !document.querySelector('dialog[open]');
}

export function createWorld(element, { onTile, onActor, onObject, onPaint, onStep, onError, onMovementPreview, onWaypoint, onAudioListener, onCritical, mapPingStatus } = {}) {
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
  const criticalLabel = document.createElement('div');
  criticalLabel.className = 'world-critical-label';
  criticalLabel.textContent = 'Critical hit';
  criticalLabel.hidden = true;
  labels.append(objectLabel, criticalLabel);
  element.replaceChildren(canvas, labels);
  const movementPreview = createMovementPreview(element, onMovementPreview, schedule);
  const coordinateGuides = createMapCoordinateGuides(labels);
  let showCoordinates = false;
  const pingMarkers = createMapPingMarkers(labels, mapPingStatus);
  const tavernTimeline = createTavernTimeline();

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
  let authoritativeMap = PREVIEW;
  let scenery;
  let routeWindow;
  let routeClock;
  let routePlayback;
  let travelSight;
  let litTrailMap;
  let routeShift = 0;
  let traveling = false;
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
  let areaTargeting;
  let selectedTargeting;
  let spellAreas = [];
  let groupRelocation;
  let showPartySpawn = false;
  let director = false;
  let tableVisualEffects = true;
  let spectator = false;
  let criticalEffects = false;
  let criticalImpact;
  let hideRoofs = false;
  let roofKey;
  let selectedObjectId;
  let sceneryDestinations = [];
  let environmentCells = [];
  let sceneryTargeting = false;
  const propVisuals = new Map();
  const combatTimeline = createCombatTimeline();
  const tableVisuals = createTableVisuals();
  const cueLabels = new Map();
  const manoeuvreTimeline = createManoeuvreTimeline();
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
  let movementPlan;
  let movementRange;
  let planningMovement;
  let rangeEdges;
  let hoverPointer;
  let journalTile;
  let visiblePartyThisFrame = new Set();
  const departingParty = new Map();
  let throughBuilding;
  let roomPropSample;
  let roomProps;
  let hitBoxes = [];
  let yaw = -0.49;
  let pitch = 1.04;
  let zoom = 1;
  let panX = 0;
  let panZ = 0;
  let followX;
  let followZ;
  let followFloor;
  let levels = [0];
  let pointer;
  let frame;
  let movementClock = 0;
  let panClock;
  let drunkEndsAt = 0;
  let serverClockOffset = 0;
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
    const scene = scenery ?? map;
    const key = `${map.id}:${map.width}:${map.height}:${traveling}:${map.travelRowOffset ?? ''}:${JSON.stringify([scene.tiles, scene.elevations, scene.elevationLinks])}`;
    if (layout === key) return;
    layout = key;
    levels = [...new Set([0, ...Object.values(map.elevations ?? {})])].sort((a, b) => b - a);
    graphics?.setTerrain(map, scenery);
  }

  function visibilityAt(x, y) {
    return (frameVisibility ?? map.visibility)?.[y]?.[x] ?? 4;
  }

  function indoorsBlocked(x, y) {
    if (traveling) return false;
    const room = rooms?.roomAt(x, y) ?? 0;
    return room !== 0 && uncovered !== 'all' && uncovered !== room;
  }

  let baseLighting;
  let lightLayout;
  let frameVisibility;
  let visibleProps;

  function updateArchitecture() {
    const scene = scenery ?? map;
    const key = `${layout}|${propLayout}|${map.lighting ?? 'day'}|${JSON.stringify([map.roofOverrides, map.vision, scene.visibility, scene.storeyExterior])}`;
    if (key === artLayout) return;
    artLayout = key;
    rooms = describeRooms(scene);
    throughBuilding = buildingSight(scene);
    roomPropSample = undefined;
    baseLighting = bakeLighting(scene, rooms);
    atlas = baseLighting;
    lightLayout = undefined;
    frameVisibility = undefined;
    visibleProps = undefined;
    element.dataset.lighting = map.lighting ?? 'day';
    element.dataset.vision = map.visibility ? 'limited' : 'full';
    if (map.obscuredBy) element.dataset.obscuredBy = map.obscuredBy;
    else delete element.dataset.obscuredBy;
    roofs = null;
  }

  function updateCarriedLights() {
    const scene = scenery ?? map;
    const lightOffset = scenery ? TRAVEL_PADDING - routeShift : 0;
    const carriers = actors.filter(actor => actor.light?.lit && !actor.hidden).map(actor => {
      const position = pose.get(actor.id);
      const visual = position && displayedPose(map, position, { actor });
      const sample = coordinate => Math.round(coordinate * 8) / 8;
      return { ...actor, y: actor.y + (scenery ? TRAVEL_PADDING : 0), visualX: sample(visual?.x ?? actor.x + .5),
        visualZ: sample((visual?.z ?? actor.y + .5) + lightOffset),
        visualHeight: sample(visual?.floor ?? elevationAt(map, actor.x, actor.y)), moving: Boolean(position?.moving) };
    });
    const isWalkingWithLight = !traveling && map.vision?.ambient === 'darkness' && map.visibility
      && carriers.some(carrier => carrier.id === controlledId && carrier.moving);
    const key = JSON.stringify([Boolean(isWalkingWithLight), carriers.map(({ id, light, visualX, visualZ, visualHeight }) => [id, light, visualX, visualZ, visualHeight])]);
    if (lightLayout === key) return;
    lightLayout = key;
    atlas = carriers.length ? bakeLighting(scene, rooms, scene.objects ?? [], carriers, baseLighting) : baseLighting;
    frameVisibility = isWalkingWithLight ? map.visibility.map((row, y) => row.map((sight, x) => {
      if (!sight) return 0;
      return atlas.coverage[y * map.width + x] || Math.min(2, sight === 2 ? 2 : 1);
    })) : undefined;
    graphics?.setLighting(scene, atlas);
    graphics?.setVisibility(frameVisibility ?? scene.visibility, scene.width, scene.height, travelSight?.levels);
    const props = frameVisibility ? sceneObjects.filter(object => visibilityAt(object.x, object.y) >= 2).map(object => object.id).join('|') : undefined;
    if (props !== visibleProps) {
      visibleProps = props;
      renderStaticProps();
    }
  }

  function syncRoofs() {
    const position = pose.get(controlledId);
    const viewer = position && displayedPose(map, position, { actor: actors.find(actor => actor.id === controlledId) });
    const view = roofView(map, rooms, { viewer, showInteriors, traveling, hideRoofs, playerView: !director });
    if (roofs && roofKey === view.key) return;
    roofKey = view.key;
    uncovered = view.uncovered;
    roofs = makeRoofs(map, rooms, view);
    graphics?.setRoofs(roofs.mesh);
    element.dataset.coveredRooms = String(roofs.coveredRooms);
    renderStaticProps();
  }

  function propVisibleByRoom(object) {
    return roomProps ? roomProps.has(object.id) : !indoorsBlocked(object.x, object.y);
  }

  function syncRoomProps(position, observer) {
    const viewing = !director && !traveling && !map.visibility && rooms.rooms.length > 0;
    const sample = viewing ? `${position?.x}:${position?.z}:${observer?.size}:${position?.altitude}` : '';
    if (sample === roomPropSample) return;
    roomPropSample = sample;
    const origin = position && { x: position.x, z: position.z, size: observer?.size, floor: position.altitude ?? undefined };
    const visible = viewing ? new Set(sceneObjects.filter(object =>
      roomPropVisible(rooms.roomAt, throughBuilding, origin, object)).map(object => object.id)) : undefined;
    const same = visible && roomProps && visible.size === roomProps.size && [...visible].every(id => roomProps.has(id));
    if (same || visible === roomProps) return;
    roomProps = visible;
    renderStaticProps();
  }

  function renderStaticProps() {
    if (!graphics) return;
    const mesh = new Mesh();
    for (const { object, elevation, start, slide, turn } of propVisuals.values()) {
      if (!slide && !turn && start === null && propVisibleByRoom(object) && (!frameVisibility || visibilityAt(object.x, object.y) >= 2)) propMesh(mesh, object, { elevation });
    }
    graphics.setProps(mesh);
  }

  function updateProps(next, now, reset) {
    const scene = scenery ?? map;
    const key = JSON.stringify(next.map(object => [
      object.id, object.type, object.name, object.x, object.y, object.rotation, object.canActivate,
      object.hidden, object.open, object.locked, object.lit, object.armed, object.on, object.spent,
      object.items?.length, object.coins, object.light, object.lightDiagonal, objectDamageStage(object), object.slideId, object.attackable, object.movable, object.environmentSpent, object.mechanism, object.mechanismSteps, object.mechanismPosition, object.ropeLink, object.visibleRopeEnd, elevationAt(scene, object.x, object.y),
    ]));
    sceneObjects = next;
    if (key === propLayout && !reset) return;
    propLayout = key;
    if (reset) propVisuals.clear();
    const live = new Set(next.map(object => object.id));
    for (const id of propVisuals.keys()) if (!live.has(id)) propVisuals.delete(id);
    for (const object of next) {
      const previous = propVisuals.get(object.id);
      const elevation = elevationAt(scene, object.x, object.y) + propElevation(object, next);
      const flipped = previous && object.open !== previous.object.open && !reducedMotion.matches;
      const start = flipped ? now : previous?.start ?? null;
      const current = previous?.current ?? Number(Boolean(previous?.object.open ?? object.open));
      const from = flipped ? current : previous?.from ?? current;
      const slid = previous && object.slideId && object.slideId !== previous.object.slideId && !reducedMotion.matches
        && Math.abs(object.x - previous.object.x) + Math.abs(object.y - previous.object.y) === 1;
      const slide = slid ? {
        x: previous.object.x, y: previous.object.y, elevation: previous.elevation, at: now,
      } : previous?.slide;
      const stage = objectDamageStage(object);
      const oldStage = previous && objectDamageStage(previous.object);
      const changed = oldStage && stage !== oldStage && !reducedMotion.matches;
      const burst = changed ? { at: now, repair: stage === 'intact' || oldStage === 'destroyed'
        || (oldStage === 'badly-damaged' && stage === 'damaged') } : previous?.burst;
      const angle = mechanismAngle(object);
      const previousAngle = previous?.displayAngle ?? (previous ? mechanismAngle(previous.object) : angle);
      const changedAngle = previous && mechanismAngle(previous.object) !== angle && !reducedMotion.matches;
      const turn = changedAngle ? {
        from: previousAngle, delta: Math.atan2(Math.sin(angle - previousAngle), Math.cos(angle - previousAngle)), at: now,
      } : previous?.turn;
      propVisuals.set(object.id, { object, elevation, start, current, from, slide, burst, turn, displayAngle: turn ? previousAngle : angle });
    }
    renderStaticProps();
  }

  function tileBlocked(x, y, swim = false) {
    const terrain = tileType(map, x, y);
    const occupying = sceneObjects.filter(object => propCovers(object, x, y));
    if (occupying.some(propBlocks)) return true;
    if (swim && deepWaterAt(map, x, y)) return false;
    return BLOCKED_TILES.has(terrain) && !(['water', 'pit'].includes(terrain) && occupying.some(object => propType(object.type)?.bridge));
  }

  function syncTravel(now, reset, updateScene = false) {
    if (!traveling && authoritativeMap.travel?.startedAt == null && !updateScene) return;
    const previous = traveling;
    const sceneTime = routeClock ? routeClock.sampledAt + Math.max(0, now - routeClock.receivedAt) : Date.now();
    const route = routePlayback?.frame(now) ?? travelFrame(authoritativeMap, sceneTime, reset ? undefined : routeWindow);
    traveling = route.moving;
    routeWindow = route.window;
    routeShift = reducedMotion.matches ? 0 : route.shift;
    element.dataset.traveling = String(traveling);
    element.dataset.travelShift = routeShift.toFixed(3);
    if (previous !== traveling) {
      hover = undefined;
      keyState.clear();
      pointer = undefined;
    }
    const sceneChanged = route.map && (route.map !== map || previous !== traveling);
    if (sceneChanged) {
      map = route.map;
      scenery = traveling ? travelScenery(map) : undefined;
    }
    if (sceneChanged || updateScene) {
      updateTerrain();
      updateProps((scenery ?? map).objects ?? [], now, reset);
      updateArchitecture();
    }
    syncTravelSight(route);
  }

  function syncTravelSight({ previous, next }) {
    if (!scenery?.visibility || (!previous && !next)) {
      travelSight = undefined;
      return;
    }
    if (scenery !== travelSight?.scenery || previous !== travelSight.previous || next !== travelSight.next) {
      const levels = travelSightLevels(scenery, previous, next);
      travelSight = { scenery, previous, next, levels };
      graphics?.setVisibility(scenery.visibility, scenery.width, scenery.height, levels);
    }
    // Keep the fade time comparable at different journey speeds and leave a fully visible middle.
    const span = Math.min(.45, scenery.travel.pace * .18);
    const fade = amount => {
      const t = clamp(amount / span, 0, 1);
      return t * t * (3 - 2 * t);
    };
    travelSight.reveal = previous && !reducedMotion.matches ? 1 - fade(routeShift) : 0;
    travelSight.conceal = next && !reducedMotion.matches ? 1 - fade(1 - routeShift) : 0;
  }

  function update(state = {}) {
    const nextMap = state.map || PREVIEW;
    const nextMode = state.mode === 'follow' && state.controlledId ? 'follow' : 'overhead';
    const mapChanged = nextMap.id !== authoritativeMap.id;
    const alignedFloors = state.director && storeyOf(nextMap).rootId === storeyOf(authoritativeMap).rootId;
    const travelChanged = nextMap.travel?.startedAt !== authoritativeMap.travel?.startedAt;
    const snapshotChanged = nextMap !== authoritativeMap;
    const projected = Boolean(nextMap.travel?.projected);
    const projectionChanged = projected !== Boolean(authoritativeMap.travel?.projected);
    const visionChanged = nextMap.vision?.ambient !== authoritativeMap.vision?.ambient;
    const resetRoute = mapChanged || travelChanged || projectionChanged || state.resetMotion
      || (projected && (state.controlledId !== controlledId || visionChanged));
    if ((mapChanged && !alignedFloors) || mode !== nextMode) {
      panX = 0;
      panZ = 0;
      zoom = 1;
      pitch = nextMode === 'follow' ? .52 : 1.04;
      yaw = nextMode === 'follow' ? -0.34 : -0.49;
    }
    if (mapChanged || mode !== nextMode) {
      hover = undefined;
      keyState.clear();
      panClock = undefined;
    }
    if (mapChanged || travelChanged || nextMode !== 'overhead') journalTile = undefined;
    if (mapChanged || travelChanged || state.resetMotion) pose.clear();
    if (snapshotChanged) litTrailMap = undefined;
    if (mapChanged || travelChanged || state.resetMotion || state.controlledId !== controlledId || mode !== nextMode) {
      followX = undefined;
      followZ = undefined;
      followFloor = undefined;
    }
    const incoming = state.map ? (state.actors ?? []).filter(actor => actor.mapId == null || actor.mapId === nextMap.id) : PREVIEW_ACTORS;
    const observer = incoming.find(actor => actor.id === state.controlledId);
    const observerPose = pose.get(state.controlledId);
    const easingSight = !state.director && !nextMap.visibility && !nextMap.travel?.startedAt && !reducedMotion.matches
      && !mapChanged && !state.resetMotion && state.controlledId === controlledId && !isAirborne(observer)
      && observerPose && (observerPose.moving || (observer?.lastMove?.id && observer.lastMove.id !== observerPose.lastMoveId));
    const liveIds = new Set(incoming.map(actor => actor.id));
    if (easingSight) {
      // A move snapshot already describes the destination. Keep only the last drawn pose until the moving observer loses the opening.
      const members = new Set((state.partyMembers ?? []).map(member => member.id));
      for (const id of departingParty.keys()) if (liveIds.has(id) || !members.has(id)) departingParty.delete(id);
      for (const actor of actors) {
        if (liveIds.has(actor.id) || !members.has(actor.id) || !visiblePartyThisFrame.has(actor.id) || isAirborne(actor)) continue;
        const previous = pose.get(actor.id);
        if (previous) departingParty.set(actor.id, { actor, position: { ...previous, path: [], moving: false, gait: 0 } });
      }
    } else departingParty.clear();
    authoritativeMap = nextMap;
    actors = incoming;
    controlledId = state.controlledId;
    allowSelfTarget = state.allowSelfTarget;
    movementPreview.setScope(state.movementPreview);
    movementPlan = state.movementPlan;
    movementRange = state.movementRange;
    planningMovement = state.planningMovement;
    selectedId = state.selectedId;
    mode = nextMode;
    combat = state.combat;
    editor = state.editor;
    areaTargeting = state.areaTargeting;
    selectedTargeting = state.selectedTargeting;
    spellAreas = state.spellAreas ?? [];
    groupRelocation = state.groupRelocation;
    showPartySpawn = state.showPartySpawn === true;
    director = Boolean(state.director);
    spectator = Boolean(state.spectator);
    criticalEffects = state.criticalEffects === true;
    if (mapChanged || !criticalEffects) criticalImpact = undefined;
    if (spectator) {
      hover = undefined;
      keyState.clear();
    }
    hideRoofs = Boolean(state.hideRoofs);
    drunkEndsAt = state.drunkEndsAt ?? 0;
    serverClockOffset = state.serverClockOffset ?? 0;
    pingMarkers.update((state.mapPings ?? []).filter(ping => ping.mapId === nextMap.id
      && nextMap.travel?.startedAt == null), serverClockOffset);
    tavernTimeline.update(state.tavernGames, nextMap.id, state.serverTime ?? Date.now());
    selectedObjectId = state.selectedObjectId;
    showCoordinates = director && Boolean(state.showCoordinates);
    sceneryDestinations = state.sceneryDestinations ?? [];
    environmentCells = state.environmentCells ?? [];
    sceneryTargeting = Boolean(state.sceneryTargeting);
    showInteriors = Boolean(state.showInteriors);
    for (const [id, label] of actorLabels) {
      if (!liveIds.has(id) && !departingParty.has(id)) {
        label.wrapper.remove();
        actorLabels.delete(id);
      }
    }
    for (const id of pose.keys()) {
      if (!liveIds.has(id)) pose.delete(id);
    }
    const now = performance.now();
    const { startedAt, sampledAt } = nextMap.travel ?? {};
    if (projected && startedAt != null) {
      if (!routePlayback || resetRoute) routePlayback = createTravelPlayback();
      routePlayback.receive(nextMap, now);
      routeClock = undefined;
    } else {
      routePlayback = undefined;
      if (startedAt == null || !Number.isFinite(sampledAt)) routeClock = undefined;
      else if (!routeClock || resetRoute) routeClock = { sampledAt, receivedAt: now };
    }
    syncTravel(now, resetRoute || visionChanged, true);
    combatTimeline.update(state.combatAnimations, nextMap.id, now, mapChanged, now + serverClockOffset);
    manoeuvreTimeline.update(state.combatAnimations, nextMap.id, now, now + serverClockOffset);
    tableVisualEffects = state.tableVisualEffects !== false;
    tableVisuals.update(tableVisualEffects ? state.combatAnimations?.filter(event => event.mapId === nextMap.id) : [],
      now, mapChanged || !tableVisualEffects);
    const pushes = new Map((state.combatAnimations ?? [])
      .filter(event => event.outcome === 'pushed' && isRecentManoeuvre(event, nextMap.id, now + serverClockOffset))
      .map(event => [event.targetId, event.moveId]));
    for (const actor of actors) {
      const visual = pose.get(actor.id);
      if (!visual) {
        pose.set(actor.id, createPose(actor, -yaw));
        continue;
      }
      const leavingBed = visual.sleepMotion?.goal === 1 && !actor.lyingDown;
      const previousMove = visual.lastMoveId;
      const wasMoving = visual.moving;
      const snapped = updatePose(visual, actor, now, map, reducedMotion.matches);
      if (snapped) {
        delete visual.sleepMotion;
        if (actor.id === controlledId) {
          followX = undefined;
          followZ = undefined;
          followFloor = undefined;
        }
      } else if (leavingBed && visual.time === now && !reducedMotion.matches) {
        visual.time += SLEEP_TRANSITION_MS;
      } else if (!reducedMotion.matches && !wasMoving && previousMove !== visual.lastMoveId
        && pushes.get(actor.id) === visual.lastMoveId && Number.isFinite(visual.time)) {
        visual.shoveMove = visual.lastMoveId;
      }
    }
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

  function cameraForFrame(animations, now) {
    const aspect = width / height;
    const sway = reducedMotion.matches ? null : drunkCameraSway(drunkEndsAt, now);
    if (sway) animations.active = true;
    const heading = yaw + (sway?.yaw ?? 0);
    const inclination = Math.min(1.52, pitch + (sway?.pitch ?? 0));
    const fluctuation = sway?.zoom ?? 1;
    const roll = sway?.roll ?? 0;
    const position = pose.get(controlledId);
    const followed = actors.find(actor => actor.id === controlledId);
    const follow = position && displayedPose(map, position, { actor: followed });
    if (mode === 'follow' && follow && graphics) {
      const tracking = reducedMotion.matches ? 1 : 0.26;
      followX = mix(followX ?? follow.x, follow.x, tracking);
      followZ = mix(followZ ?? follow.z, follow.z, tracking);
      const floor = follow.floor;
      followFloor = mix(followFloor ?? floor, floor, tracking);
      if (Math.hypot(followX - follow.x, followZ - follow.z, followFloor - floor) > 0.009) animations.active = true;
      const distance = (5.7 + (gridWidth(followed) - 1) * 1.8) * zoom * fluctuation;
      const axisX = Math.sin(heading);
      const axisZ = Math.cos(heading);
      const eye = [
        followX + axisX * distance * Math.cos(inclination),
        followFloor + 0.85 + distance * Math.sin(inclination),
        followZ + axisZ * distance * Math.cos(inclination),
      ];
      const target = [followX - axisX * 1.07, followFloor + 0.67, followZ - axisZ * 1.07];
      return cameraMatrix(eye, target, aspect, { roll });
    }
    const mx = map.width / 2 + panX;
    const mz = map.height / 2 + panZ;
    const terrainDepth = map.travel ? 0 : levels[0] - levels.at(-1);
    const floor = map.travel ? 0 : levels.at(-1) + terrainDepth / 2;
    const focus = [mx, floor, mz];
    const elevation = inclination;
    const span = Math.max(map.width, map.height) + 15;
    const cosine = Math.abs(Math.cos(heading));
    const sine = Math.abs(Math.sin(heading));
    const projectedWidth = map.width * cosine + map.height * sine;
    const projectedHeight = (map.height * cosine + map.width * sine) * Math.sin(elevation) + terrainDepth * .55;
    const shownHeight = Math.max(projectedHeight, projectedWidth / aspect) * 1.10 + 0.7;
    return cameraMatrix(
      [mx + Math.sin(heading) * span * Math.cos(elevation), floor + span * Math.sin(elevation), mz + Math.cos(heading) * span * Math.cos(elevation)],
      focus, aspect, { perspective: false, height: shownHeight * zoom * fluctuation, roll },
    );
  }

  function movementAxes() {
    let sideways = 0;
    let forwards = 0;
    for (const key of keyState) {
      const [x, y] = KEY_AXES.get(key);
      sideways += x;
      forwards += y;
    }
    return [Math.cos(yaw) * sideways - Math.sin(yaw) * forwards, -Math.sin(yaw) * sideways - Math.cos(yaw) * forwards];
  }

  function updateAudioListener(now) {
    const actor = actors.find(entry => entry.id === controlledId);
    const position = pose.get(controlledId);
    const rightX = -camera.forward[2];
    const rightZ = camera.forward[0];
    const length = Math.hypot(rightX, rightZ) || 1;
    let point;
    if (actor && position) {
      const visual = displayedPose(map, position, { actor, now, reducedMotion: reducedMotion.matches });
      point = { x: visual.x, y: visual.floor + .6, z: visual.z };
    } else if (director) {
      const x = map.width / 2 + panX;
      const z = map.height / 2 + panZ;
      point = { x, y: elevationAt(map, Math.floor(x), Math.floor(z)) + .6, z };
    }
    onAudioListener?.(point && { ...point, mapId: map.id, rightX: rightX / length, rightZ: rightZ / length },
      scenery, scenery ? TRAVEL_PADDING - routeShift : 0);
  }

  function panOverhead(now) {
    if (!director || mode !== 'overhead' || !keyState.size || !cameraInputsAllowed(document.activeElement)) {
      panClock = undefined;
      return;
    }
    const elapsed = Math.min(.05, Math.max(0, (now - (panClock ?? now - 16)) / 1000));
    panClock = now;
    const [x, z] = movementAxes();
    const stride = elapsed * (camera?.height ?? map.height) * .62 / (Math.hypot(x, z) || 1);
    panX = clamp(panX + x * stride, -map.width, map.width);
    panZ = clamp(panZ + z * stride, -map.height, map.height);
  }

  function move(now) {
    const controlled = actors.find(actor => actor.id === controlledId);
    if (spectator || traveling || !controlled || pose.get(controlledId)?.path[0]?.ladder || mode !== 'follow' || !keyState.size || !camera || !cameraInputsAllowed(document.activeElement)) return;
    if (combat && (combat.activeId !== controlledId || combat.movement < 5)) return;
    if (now - movementClock < 164) return;
    movementClock = now;
    const [x, z] = movementAxes();
    if (!x && !z) return;
    const sector = Math.round(Math.atan2(x, z) / (Math.PI / 4)) * (Math.PI / 4);
    const dx = Math.round(Math.sin(sector));
    const dy = Math.round(Math.cos(sector));
    const nextX = controlled.x + dx;
    const nextY = controlled.y + dy;
    if (nextX < 0 || nextY < 0 || nextX + gridWidth(controlled) > map.width || nextY + gridWidth(controlled) > map.height) return;
    const stepIntoVeil = visibilityAt(nextX, nextY) < 2
      && (map.obscuredBy || spellAreas.some(area => spellObscurement(area.spellId)));
    if (isAirborne(controlled) || now < drunkEndsAt || stepIntoVeil) return onStep?.(dx, dy);
    if (gridWidth(controlled) > 1) return onStep?.(dx, dy);
    const traversable = (x, y) => !tileBlocked(x, y, true);
    if (!traversable(nextX, nextY)) return;
    if (dx && dy && (!traversable(nextX, controlled.y) || !traversable(controlled.x, nextY))) return;
    if (actors.some(actor => !actor.hidden && actor.id !== controlledId && !isAirborne(actor) && spaceContains(actor, nextX, nextY) && actor.hp !== 0)) return;
    onStep?.(dx, dy);
  }

  function markTile(mesh, tile, tint) {
    if (tile.x < 0 || tile.y < 0 || tile.x >= map.width || tile.y >= map.height) return;
    const floor = (tile.elevation ?? elevationAt(map, tile.x, tile.y)) + .061;
    for (const offset of [0.039, 0.961]) {
      mesh.box(tile.x + .5, floor, tile.y + offset, .93, .011, .031, tint);
      mesh.box(tile.x + offset, floor, tile.y + .5, .031, .011, .93, tint);
    }
  }

  function paintRopes(mesh) {
    const paired = new Set();
    for (const anchor of sceneObjects) {
      const endId = anchor.visibleRopeEnd ?? anchor.ropeLink?.targetId;
      if (!endId || paired.has(anchor.id)) continue;
      const end = sceneObjects.find(object => object.id === endId);
      const span = end && ropeSpan(map, anchor, end);
      if (!span || [anchor, end].some(point => !propVisibleByRoom(point) || visibilityAt(point.x, point.y) < 2)) continue;
      paired.add(end.id);
      const a = [anchor.x + .5, elevationAt(map, anchor.x, anchor.y) + .32, anchor.y + .5];
      const b = [end.x + .5, elevationAt(map, end.x, end.y) + .32, end.y + .5];
      const midpoint = a.map((value, index) => (value + b[index]) / 2);
      if (span.mode === 'cross') midpoint[1] -= .12;
      const tint = [.67, .52, .33, anchor.hidden || end.hidden ? .55 : 1];
      mesh.beam(a, midpoint, .052, tint, 5);
      mesh.beam(midpoint, b, .052, tint, 5);
    }
  }

  function paintProps(mesh, effects, now, animations) {
    paintRopes(effects);
    for (const tile of sceneryDestinations) markTile(effects, tile, [.81, .68, .36, .9]);
    let finished = false;
    const screenObjects = [];
    for (const visual of propVisuals.values()) {
      const { object, elevation } = visual;
      if (!propVisibleByRoom(object) || frameVisibility && visibilityAt(object.x, object.y) < 2) continue;
      let shown = object;
      let floor = elevation;
      if (visual.slide) {
        const slide = visual.slide;
        const progress = reducedMotion.matches ? 1 : clamp((now - slide.at) / 340, 0, 1);
        const ease = progress * progress * (3 - 2 * progress);
        if (progress < 1) {
          shown = { ...object, x: mix(slide.x, object.x, ease), y: mix(slide.y, object.y, ease) };
          floor = mix(slide.elevation, elevation, ease);
        } else {
          visual.slide = null;
          finished = true;
        }
      }
      if (visual.start !== null) {
        const progress = reducedMotion.matches ? 1 : clamp((now - visual.start) / 390, 0, 1);
        visual.current = mix(visual.from, Number(Boolean(object.open)), progress * progress * (3 - 2 * progress));
        if (progress >= 1) {
          visual.start = null;
          finished = true;
        }
      }
      if (visual.turn) {
        const t = reducedMotion.matches ? 1 : clamp((now - visual.turn.at) / 350, 0, 1);
        visual.displayAngle = visual.turn.from + visual.turn.delta * t * t * (3 - 2 * t);
        if (t >= 1) { visual.turn = null; finished = true; }
      }
      if (visual.slide || visual.turn || visual.start !== null) {
        animations.active = true;
        propMesh(mesh, shown, { elevation: floor, openness: visual.start === null ? Number(Boolean(object.open)) : visual.current,
          turn: visual.displayAngle });
      }
      const anchor = propAnchor(shown, floor);
      if (visual.burst) {
        const { at, repair } = visual.burst;
        const t = (now - at) / 540;
        if (t >= 1 || reducedMotion.matches) visual.burst = null;
        else {
          animations.active = true;
          for (let i = 0; i < 8; i++) {
            const angle = i * Math.PI / 4;
            const reach = repair ? .52 * (1 - t) : .22 + t * .49;
            const y = repair ? .10 + t * .85 : .10 + Math.sin(t * Math.PI) * .44;
            effects.box(anchor.x + Math.cos(angle) * reach, floor + y, anchor.z + Math.sin(angle) * reach,
              .062, .058, .064, repair ? [.55, .88, .73, 1 - t] : [.77, .63, .43, 1 - t], angle + t);
          }
        }
      }
      const top = project(camera, [anchor.x, anchor.height, anchor.z], width, height);
      const ground = project(camera, [anchor.x, floor + .06, anchor.z], width, height);
      const edge = project(camera, [anchor.x + camera.right[0] * anchor.radius, mix(floor, anchor.height, .42), anchor.z + camera.right[2] * anchor.radius], width, height);
      if (!top || !ground || !edge || ground.x < -60 || ground.x > width + 60 || ground.y < -90 || top.y > height + 36) continue;
      if (propGlow(effects, shown, now, floor, reducedMotion.matches)) animations.active = true;
      const half = Math.max(8, Math.abs(ground.x - edge.x));
      if (editor || propType(object.type)?.interaction || object.canActivate || object.movable || object.attackable || object.mechanism || object.mechanismSteps || object.destroyed) {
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

  function elevationRouteMarks() {
    const tile = hover?.tile;
    const anchor = editor?.anchor;
    if (editor?.tool !== 'elevation-link' || !anchor || !tile) return [];
    const plan = editor.elevationLink === 'remove' ? {
      tiles: [anchor, tile], error: Math.abs(tile.x - anchor.x) + Math.abs(tile.y - anchor.y) !== 1,
    } : planElevationRoute(map, anchor, tile, editor.elevationLink, actors);
    const tint = plan.error ? [.98, .42, .31, .78] : [.65, .83, .51, .82];
    return plan.tiles.map(tile => ({ tile, tint }));
  }

  function tilePreview(mesh, effects) {
    const tile = hover?.tile;
    const tool = editor?.tool;
    const anchor = editor?.anchor;
    if (anchor) markTile(effects, anchor, [.96, .82, .52, .92]);
    for (const point of editor?.preset?.selection ?? []) markTile(effects, point, [.72, .80, 1, .67]);
    if (!tile || (!editor && visibilityAt(tile.x, tile.y) < 2)) return;
    if (tool === 'prop' && editor.objectType) {
      const object = { type: editor.objectType, x: tile.x, y: tile.y, rotation: Math.floor(editor.rotation),
        lightDiagonal: editor.rotation % 1 === .5 };
      if (!propType(object.type)) return;
      const cells = propTiles(object);
      const canPlace = cells.every(({ x, y }) => x >= 0 && y >= 0 && x < map.width && y < map.height
        && (!BLOCKED_TILES.has(tileType(map, x, y)) || (['water', 'pit'].includes(tileType(map, x, y)) && propType(object.type).bridge))
        && !sceneObjects.some(entry => entry.id !== editor.movingId && propType(entry.type).layer === propType(object.type).layer && propCovers(entry, x, y)));
      propMesh(effects, object, { elevation: elevationAt(map, tile.x, tile.y) + propElevation(object, sceneObjects), alpha: canPlace ? .52 : .23 });
      for (const cell of cells) markTile(effects, cell, canPlace ? [.67, .86, .55, .86] : [.99, .38, .25, .86]);
    } else if (tool === 'place' || tool === 'relocate') {
      const cells = spaceTiles({ ...tile, size: editor.creatureSize });
      const clear = cells.every(({ x, y }) => x < map.width && y < map.height && !tileBlocked(x, y) && !actors.some(actor => actor.id !== editor.movingActorId
        && !isAirborne(actor) && actor.hp > 0 && spaceContains(actor, x, y)));
      for (const cell of cells) markTile(effects, cell, clear ? [.65, .83, .51, .85] : [.99, .38, .31, .85]);
    } else if (['paint', 'roof', 'elevation'].includes(tool)) {
      const radius = Math.floor((editor.brushSize ?? 1) / 2);
      const tint = tool === 'roof' ? [.65, .68, 1, .72] : tool === 'elevation' ? [.74, .70, 1, .86] : [.98, .73, .45, .6];
      for (const center of pointer?.cells?.values() ?? [tile]) {
        for (let y = center.y - radius; y <= center.y + radius; y++) {
          for (let x = center.x - radius; x <= center.x + radius; x++) markTile(effects, { x, y }, tint);
        }
      }
    } else if (anchor && ['room', 'corridor', 'cavern'].includes(tool)) {
      const plan = planDungeon(map, anchor, tile, tool, editor.floor, editor.corridorWidth, { roomAt: rooms.roomAt, actors });
      for (const point of plan) markTile(effects, point, point.tile === 'wall' ? [.91, .54, .39, .76] : [.65, .83, .51, .74]);
    } else if (anchor && tool === 'elevation-link') {
      for (const { tile, tint } of elevationRouteMarks()) markTile(effects, tile, tint);
    } else if (editor?.preset?.shape) {
      const fits = tile.x + editor.preset.width <= map.width && tile.y + editor.preset.height <= map.height;
      for (const point of editor.preset.shape) {
        markTile(effects, { x: tile.x + point.x, y: tile.y + point.y }, fits ? [.65, .83, .51, .64] : [.98, .42, .31, .7]);
      }
    } else if (!hover.actor && !hover.object) {
      markTile(mesh, tile, tileBlocked(tile.x, tile.y) ? [.85, .40, .25] : [.91, .77, .49]);
    }
  }

  function areaHighlights() {
    if (traveling) return [];
    if (selectedTargeting) return actors.filter(actor => selectedTargeting.ids.includes(actor.id)).flatMap(actor =>
      spaceTiles(actor).map(tile => ({ ...tile, elevation: actorLevel(map, { ...tile, altitude: actor.altitude }) }))
        .filter(visibleSpellCell).map(tile => ({ tile, tint: [.91, .67, .98, .92] })));
    if (!areaTargeting) return [];
    const { spell, caster, point, result, ids } = areaTargeting;
    const aim = point ?? hover?.tile;
    if (!aim) return [];
    const shape = !point && spell.id !== 'wall-of-fire' && spellFootprint(map, caster, spell, aim);
    const invalid = Boolean(result?.reason || (shape && shape.distance > shape.range) || (!point && !shape && spell.id !== 'wall-of-fire'));
    const tiles = result?.tiles ?? (shape && !invalid ? footprintTiles(map, shape) : []);
    const tint = invalid ? [.97, .41, .29, .8] : point ? [.69, .49, .96, .67] : [.54, .59, .96, .46];
    const marks = (result?.hotTiles ?? []).map(tile => ({ tile, tint: [.99, .49, .21, .57] }));
    marks.push(...tiles.map(tile => ({ tile, tint })));
    marks.push({ tile: aim, tint: invalid ? tint : [.91, .78, .99, .9] });
    for (const actor of actors) {
      if (!ids?.includes(actor.id)) continue;
      const friendly = (actor.kind === 'enemy') === (caster.kind === 'enemy');
      for (const tile of spaceTiles(actor)) {
        marks.push({ tile, tint: friendly ? [1, .67, .36, .91] : [.92, .55, .91, .91] });
      }
    }
    return marks.filter(({ tile }) => visibleSpellCell(tile));
  }

  function groupHighlights() {
    if (!groupRelocation || traveling) return [];
    const { sources, members, partial } = groupRelocation;
    const marks = new Map();
    const highlight = (space, tint) => {
      for (const tile of spaceTiles(space)) {
        if (tile.x < 0 || tile.x >= map.width || tile.y < 0 || tile.y >= map.height) continue;
        marks.set(`${tile.x},${tile.y}`, { tile, tint });
      }
    };
    for (const [index, actor] of sources.entries()) {
      highlight(actor, index === 0 ? [.98, .77, .44, .91] : [.62, .68, .83, .77]);
    }
    for (const member of members ?? []) {
      const blocked = member.blocked || (partial && !member.canMove);
      highlight(member.to, blocked ? [.99, .43, .32, .94] : [.65, .87, .56, .94]);
    }
    return [...marks.values()];
  }

  function paintCoordinates(effects) {
    if (!showCoordinates || traveling) {
      coordinateGuides.hide();
      return [];
    }
    const current = hoverPointer && !pointer ? hitAt(hoverPointer.x, hoverPointer.y) : null;
    const objects = map.objects ?? [];
    const hoveredObject = current?.object && objects.find(object => object.id === current.object);
    const selectedObject = selectedObjectId && objects.find(object => object.id === selectedObjectId);
    const visible = (x, y) => visibilityAt(x, y) >= 2 && !indoorsBlocked(x, y)
      && !['void', 'unseen'].includes(map.tiles[y]?.[x]);
    const focus = [hoveredObject, current?.tile, selectedObject].find(point => point && visible(point.x, point.y));
    coordinateGuides.draw({ map, focus, camera, width, height,
      floorAt: (x, y) => visible(x, y) ? elevationAt(map, x, y) + .03 : 0 });
    if (!focus) return [];
    const marks = [];
    const tint = [.92, .80, .53, .22];
    const mark = (x, y) => {
      if (!visible(x, y)) return;
      if (!graphics) {
        marks.push({ tile: { x, y }, tint });
        return;
      }
      const floor = elevationAt(map, x, y) + .052;
      effects.quad([x, floor, y], [x, floor, y + 1], [x + 1, floor, y + 1], [x + 1, floor, y], tint);
    };
    for (let x = 0; x < map.width; x++) mark(x, focus.y);
    for (let y = 0; y < map.height; y++) if (y !== focus.y) mark(focus.x, y);
    return marks;
  }

  function cropHighlights(effects) {
    const marks = [];
    const cropBounds = editor?.cropBounds;
    if (!cropBounds || traveling) return marks;
    const tint = [1, .35, .24, .68];
    for (let y = 0; y < map.height; y++) {
      const start = y < cropBounds.height ? cropBounds.width : 0;
      for (let x = start; x < map.width; x++) {
        if (!graphics) {
          marks.push({ tile: { x, y }, tint });
          continue;
        }
        const floor = elevationAt(map, x, y) + .08;
        effects.quad([x, floor, y], [x, floor, y + 1], [x + 1, floor, y + 1], [x + 1, floor, y], [...tint.slice(0, 3), .36]);
      }
    }
    return marks;
  }

  function paintFlatArea(context, marks) {
    for (const { tile, tint } of marks) {
      const height = (tile.elevation ?? elevationAt(map, tile.x, tile.y)) + .06;
      const points = [[.06, .06], [.94, .06], [.94, .94], [.06, .94]].map(([dx, dy]) =>
        project(camera, [tile.x + dx, height, tile.y + dy], width, height));
      if (!points.every(Boolean)) continue;
      const rgb = tint.slice(0, 3).map(value => Math.round(value * 255)).join(',');
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      for (const point of points.slice(1)) context.lineTo(point.x, point.y);
      context.closePath();
      context.fillStyle = `rgba(${rgb},${tint[3] * .38})`;
      context.strokeStyle = `rgba(${rgb},${tint[3]})`;
      context.lineWidth = 1;
      context.fill();
      context.stroke();
    }
  }

  function visibleSpellCell(tile) {
    const floor = elevationAt(map, tile.x, tile.y);
    if (tile.elevation >= floor + ROOM_CEILING_HEIGHT) return true;
    return !indoorsBlocked(tile.x, tile.y) && (tile.elevation > floor || visibilityAt(tile.x, tile.y) >= 2);
  }

  function spellMist(mesh, x, height, y, tint, phase) {
    const center = [x + .5, height, y + .5];
    const edge = index => {
      const angle = index * Math.PI / 4;
      const dx = Math.cos(angle) * .5;
      const dy = Math.sin(angle) * .49;
      return [center[0] + dx, height + (dx * phase + dy * (1 - phase)) * .6, center[2] + dy];
    };
    for (let index = 0; index < 8; index++) {
      mesh.fadeTriangle(center, edge(index + 1), edge(index), tint);
    }
  }

  function spellAreaHighlights(mesh, atmosphere, now, animations) {
    const marked = new Set();
    const flat = [];
    for (const area of spellAreas) {
      const fire = area.spellId === 'wall-of-fire';
      const guardians = area.spellId === 'spirit-guardians';
      const obscure = spellObscurement(area.spellId) || fire;
      const dark = area.spellId === 'darkness';
      for (const cell of area.cells) {
        const { x, y, elevation } = cell;
        const key = `${area.spellId}:${x}:${y}:${elevation}:${Boolean(cell.burning)}`;
        if (marked.has(key) || (obscure ? indoorsBlocked(x, y) : !visibleSpellCell(cell))) continue;
        marked.add(key);
        if (fire || guardians) {
          const tint = fire ? [1, .41, .13, .86] : area.damageType === 'necrotic' ? [.69, .40, .89, .78] : [1, .86, .49, .78];
          if (!graphics) {
            flat.push({ tile: cell, tint });
            continue;
          }
          const surface = elevation + .12;
          const variation = ((x * 5 + y * 7) % 8) / 8;
          const animate = !reducedMotion.matches;
          animations.active ||= animate;
          const drift = animate ? Math.sin(now / (fire ? 155 : 470) + variation * 11) * .16 : 0;
          if (fire) {
            atmosphere.fadeTriangle([x + .5, surface + 1.4, y + .5], [x + .04, surface, y + .37],
              [x + .18 + variation * .7, surface + 3.3 + drift, y + .57], [1, .74, .23, .91]);
            atmosphere.fadeTriangle([x + .45, surface + 1.8, y + .53], [x + .95, surface, y + .60],
              [x + .26 + variation * .5, surface + 3.68 - drift, y + .31], tint);
            atmosphere.ring(x + .5, surface, y + .5, .46, .13, tint, 7);
          } else {
            atmosphere.ring(x + .5, surface, y + .5, .41, .022, [...tint.slice(0, 3), .48], 8);
            if ((x + y) % 3 === 0) {
              const height = surface + .58 + variation * .55 + drift;
              atmosphere.fadeTriangle([x + .5, height, y + .5], [x + .15, surface, y + .2],
                [x + .82, height + .45, y + .65], tint);
              spellMist(atmosphere, x, height, y, tint, variation);
            }
          }
          continue;
        }
        if (obscure) {
          const tint = dark ? [.19, .13, .31, .82] : [.71, .83, .85, .54];
          if (!graphics) {
            flat.push({ tile: cell, tint });
            continue;
          }
          // The server sends the observable cells only. Build the mist from
          // those cells so the renderer never reconstructs a hidden sphere.
          const floor = elevation + .14;
          const dim = (x * 7 + y * 13) % 7 / 7;
          const wash = dark ? [.105, .075, .18, .76] : [.54, .66, .69, .24];
          atmosphere.quad([x, floor, y], [x, floor, y + 1], [x + 1, floor, y + 1], [x + 1, floor, y], wash);
          spellMist(atmosphere, x, floor + .29 + dim * .39, y,
            [...tint.slice(0, 3), dark ? .88 : .73], dim);
          if ((x + y) % 2 === 0) {
            spellMist(atmosphere, x, floor + .79 + dim * .38, y,
              [...tint.slice(0, 3), dark ? .63 : .54], 1 - dim);
          }
          continue;
        }
        const web = area.spellId === 'web';
        const tint = area.name ? [...customSpellAreaColor({ kind: 'spell', customSpell: true,
          effectFamily: area.animation, school: area.school }), .76]
          : cell.burning ? [.99, .53, .22, .88] : web ? [.79, .85, .92, .71] : [.66, .72, .36, .82];
        if (!graphics) {
          flat.push({ tile: cell, tint });
          continue;
        }
        const turn = (x * 13 + y * 7) % 9 * .41;
        const floor = elevation + .064;
        if (web) {
          const high = floor + .48;
          mesh.beam([x + .05, floor, y + .11], [x + .95, high, y + .82], .022, tint, 3);
          mesh.beam([x + .11, high, y + .95], [x + .88, floor, y + .05], .019, tint, 3);
          mesh.ring(x + .51, floor + .18, y + .49, .30, .022, tint, 7, .82);
          if (cell.burning) {
            mesh.pillar(x + .46, floor, y + .48, .21, .027, .52, [.98, .35, .13, .86], 5);
            mesh.pillar(x + .61, floor, y + .61, .13, .016, .34, [1, .69, .26, .86], 5);
          }
          continue;
        }
        if (area.name) {
          const wash = [...tint.slice(0, 3), .26];
          mesh.quad([x, floor, y], [x, floor, y + 1], [x + 1, floor, y + 1], [x + 1, floor, y], wash);
          mesh.ring(x + .5, floor + .012, y + .5, .32, .017, tint, 6);
          mesh.ring(x + .5, floor + .013, y + .5, .12, .012, tint, 6);
          continue;
        }
        mesh.quad([x, floor, y], [x, floor, y + 1], [x + 1, floor, y + 1], [x + 1, floor, y], [.46, .44, .18, .58]);
        mesh.pillar(x + .49, floor + .002, y + .50, .49, .47, .004, [.34, .38, .16, .68], 9, turn, .77);
        mesh.box(x + .52, floor + .009, y + .45, .51, .003, .033, [.91, .86, .46, .70], turn);
        mesh.box(x + .57, floor + .009, y + .52, .37, .003, .020, [.74, .83, .52, .67], turn);
      }
    }
    return flat;
  }

  function previewRoute() {
    let preview;
    if (!movementPreview.enabled || !hoverPointer || pointer || document.querySelector('dialog[open]')) {
      movementPreview.clear();
    } else {
      const bounds = element.getBoundingClientRect();
      const cursor = { x: hoverPointer.x - bounds.left, y: hoverPointer.y - bounds.top, width, height };
      const target = hitAt(hoverPointer.x, hoverPointer.y);
      const overBoard = cursor.x >= 0 && cursor.y >= 0 && cursor.x < width && cursor.y < height;
      const { tile } = target;
      const onTile = overBoard && tile && (planningMovement || !target.actor && !target.object) && !indoorsBlocked(tile.x, tile.y);
      preview = movementPreview.track(onTile ? tile : null, cursor);
    }
    preview ??= movementPlan;
    if (!preview?.path?.length) return;
    const actor = actors.find(entry => entry.id === controlledId);
    if (!actor) return;
    const points = [actor, ...preview.path].map(tile => tileCenter({ ...tile, size: actor.size }, actorLevel(map, tile) + .10));
    const pins = movementPlan?.segments?.flatMap(({ step }) => points[step] ? [points[step]] : []) ?? [];
    const tone = movementTone(preview);
    const tint = tone === 'over' ? [.94, .51, .38, .90] : tone === 'ready' ? [.61, .88, .78, .91] : [.94, .78, .50, .91];
    return { points, pins, tint, airborne: preview.flying, destination: { ...preview.path.at(-1), size: actor.size } };
  }

  function paintRoute(route, effects) {
    const { points, tint, airborne, destination } = route;
    for (let i = 1; i < points.length; i++) {
      const from = points[i - 1], to = points[i];
      const at = fraction => from.map((value, axis) => mix(value, to[axis], fraction));
      effects.beam(at(.12), at(.88), .022, tint, 4);
      effects.ring(...to, .085, .085, tint, 12);
    }
    for (const pin of route.pins) {
      effects.ring(...pin, .28, .035, [1, .79, .42, .98], 20);
      effects.beam(pin, [pin[0], pin[1] + .34, pin[2]], .039, [1, .79, .42, .98], 5);
    }
    if (airborne) effects.ring(...points.at(-1), .24, .033, tint, 20);
    else for (const tile of spaceTiles(destination)) markTile(effects, tile, tint);
  }

  function reachableEdges() {
    if (!movementRange?.tiles?.length) return [];
    if (rangeEdges?.movementRange !== movementRange || rangeEdges.map !== map || rangeEdges.uncovered !== uncovered) {
      const visible = movementRange.tiles.filter(tile => visibilityAt(tile.x, tile.y) >= 2
        && (movementRange.flying || !indoorsBlocked(tile.x, tile.y)));
      const edges = movementBoundary(visible, tile => actorLevel(map, tile)).map(({ from, to, level }) =>
        [[from[0], level + .075, from[1]], [to[0], level + .075, to[1]]]);
      rangeEdges = { movementRange, map, uncovered, edges };
    }
    return rangeEdges.edges;
  }

  function paint(now) {
    frame = undefined;
    const animations = { active: false };
    syncTravel(now, false);
    if (traveling) animations.active = true;
    for (const visual of pose.values()) {
      // Start the shove's movement and its contact clock from the same paint,
      // even when the snapshot arrived in between slow animation frames.
      if (visual.shoveMove) {
        if (!reducedMotion.matches && visual.shoveMove === visual.lastMoveId && now - visual.time < 1200) {
          visual.time = now + MANOEUVRE_CONTACT;
        }
        delete visual.shoveMove;
      }
      if (advancePose(visual, now)) animations.active = true;
    }

    const trail = authoritativeMap.lightTrail;
    const wearer = pose.get(controlledId);
    if (!traveling && trail?.moveId && wearer?.lastMoveId === trail.moveId && wearer.moving) {
      if (!litTrailMap) {
        const tiles = authoritativeMap.tiles.map(row => [...row]);
        const visibility = authoritativeMap.visibility.map(row => [...row]);
        const elevations = { ...authoritativeMap.elevations };
        for (const [key, [tile, elevation]] of Object.entries(trail.terrain)) {
          const [x, y] = key.split(',').map(Number);
          if (visibility[y]?.[x] !== 0) continue;
          tiles[y][x] = tile;
          visibility[y][x] = 1;
          if (elevation) elevations[key] = elevation;
        }
        litTrailMap = { ...authoritativeMap, tiles, visibility, elevations };
      }
      if (map !== litTrailMap) {
        map = litTrailMap;
        updateTerrain();
        updateArchitecture();
      }
    } else if (litTrailMap && map === litTrailMap) {
      map = authoritativeMap;
      litTrailMap = undefined;
      updateTerrain();
      updateArchitecture();
    }
    updateCarriedLights();
    syncRoofs();
    const observer = actors.find(actor => actor.id === controlledId);
    syncRoomProps(wearer, observer);
    const activeCombat = combatTimeline.frame(now, pose, reducedMotion.matches);
    animations.active ||= activeCombat.active;
    panOverhead(now);
    camera = cameraForFrame(animations, now);
    pingMarkers.paint(camera, map, width, height);
    if (onAudioListener) updateAudioListener(now);
    move(now);
    const mesh = new Mesh();
    const effects = new Mesh();
    const flyers = new Mesh();
    const aerialEffects = new Mesh();
    const spellMarks = traveling ? [] : spellAreaHighlights(effects, aerialEffects, now, animations);
    if (traveling) {
      objectHits = [];
      objectLabel.hidden = true;
    } else {
      paintProps(mesh, effects, now, animations);
      if (!areaTargeting) tilePreview(mesh, effects);
      if (journalTile && visibilityAt(journalTile.x, journalTile.y) > 0) {
        markTile(effects, journalTile, [.99, .76, .41]);
      }
    }
    const anchors = new Map();
    const seen = [];
    const walkingSight = wearer?.moving && !director && !map.visibility && !traveling
      && !reducedMotion.matches && observer && !isAirborne(observer);
    const throughOpening = (actor, position) => throughBuilding(
      { x: wearer.x, z: wearer.z, size: observer.size },
      { x: position.x, z: position.z, size: actor.size });
    for (const [id, entry] of departingParty) {
      if (walkingSight && throughOpening(entry.actor, entry.position)) continue;
      actorLabels.get(id)?.wrapper.remove();
      actorLabels.delete(id);
      departingParty.delete(id);
    }
    visiblePartyThisFrame = new Set();
    const figures = actors.map(actor => ({ actor, position: pose.get(actor.id) }));
    const displayed = [...figures, ...departingParty.values()].map(({ actor, position }) => {
      const visual = displayedPose(map, position, { actor, now, reducedMotion: reducedMotion.matches });
      const anchorOffset = (gridWidth(actor) - 1) / 2;
      const cells = spaceTiles({ ...actor, x: Math.floor(visual.x - anchorOffset), y: Math.floor(visual.z - anchorOffset) });
      const aboveRoom = visual.airborne && visual.floor >= visual.groundFloor + ROOM_CEILING_HEIGHT;
      const party = !director && actor.kind === 'player' && actor.id !== controlledId;
      const allowedCells = cells.filter(({ x, y }) => visual.airborne || visibilityAt(x, y) >= 2 || actor.id === controlledId);
      const behindRoof = !aboveRoom && allowedCells.length > 0 && allowedCells.every(({ x, y }) => indoorsBlocked(x, y));
      const visible = allowedCells.length > 0 && (party || !behindRoof)
        && (!party || !walkingSight || visual.airborne || throughOpening(actor, position));
      if (visible && party) visiblePartyThisFrame.add(actor.id);
      return { actor, position, visual, visible };
    });
    const visualCues = tableVisuals.frame(now);
    const emerging = new Map(visualCues.filter(cue => cue.cue === 'mimic').map(cue => [cue.targetId, cue]));
    const displayedById = new Map(displayed.map(entry => [entry.actor.id, entry]));
    const manoeuvres = manoeuvreTimeline.frame(displayedById, now, reducedMotion.matches);
    const grapples = poseGrapples(displayedById, manoeuvres, now, reducedMotion.matches);
    animations.active ||= manoeuvres.active || grapples.active;
    const tavern = new Map();
    const stages = [];
    const tavernScenes = traveling || combat ? [] : tavernTimeline.frame(now + serverClockOffset, reducedMotion.matches);
    if (tavernScenes.length) {
      for (const scene of tavernScenes) {
        const stage = tavernBlocking(scene, displayedById);
        if (!stage || stage.pair.some(({actor}) => !actor.seatedAt)) continue;
        const table = sceneObjects.find(object => ['table','round-table','banquet-table'].includes(object.type)
          && !object.hidden && !object.destroyed && stage.pair.every(({actor,visual}) => propTiles(object).some(tile =>
            Math.max(...spaceGap(actor,tile),Math.abs(visual.floor-elevationAt(map,tile.x,tile.y)))<=1)));
        if (!table) continue;
        const { x, z } = stage.basis;
        const surface = propTiles(table).toSorted((a,b) => Math.hypot(a.x+.5-x,a.y+.5-z)-Math.hypot(b.x+.5-x,b.y+.5-z))
          .find(tile => !indoorsBlocked(tile.x,tile.y) && visibilityAt(tile.x,tile.y)>=2);
        if (!surface) continue;
        if (['dice','cards'].includes(stage.game.type)) Object.assign(stage.basis,{
          x:surface.x+.5, z:surface.y+.5, y:elevationAt(map,table.x,table.y)+propType(table.type).surface+.023,
        });
        stages.push(stage);
        for (const cue of stage.performances) tavern.set(cue.actorId, cue);
        animations.active ||= scene.active;
      }
    }
    for (const { actor, position, visual, visible } of displayed) {
      const { airborne } = visual;
      if (airborne && actor.hp !== 0 && !reducedMotion.matches) animations.active = true;
      if (!visible) {
        const label = actorLabels.get(actor.id);
        if (label) {
          label.wrapper.hidden = true;
          label.wrapper.style.display = 'none';
        }
        continue;
      }
      const highlighted = actor.id === hover?.actor;
      const status = defeatState(actor);
      const reaction = activeCombat.reactions.get(actor.id);
      const defeat = defeatPose(position, status, now, reducedMotion.matches, reaction?.beforeDefeat);
      animations.active ||= defeat.active;
      const attack = status ? null : activeCombat.attacks.get(actor.id);
      const activity = status ? null : tavern.get(actor.id);
      const carryId = carryWeaponId(actor);
      const carry = weaponCarryBlend(position, carryId, actor.weaponSheathed === true, now, {
        reducedMotion: reducedMotion.matches, attacking: drawsWeapon(attack),
      });
      animations.active ||= carry.active;
      const drink = status ? null : activity?.drink ?? activeCombat.drinks.get(actor.id);
      const meal = !traveling && !visual.climb && actor.hp !== 0 ? activeCombat.meals.get(actor.id) : null;
      const manoeuvre = status ? null : grapples.poses.get(actor.id);
      const ready = tableVisualEffects && actor.readied && !visual.moving && !status && !actor.seatedAt && !visual.climb;
      const readyPose = ready ? { gesture: { strength: .72, crouch: .13, bend: .12,
        left: [-.30, .88, -.18] }, label: 'Ready' } : null;
      const manoeuvrePose = attack || drink || meal || activity ? { prone: manoeuvre?.prone } : manoeuvre ?? readyPose;
      if (attack?.yaw != null && !visual.moving) visual.yaw = attack.yaw;
      const furniture = actor.seatedAt && propVisuals.get(actor.seatedAt);
      const seated = furniture && !status && !actor.lyingDown ? furniture.object : null;
      position.seatBlend ??= seated ? 1 : 0;
      if (seated) {
        position.seatHeight = propType(seated.type)?.seatHeight ?? .37;
        position.seatYaw = (seated.rotation ?? 0) * Math.PI / 2;
      }
      const goal = Number(Boolean(seated && !visual.moving));
      position.seatBlend = reducedMotion.matches ? goal : mix(position.seatBlend, goal, .22);
      if (Math.abs(position.seatBlend - goal) > .012) animations.active = true;
      const bedding = furniture && actor.lyingDown && propType(furniture.object.type)?.sleepSurface;
      let sleepSurface;
      if (bedding && !visual.moving && !traveling && actor.hp !== 0) {
        const { x, z } = propAnchor(furniture.object);
        sleepSurface = {
          x, z, y: furniture.elevation + bedding.height, length: bedding.length,
          yaw: ((furniture.object.rotation ?? 0) + (bedding.reverse ? 2 : 0)) * Math.PI / 2,
        };
      }
      const sleeping = sleepingPose(position, sleepSurface, now, reducedMotion.matches);
      animations.active ||= sleeping.active;
      const sleep = status || attack || drink || activity || manoeuvrePose?.gesture || reaction?.shock ? null : sleeping.sleep;
      const event = !sleep && !traveling && !visual.moving && !attack && !drink && !meal && !manoeuvrePose?.gesture
        && !reaction?.shock && actor.hp !== 0 ? actor.emote : null;
      const poseForEmote = event && emotePose(event.id, now + serverClockOffset - event.startedAt, reducedMotion.matches);
      if (poseForEmote) animations.active = true;
      const floor = visual.floor;
      if (visual.swimming && !traveling) {
        const span = spaceWidth(actor);
        const wave = reducedMotion.matches ? 0 : Math.sin(now / 240 + visual.phase) * .045;
        if (visual.moving) animations.active = true;
        effects.ring(visual.x, visual.groundFloor + .035, visual.z, span * (.43 + wave), .018,
          [.58, .86, .89, .52], 12, .74);
        if (visual.moving && !reducedMotion.matches) {
          effects.ring(visual.x, visual.groundFloor + .042, visual.z, span * (.55 - wave), .011,
            [.66, .92, .94, .36], 14, .71);
        }
      }
      const emergence = emerging.get(actor.id);
      const reveal = emergence && !reducedMotion.matches ? Math.min(1, emergence.age * 3.8) : 1;
      if (reveal < 1) {
        propMesh(mesh, { type: emergence.disguise, x: actor.x, y: actor.y }, { elevation: floor, alpha: 1 - reveal });
      }
      const heightScale = miniatureHeight(actor.miniature) * sizeModelScale(actor.size);
      if (tableVisualEffects && !status && (actor.rage || actor.raging)) {
        const aura = .42 + spaceWidth(actor) * .10;
        (airborne ? aerialEffects : effects).ring(visual.x, floor + .076, visual.z, aura, .028, [1, .33, .18, .62], 24);
      }
      const modelPose = defeat.amount > .95 ? { ...visual, gait: 0, moving: false, airborne: false, now: 0 } : visual;
      const prone = Math.max(defeat.amount, manoeuvre?.prone ?? 0);
      const model = graphics ? actorMesh(airborne ? flyers : mesh, actor, modelPose, {
        selected: selectedId === actor.id, hovering: highlighted,
        active: combat?.activeId === actor.id, controlled: !spectator && controlledId === actor.id, defeat, reveal,
        reducedMotion: reducedMotion.matches, action: attack, drink, meal: activity ? null : meal, reaction,
        emote: manoeuvrePose?.gesture ?? activity?.gesture ?? poseForEmote,
        manoeuvre: manoeuvrePose, sleep, tavern: activity, weaponCarry: status ? 0 : carry.blend,
        seat: position.seatBlend > .012 ? { blend: position.seatBlend, height: position.seatHeight, yaw: visual.moving ? visual.yaw : position.seatYaw } : null,
      }) : { height: mix(mix(1.1, .35, prone) * heightScale, (sleep?.y ?? floor) - floor + .3, sleep?.blend ?? 0),
        radius: gridWidth(actor) * .37 };
      const modelCenter = model.center ?? [visual.x, floor + .63 * heightScale, visual.z];
      anchors.set(actor.id, { ...model, center: modelCenter, ground: model.ground ?? [visual.x, floor + .05, visual.z] });
      const feet = project(camera, [visual.x, floor + .10, visual.z], width, height);
      const modelTop = project(camera, model.top ?? [visual.x, floor + model.height, visual.z], width, height);
      const radius = model.radius ?? .40;
      const edge = project(camera, [
        modelCenter[0] + radius * camera.right[0], modelCenter[1], modelCenter[2] + radius * camera.right[2],
      ], width, height);
      const center = project(camera, modelCenter, width, height);
      const onScreen = feet && modelTop && center && edge && feet.x > -25 && feet.x < width + 25 && feet.y > -25 && modelTop.y < height + 20;
      const label = actorLabels.get(actor.id) ?? actorLabel(labels, actor);
      actorLabels.set(actor.id, label);
      label.wrapper.hidden = !onScreen;
      label.wrapper.style.display = onScreen ? 'grid' : 'none';
      if (!onScreen) continue;
      const emote = poseForEmote && emoteById(event.id);
      label.wrapper.dataset.defeat = status ?? '';
      const conditions = (actor.conditions ?? []).filter(value => !['invisible', 'prone', 'grappled', 'unconscious'].includes(value));
      const ongoing = [actor.rage || actor.raging ? 'Raging' : '', ...conditions].filter(Boolean).join(' · ');
      const gesture = status === 'dead' ? 'Dead' : status === 'downed' ? 'Unconscious' : manoeuvrePose?.label || activity?.label || ongoing || (meal ? 'Eating' : sleepSurface && sleep?.blend >= .9 ? 'Sleeping' : emote ? `${emote.icon} ${emote.label}` : '');
      if (label.gesture.textContent !== gesture) {
        label.gesture.textContent = gesture;
        label.gesture.hidden = !gesture;
        label.width = undefined;
      }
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
        id: actor.id, actor, center, feet, modelTop, label, airborne, gait: visual.gait, phase: visual.phase,
        drink, meal, sleep, prone, weaponCarry: status ? 0 : carry.blend, visual,
        left: Math.min(modelTop.x, feet.x) - horizontal,
        right: Math.max(modelTop.x, feet.x) + horizontal,
        top: Math.min(modelTop.y - 18, feet.y - 12),
        bottom: Math.max(feet.y + 6, modelTop.y + 12),
        depth: feet.depth,
      });
    }
    if (graphics) for (const stage of stages) drawTavernProps(effects, stage, anchors);
    if (graphics) drawManoeuvreCues(effects, manoeuvres.sparks, anchors);
    seen.sort((first, second) => first.depth - second.depth);
    const placed = [];
    for (const { label, modelTop } of seen) {
      label.width ??= label.wrapper.offsetWidth;
      const height = label.wrapper.offsetHeight;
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
    hitBoxes = seen.filter(entry => !departingParty.has(entry.id));
    const coordinateMarks = paintCoordinates(effects);
    const partySpawn = showPartySpawn && !traveling && map.spawn;
    const spawnTint = [.30, .99, .76, .95];
    if (graphics && partySpawn) {
      const { x, y } = partySpawn;
      const floor = elevationAt(map, x, y);
      const corners = inset => [[x + inset, floor + .056, y + inset], [x + inset, floor + .056, y + 1 - inset],
        [x + 1 - inset, floor + .056, y + 1 - inset], [x + 1 - inset, floor + .056, y + inset]];
      effects.quad(...corners(.055), [...spawnTint.slice(0, 3), .28]);
      markTile(effects, partySpawn, spawnTint);
    }
    const marks = groupRelocation ? groupHighlights() : areaHighlights();
    for (const tile of environmentCells) marks.push({ tile, tint: [.99, .63, .30, .76] });
    if (graphics) for (const { tile, tint } of marks) markTile(effects, tile, tint);
    const cropMarks = cropHighlights(effects);
    const range = reachableEdges();
    const rangeMesh = movementRange?.flying ? aerialEffects : effects;
    if (graphics) for (const [from, to] of range) rangeMesh.beam(from, to, .035, [.38, .91, .84, .86], 4);
    const route = previewRoute();
    if (route && graphics) paintRoute(route, route.airborne ? aerialEffects : effects);
    const atTile = tile => {
      if (!tile) return null;
      const floor = actorLevel(map, tile);
      return { center: tileCenter(tile, floor + .63), ground: tileCenter(tile, floor + .05) };
    };
    for (const clip of activeCombat.frames) {
      const { event, elapsed, releaseAt, impactAt, blade } = clip;
      const obscured = point => point && !isAirborne(point)
        && spaceTiles(point).every(({ x, y }) => indoorsBlocked(x, y) || visibilityAt(x, y) < 2);
      if (obscured(event.from) || obscured(event.to)) continue;
      if (event.kind === 'environment') {
        drawEnvironmentalImpact(effects, clip, elevationAt(map, event.to.x, event.to.y), reducedMotion.matches);
        const strength = reducedMotion.matches ? .5 : 1 - (elapsed - impactAt) / 500;
        if (elapsed >= impactAt && strength > 0) {
          for (const tile of event.cells) if (!obscured(tile)) markTile(effects, tile, [1, .66, .30, strength * .62]);
        }
        continue;
      }
      const source = anchors.get(event.actorId) ?? atTile(event.from);
      let target = anchors.get(event.targetId) ?? atTile(event.to);
      if (event.bearing && event.cells?.length) {
        const along = tile => (tile.x - event.from.x) * event.bearing.x + (tile.y - event.from.y) * event.bearing.y;
        const last = event.cells.filter(tile => !obscured(tile)).reduce((far, tile) => !far || along(tile) > along(far) ? tile : far, null);
        if (last) target = atTile(last);
      }
      if (event.cells?.length && (event.bearing || event.customSpell)) {
        const strength = reducedMotion.matches ? .43 : Math.max(0, 1 - (elapsed - impactAt) / 425);
        if (elapsed >= impactAt && strength > 0) {
          const palette = { fire: [1, .49, .24], cold: [.5, .85, 1], thunder: [.78, .58, 1], lightning: [.66, .77, 1] };
          const color = event.customSpell ? customSpellAreaColor(event) : palette[event.damageType] ?? [.76, .63, 1];
          const tint = [...color, strength * .55];
          for (const tile of event.cells) if (!obscured(tile)) markTile(effects, tile, tint);
        }
      }
      if (clip.takeSneak() && tableVisualEffects && anchors.has(event.actorId) && anchors.has(event.targetId)) {
        tableVisuals.update([{ id: event.id + ':sneak', cue: 'sneak', actorId: event.actorId, targetId: event.targetId }], now);
        animations.active = true;
      }
      if (source && elapsed >= releaseAt) {
        clip.rememberLaunch(event.style === 'ray' ? source.head ?? source.center
          : event.kind === 'spell' ? source.tip ?? source.center : source.hand ?? source.center);
        if (source.grip && source.tip && elapsed <= impactAt + 84 && blade.at(-1)?.elapsed !== elapsed) {
          blade.push({ grip: source.grip, tip: source.tip, elapsed });
        }
      }
      while (blade.length && elapsed - blade[0].elapsed > 227) blade.shift();
      const impactMesh = isAirborne(event.from) || isAirborne(event.to) ? aerialEffects : effects;
      if (clip.takeCritical() && criticalEffects && target && !document.hidden) {
        const point = project(camera, target.center, width, height);
        if (point && point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height) {
          criticalImpact = { id: event.targetId, target, startedAt: now };
          onCritical?.();
        }
      }
      if (!clip.criticalOnly) {
        const visualClip = !criticalEffects && event.critical ? { ...clip, event: { ...event, critical: false } } : clip;
        drawCombatEffect(impactMesh, visualClip, source, target, reducedMotion.matches);
      }
    }
    const liveCues = new Set();
    for (const cue of visualCues) {
      if (cue.actorId && (!anchors.has(cue.actorId) || !anchors.has(cue.targetId))) continue;
      const fixture = cue.propId && propVisuals.get(cue.propId);
      const object = fixture?.object;
      if (cue.propId && (!object || !propVisibleByRoom(object) || visibilityAt(object.x, object.y) < 2)) continue;
      const propPoint = object && propAnchor(object, fixture.elevation);
      const target = anchors.get(cue.targetId);
      const origin = propPoint ? [propPoint.x, fixture.elevation, propPoint.z] : target?.ground;
      if (!origin) continue;
      const position = project(camera, [origin[0], target?.top?.[1] ?? origin[1] + .9, origin[2]], width, height);
      if (!position || position.x < 0 || position.x > width || position.y < 0 || position.y > height) continue;
      animations.active = true;
      drawTableCue(aerialEffects, origin, cue, reducedMotion.matches);
      let label = cueLabels.get(cue.id);
      if (!label) {
        label = document.createElement('div');
        label.className = 'world-critical-label table-visual-label';
        label.textContent = cue.label;
        labels.append(label);
        cueLabels.set(cue.id, label);
      }
      liveCues.add(cue.id);
      label.style.left = `${clamp(position.x, 95, Math.max(95, width - 95))}px`;
      label.style.top = `${Math.max(26, position.y - 67 - 24 * (liveCues.size - 1))}px`;
    }
    for (const [id, label] of cueLabels) {
      if (!liveCues.has(id)) { label.remove(); cueLabels.delete(id); }
    }
    if (criticalImpact && now - criticalImpact.startedAt >= 900) criticalImpact = undefined;
    const criticalTarget = criticalImpact && (criticalImpact.id ? anchors.get(criticalImpact.id) : criticalImpact.target);
    const criticalPoint = criticalTarget && project(camera, criticalTarget.center, width, height);
    criticalLabel.hidden = !criticalPoint;
    if (criticalPoint) {
      animations.active = true;
      criticalLabel.style.left = `${clamp(criticalPoint.x, 64, Math.max(64, width - 64))}px`;
      criticalLabel.style.top = `${Math.max(34, criticalPoint.y - 52)}px`;
      if (!reducedMotion.matches) {
        const age = (now - criticalImpact.startedAt) / 460;
        if (age < 1) aerialEffects.ring(...criticalTarget.center, .24 + age * .72, .035, [1, .72, .27, (1 - age) * .92], 24);
      }
    }
    if (graphics) {
      graphics.paint(camera, mesh, flyers, effects, aerialEffects, mode === 'overhead' && !traveling, routeShift, traveling, travelSight);
    } else if (context2d) {
      context2d.setTransform(ratio, 0, 0, ratio, 0, 0);
      context2d.clearRect(0, 0, width, height);
      const scene = scenery ?? map;
      const shift = scenery ? routeShift - TRAVEL_PADDING : 0;
      fallbackTerrain(context2d, camera, frameVisibility ? { ...scene, visibility: frameVisibility } : scene,
        width, height, mode === 'overhead' && !traveling, atlas, shift, map.height, travelSight);
      paintFlatArea(context2d, [...coordinateMarks, ...spellMarks, ...marks, ...(partySpawn ? [{ tile: partySpawn, tint: spawnTint }] : [])]);
      if (range.length) {
        context2d.save();
        context2d.strokeStyle = '#69dfd4';
        context2d.lineWidth = 2;
        context2d.beginPath();
        for (const edge of range) {
          const [from, to] = edge.map(point => project(camera, point, width, height));
          if (!from || !to) continue;
          context2d.moveTo(from.x, from.y);
          context2d.lineTo(to.x, to.y);
        }
        context2d.stroke();
        context2d.restore();
      }
      if (route) {
        const screen = route.points.map(point => project(camera, point, width, height));
        if (screen.every(Boolean)) {
          const last = screen.at(-1);
          context2d.save();
          context2d.strokeStyle = `rgb(${route.tint.slice(0, 3).map(value => Math.round(255 * value)).join(',')})`;
          context2d.lineWidth = 2;
          context2d.setLineDash([3, 4]);
          context2d.beginPath();
          context2d.moveTo(screen[0].x, screen[0].y);
          for (const point of screen.slice(1)) context2d.lineTo(point.x, point.y);
          context2d.stroke();
          context2d.setLineDash([]);
          context2d.beginPath();
          context2d.arc(last.x, last.y, 5, 0, 2 * Math.PI);
          context2d.stroke();
          context2d.strokeStyle = '#ffc96e';
          for (const pin of route.pins) {
            const point = project(camera, pin, width, height);
            if (!point) continue;
            context2d.beginPath();
            context2d.arc(point.x, point.y, 6, 0, 2 * Math.PI);
            context2d.stroke();
          }
          context2d.restore();
        }
      }
      paintFlatArea(context2d, [...cropMarks, ...elevationRouteMarks()]);
      for (const object of sceneObjects) {
        if (!propVisibleByRoom(object)) continue;
        const anchor = propAnchor(object, elevationAt(scene, object.x, object.y));
        const z = anchor.z + shift;
        if (z < 0 || z > map.height) continue;
        const point = project(camera, [anchor.x, anchor.height, z], width, height);
        if (!point) continue;
        if (travelSight) {
          const index = (object.y * scene.width + object.x) * 3;
          context2d.globalAlpha = 1 - (travelSight.levels[index + 1] === 0 ? travelSight.reveal : 0)
            - (travelSight.levels[index + 2] === 0 ? travelSight.conceal : 0);
        }
        const color = propType(object.type)?.color ?? '#ad885c';
        context2d.fillStyle = color;
        context2d.fillRect(point.x - 5, point.y - 5, 10, 10);
        context2d.strokeStyle = '#1e2520';
        context2d.strokeRect(point.x - 5, point.y - 5, 10, 10);
      }
      context2d.globalAlpha = 1;
      for (const entry of [...seen].reverse()) {
        const { x, y } = entry.feet;
        const gait = traveling || entry.visual.swimming ? entry.gait : 0;
        const step = Math.sin(entry.phase) * gait * 2.5;
        const crest = y - 4 - Math.abs(step) * .48;
        const armored = entry.actor.armorId && entry.actor.armorId !== 'unarmored';
        context2d.save();
        if (entry.visual.swimming) {
          context2d.strokeStyle = '#a5d5d8';
          context2d.beginPath();
          context2d.ellipse(x, y - 1, 8 + Math.abs(step), 3, 0, 0, Math.PI * 2);
          context2d.stroke();
        }
        const space = spaceWidth(entry.actor);
        if (space !== 1) {
          const inset = space / 2 - .035;
          const { x: cx, z, groundFloor } = entry.visual;
          const outline = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dz]) =>
            project(camera, [cx + dx * inset, groundFloor + .062, z + dz * inset], width, height));
          if (outline.every(Boolean)) {
            context2d.beginPath();
            context2d.moveTo(outline[0].x, outline[0].y);
            for (const point of outline.slice(1)) context2d.lineTo(point.x, point.y);
            context2d.closePath();
            context2d.strokeStyle = entry.actor.color ?? '#bcaa80';
            context2d.stroke();
          }
        }
        if (entry.sleep) {
          const { blend, length, yaw, x: cx, y: surface, z } = entry.sleep;
          const end = (sign) => project(camera, [
            cx - sign * Math.sin(yaw) * length * .4, surface + .17, z + sign * Math.cos(yaw) * length * .4,
          ], width, height);
          const head = end(1), feet = end(-1);
          if (head && feet) {
            context2d.beginPath();
            context2d.lineCap = 'round';
            context2d.lineWidth = 10;
            context2d.strokeStyle = entry.actor.color || '#e0c187';
            context2d.moveTo(mix(x, feet.x, blend), mix(crest, feet.y, blend));
            context2d.lineTo(mix(x, head.x, blend), mix(crest, head.y, blend));
            context2d.stroke();
            context2d.restore();
            continue;
          }
        }
        if (gait > 0) {
          context2d.fillStyle = '#343028';
          context2d.fillRect(x - 4, y + step, 2, 4);
          context2d.fillRect(x + 2, y - step, 2, 4);
        }
        context2d.beginPath();
        const marker = 6 * Math.sqrt(space);
        context2d.ellipse(x, mix(crest, y, entry.prone), marker * (1 + entry.prone * .45),
          marker * (1 - entry.prone * .48), 0, 0, 2 * Math.PI);
        context2d.fillStyle = entry.actor.color || '#e0c187';
        context2d.strokeStyle = armored ? '#abb8b2' : '#1d231a';
        context2d.lineWidth = armored ? 2 : 1;
        context2d.fill();
        context2d.stroke();
        if (entry.actor.shieldId) {
          context2d.beginPath();
          context2d.moveTo(x - 10, crest - 3);
          context2d.lineTo(x - 4, crest - 3);
          context2d.lineTo(x - 4, crest + 2);
          context2d.lineTo(x - 7, crest + 5);
          context2d.lineTo(x - 10, crest + 2);
          context2d.closePath();
          context2d.fillStyle = '#b89659';
          context2d.fill();
        }
        if (entry.weaponCarry > 0 && entry.actor.hp !== 0) {
          context2d.beginPath();
          context2d.strokeStyle = '#a88a5d';
          context2d.lineWidth = 2;
          context2d.moveTo(x + 7, crest + 4);
          context2d.lineTo(x + mix(10, -6, entry.weaponCarry), crest + mix(8, -3, entry.weaponCarry));
          context2d.stroke();
        }
        if (entry.drink && entry.actor.hp !== 0) {
          const { lift, tilt } = entry.drink;
          context2d.translate(x + mix(9, 5, lift), crest + mix(4, 0, lift));
          context2d.rotate(-tilt);
          context2d.fillStyle = '#815632';
          context2d.strokeStyle = '#c3a469';
          context2d.lineWidth = 1.5;
          if (entry.drink.vessel === 'waterskin') {
            context2d.beginPath();
            context2d.ellipse(0, 0, 4.5, 5, 0, 0, Math.PI * 2);
            context2d.fill();
            context2d.stroke();
            context2d.fillRect(-1.5, -7, 3, 3);
          } else {
            context2d.fillRect(-3, -6, 7, 8);
            context2d.strokeRect(-3, -6, 7, 8);
            context2d.strokeRect(4, -4, 3, 4);
          }
        } else if (entry.meal?.portion) {
          const { lift, portion, food } = entry.meal;
          const left = x + mix(8, 3, lift);
          const top = crest + mix(4, -2, lift);
          context2d.fillStyle = food === 'platter' ? '#9f542c' : '#d8a755';
          context2d.fillRect(left, top, 7 * portion, 5);
          context2d.strokeStyle = '#473629';
          context2d.strokeRect(left, top, 7 * portion, 5);
        }
        context2d.restore();
      }
      const projectedRoofs = roofs.faces.filter(({ points }) => !map.visibility || visibilityAt(
        Math.floor(points.reduce((sum, point) => sum + point[0], 0) / points.length),
        Math.floor(points.reduce((sum, point) => sum + point[2], 0) / points.length)) >= 2).map(({ points, tint }) => ({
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
    if (!camera || traveling) return {};
    const bounds = element.getBoundingClientRect();
    const x = clientX - bounds.left;
    const y = clientY - bounds.top;
    const eligibleActors = hitBoxes.filter(entry => allowSelfTarget || entry.id !== controlledId);
    const labelHit = eligibleActors.find(entry => {
      const bounds = actorLabels.get(entry.id)?.wrapper.getBoundingClientRect();
      return bounds && clientX >= bounds.left && clientX <= bounds.right && clientY >= bounds.top && clientY <= bounds.bottom;
    });
    const bodyHit = eligibleActors.find(entry => actorLabels.has(entry.id) && x >= entry.left && x <= entry.right && y >= entry.top && y <= entry.bottom);
    const object = objectHits.find(entry => x >= entry.left && x <= entry.right && y >= entry.topEdge && y <= entry.bottom);
    let tile;
    for (const level of levels) {
      const candidate = groundAt(camera, x, y, width, height, level);
      if (!candidate || candidate.x < 0 || candidate.y < 0 || candidate.x >= map.width || candidate.y >= map.height
        || elevationAt(map, candidate.x, candidate.y) !== level) continue;
      tile = candidate;
      break;
    }
    const footprintHit = tile && eligibleActors.find(entry => !entry.airborne && gridWidth(entry.actor) > 1
      && spaceContains(entry.actor, tile.x, tile.y));
    const hitBox = labelHit ?? footprintHit ?? bodyHit;
    const prioritizeActor = labelHit || footprintHit || (hitBox && (!object || hitBox.depth <= object.depth));
    return { actor: prioritizeActor ? hitBox?.id : undefined, object: prioritizeActor ? undefined : object?.id, tile };
  }

  function hoverAt(event) {
    if (spectator) { canvas.style.cursor = 'grab'; return; }
    hoverPointer = event.pointerType === 'touch' ? undefined : { x: event.clientX, y: event.clientY };
    const next = hitAt(event.clientX, event.clientY);
    const changed = next.actor !== hover?.actor || next.object !== hover?.object || next.tile?.x !== hover?.tile?.x || next.tile?.y !== hover?.tile?.y;
    hover = next;
    canvas.style.cursor = !areaTargeting && (next.actor || next.object) && (!editor || editor.tool === 'select') ? 'pointer' : next.tile ? 'crosshair' : 'grab';
    if (changed || movementPreview.enabled || showCoordinates) schedule();
  }

  canvas.addEventListener('pointerdown', event => {
    if (![0, 1, 2].includes(event.button)) return;
    movementPreview.clear();
    if (movementPreview.enabled) schedule();
    const painting = !traveling && ['paint', 'roof', 'elevation'].includes(editor?.tool) && event.button === 0 && !event.altKey;
    pointer = { id: event.pointerId, button: event.button, x: event.clientX, y: event.clientY, dragging: false, painting,
      canDrag: director || event.button !== 0 || event.altKey || event.pointerType === 'touch' || mode === 'follow' };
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
        if (mode === 'follow' || event.altKey || director && pointer.button === 0) {
          yaw -= dx * 0.011;
          pitch = clamp(pitch + dy * 0.006, mode === 'follow' ? .28 : .50, mode === 'follow' ? 1.15 : 1.47);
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
    const wasClick = !pointer.dragging && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) <= 7;
    pointer = undefined;
    hoverAt(event);
    if (!wasClick || spectator || map === PREVIEW || traveling) return;
    if (event.button === 2 && !event.altKey && hover.tile && !indoorsBlocked(hover.tile.x, hover.tile.y)) {
      onWaypoint?.(hover.tile);
      return;
    }
    if (event.button !== 0) return;
    journalTile = undefined;
    const tileOnly = sceneryTargeting || planningMovement || areaTargeting || event.shiftKey || (editor?.tool && !['select', 'erase-prop'].includes(editor.tool));
    if (!tileOnly && hover.actor) onActor?.(hover.actor);
    else if (!tileOnly && hover.object) onObject?.(hover.object);
    else if (hover.tile) onTile?.(hover.tile.x, hover.tile.y);
  }, options);

  canvas.addEventListener('contextmenu', event => event.preventDefault(), options);
  canvas.addEventListener('pointercancel', () => { pointer = undefined; hoverPointer = undefined; schedule(); }, options);
  canvas.addEventListener('pointerleave', () => { hover = undefined; hoverPointer = undefined; movementPreview.clear(); schedule(); }, options);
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
    const scene = scenery ?? map;
    graphics?.setTerrain(map, scenery);
    if (atlas) graphics?.setLighting(scene, atlas);
    graphics?.setVisibility(frameVisibility ?? scene.visibility, scene.width, scene.height, travelSight?.levels);
    if (roofs) graphics?.setRoofs(roofs.mesh);
    renderStaticProps();
    schedule();
  }, options);

  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    const overhead = director && mode === 'overhead';
    if (spectator || (!overhead && (traveling || !controlledId || mode !== 'follow'))
      || !KEY_AXES.has(key) || !cameraInputsAllowed(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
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
      combatTimeline.reveal(id);
      schedule();
    },
    clearCombatAnimations() {
      combatTimeline.clear();
      criticalImpact = undefined;
      manoeuvreTimeline.clear();
      tableVisuals.update([], performance.now(), true);
      tavernTimeline.clear();
      schedule();
    },
    rotate(amount) {
      if (!Number.isFinite(amount)) return;
      yaw += amount;
      schedule();
    },
    focusTile(x, y) {
      if (traveling || x < 0 || x >= map.width || y < 0 || y >= map.height) return;
      journalTile = { x, y };
      panX = x + .5 - map.width / 2;
      panZ = y + .5 - map.height / 2;
      zoom = Math.min(.8, zoom);
      schedule();
    },
    destroy() {
      disposed = true;
      pingMarkers.update([], 0);
      movementPreview.clear();
      cancelAnimationFrame(frame);
      listeners.abort();
      observer.disconnect();
      graphics?.destroy();
      element.replaceChildren();
    },
  };
}
