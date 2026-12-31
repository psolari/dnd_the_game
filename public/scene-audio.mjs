import { THUNDER_CLIPS, weatherSoundLevels } from './soundscape.mjs';
import { elevationAt } from './map-geometry.mjs';
import { spatialMix } from './spatial-audio.mjs';
import { createAudioOcclusion } from './audio-occlusion.mjs';

const FADE_SECONDS = .09;

export function createSceneAudio({ getToken, onStatus, onError }) {
  const playing = new Map();
  const cues = new Set();
  const thunderBuffers = new Map();
  let scene;
  let listener;
  let travelling;
  let heard = new Set();
  let clock;
  let playback;
  let deafened = false;
  let preferences = { volume: 72, ambience: 78, music: 70, muted: false };
  let thunder = 0;
  let thunderTimer;
  let thunderSource;
  let stormSequence = 0;
  let thunderIndex = Math.floor(Math.random() * THUNDER_CLIPS.length);

  const fade = (gain, value) => gain.gain.setTargetAtTime(value, playback.context.currentTime, FADE_SECONDS);
  const needsGesture = () => playback?.context.state !== 'running' || [...playing.values()].some(track => track.blocked);

  function occlusionAt(point) {
    const geometry = travelling?.map.id === scene.id ? travelling : scene;
    const trace = geometry.occlusion ??= createAudioOcclusion(geometry.map);
    const offset = geometry.offset ?? 0;
    return offset ? trace({ ...listener, z: listener.z + offset }, { ...point, z: point.z + offset }) : trace(listener, point);
  }

  function mixChannel(channel) {
    const { gain, pan } = spatialMix(listener, channel.point);
    const loss = gain && channel.point && scene ? occlusionAt(channel.point) : 0;
    const level = channel.volume / 100 * gain * .55 ** loss;
    const { context, openCutoff } = playback;
    if (channel.level === undefined || level === 0 && channel.level !== 0 || Math.abs(level - channel.level) >= .002) {
      channel.level = level;
      channel.gain.gain.cancelScheduledValues(context.currentTime);
      fade(channel.gain, level);
    }
    if (channel.panner && Math.abs(pan - channel.pan) >= .005) {
      channel.pan = pan;
      channel.panner.pan.cancelScheduledValues(context.currentTime);
      channel.panner.pan.setTargetAtTime(pan, context.currentTime, FADE_SECONDS);
    }
    if (channel.filter) {
      const cutoff = Math.max(450, openCutoff * .15 ** loss);
      if (channel.cutoff !== cutoff) {
        channel.cutoff = cutoff;
        channel.filter.frequency.cancelScheduledValues(context.currentTime);
        channel.filter.frequency.setTargetAtTime(cutoff, context.currentTime, FADE_SECONDS);
      }
    }
  }

  function disconnectChannel(channel) {
    channel.gain.disconnect();
    channel.panner?.disconnect();
    channel.filter?.disconnect();
  }

  function routeChannel(channel, point) {
    if (channel.level === undefined || Boolean(point) !== Boolean(channel.point)) {
      disconnectChannel(channel);
      channel.panner = point && playback.context.createStereoPanner?.();
      channel.filter = point && playback.context.createBiquadFilter();
      channel.pan = 0;
      channel.cutoff = undefined;
      let output = channel.gain;
      if (channel.panner) output = output.connect(channel.panner);
      if (channel.filter) {
        channel.filter.type = 'lowpass';
        channel.filter.frequency.value = playback.openCutoff;
        output = output.connect(channel.filter);
      }
      output.connect(playback[channel.kind]);
    }
    channel.point = point;
    mixChannel(channel);
  }

  function listen(nextListener, scenery, offset = 0) {
    listener = nextListener;
    if (scenery !== travelling?.map) travelling = scenery && { map: scenery };
    if (travelling) travelling.offset = offset;
    if (!playback) return;
    for (const track of playing.values()) if (track.point) mixChannel(track);
    for (const cue of cues) mixChannel(cue);
  }

  function createChannel(kind, volume, point) {
    const gain = playback.context.createGain();
    gain.gain.value = 0;
    const channel = { kind, volume, gain };
    routeChannel(channel, point);
    return channel;
  }

  function applyVolume() {
    if (!playback) return;
    const now = playback.context.currentTime;
    playback.master.gain.cancelScheduledValues(now);
    if (deafened) playback.master.gain.setValueAtTime(0, now);
    else fade(playback.master, preferences.muted ? 0 : preferences.volume / 100);
    fade(playback.ambience, preferences.ambience / 100);
    fade(playback.music, preferences.music / 100);
    fade(playback.thunder, thunder / 100);
  }

  function seek(track) {
    const { audio, startedAt } = track;
    if (!Number.isFinite(startedAt) || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const serverNow = clock ? clock.time + performance.now() - clock.receivedAt : Date.now();
    audio.currentTime = (Math.max(0, serverNow - startedAt) / 1000) % audio.duration;
  }

  function play(track) {
    track.audio.play().then(() => {
      if (track.disposed) return;
      track.blocked = false;
      onStatus();
    }).catch(error => {
      if (track.disposed || error.name === 'AbortError') return;
      track.blocked = error.name === 'NotAllowedError';
      if (!track.blocked) onError(`Couldn't play ${track.name} in this browser.`);
      onStatus();
    });
  }

  function startLayer(layer, key) {
    const audio = new Audio();
    const { context } = playback;
    audio.loop = true;
    audio.preload = 'auto';
    const source = context.createMediaElementSource(audio);
    const channel = createChannel(layer.kind, layer.volume, layer.point);
    const track = { ...layer, ...channel, audio, source };
    source.connect(track.gain);
    playing.set(key, track);
    audio.addEventListener('loadedmetadata', () => {
      if (!track.disposed) seek(track);
    }, { once: true });
    audio.src = layer.kind === 'music'
      ? `/api/music/${encodeURIComponent(layer.id)}?${new URLSearchParams({ token: getToken() })}`
      : `/audio/${layer.soundId ?? layer.id}.mp3`;
    play(track);
  }

  function stopLayer(key, track) {
    track.disposed = true;
    playing.delete(key);
    fade(track.gain, 0);
    setTimeout(() => {
      track.audio.pause();
      track.audio.removeAttribute('src');
      track.audio.load();
      track.source.disconnect();
      disconnectChannel(track);
    }, 360);
  }

  function syncLayers() {
    if (!playback) return;
    const layers = new Map((scene?.layers ?? []).map(layer => [`${scene.id}:${layer.id}:${layer.soundId ?? ''}:${layer.startedAt ?? 'weather'}`, layer]));
    for (const [key, track] of playing) {
      if (!layers.has(key)) stopLayer(key, track);
    }
    for (const [key, layer] of layers) {
      const track = playing.get(key);
      if (!track) startLayer(layer, key);
      else {
        track.volume = layer.volume;
        routeChannel(track, layer.point);
      }
    }
  }

  function playCue(partials, volume, point) {
    const { context } = playback;
    const start = context.currentTime;
    const channel = createChannel('ambience', volume, point);
    const { gain } = channel;
    cues.add(channel);
    let remaining = partials.length;
    for (const [frequency, amplitude, duration] of partials) {
      const tone = context.createOscillator();
      const envelope = context.createGain();
      tone.frequency.value = frequency;
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(amplitude, start + .012);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      tone.connect(envelope).connect(gain);
      tone.onended = () => {
        tone.disconnect();
        envelope.disconnect();
        if (--remaining) return;
        cues.delete(channel);
        disconnectChannel(channel);
      };
      tone.start(start);
      tone.stop(start + duration);
    }
  }

  function thunderBuffer(url) {
    if (!thunderBuffers.has(url)) {
      thunderBuffers.set(url, fetch(url).then(response => {
        if (!response.ok) throw new Error('Thunder audio is unavailable.');
        return response.arrayBuffer();
      }).then(bytes => playback.context.decodeAudioData(bytes)).catch(error => {
        thunderBuffers.delete(url);
        throw error;
      }));
    }
    return thunderBuffers.get(url);
  }

  function scheduleThunder(first = false) {
    if (!playback || !thunder || thunderTimer !== undefined) return;
    const sequence = stormSequence;
    const delay = first ? 1900 + Math.random() * 1700 : 10500 + Math.random() * 12500;
    thunderTimer = setTimeout(async () => {
      thunderTimer = undefined;
      scheduleThunder();
      if (playback.context.state !== 'running' || preferences.muted || deafened) return;
      const clip = THUNDER_CLIPS[thunderIndex];
      thunderIndex = (thunderIndex + 1) % THUNDER_CLIPS.length;
      try {
        const buffer = await thunderBuffer(clip);
        if (!thunder || stormSequence !== sequence) return;
        const source = playback.context.createBufferSource();
        source.buffer = buffer;
        source.connect(playback.thunder);
        source.onended = () => {
          if (thunderSource === source) thunderSource = undefined;
          source.disconnect();
        };
        thunderSource = source;
        source.start();
      } catch {
        onError('The thunder sound could not be loaded.');
      }
    }, delay);
  }

  function stopThunder() {
    stormSequence += 1;
    clearTimeout(thunderTimer);
    thunderTimer = undefined;
    if (thunderSource) {
      const previous = thunderSource;
      previous.stop(playback.context.currentTime + FADE_SECONDS);
      thunderSource = undefined;
    }
  }

  function update(map, serverTime, log = [], seat) {
    if (Number.isFinite(serverTime) && clock?.time !== serverTime) clock = { time: serverTime, receivedAt: performance.now() };
    const weather = weatherSoundLevels(map?.weather, map?.soundscape?.weatherEnabled ?? true);
    const emitters = (map?.soundscape?.emitters ?? []).filter(emitter => emitter.startedAt != null && emitter.position);
    const layers = [...(map?.soundscape?.layers ?? []), ...emitters.map(emitter => ({ ...emitter, kind: 'ambience' }))].map(layer => {
      if (!layer.position) return layer;
      const { x, y, width = 1, height = 1 } = layer.position;
      return { ...layer, point: { mapId: map.id, x: x + width / 2, y: elevationAt(map, x, y) + .6, z: y + height / 2, range: layer.range } };
    });
    if (weather.rain && !layers.some(layer => layer.id === 'rain' && !layer.point)) {
      layers.push({ id: 'rain', name: 'Rainfall', kind: 'ambience', volume: weather.rain });
    }
    if (weather.wind && !layers.some(layer => layer.id === 'wind' && !layer.point)) {
      layers.push({ id: 'wind', name: 'Winter wind', kind: 'ambience', volume: weather.wind });
    }
    const changedScene = scene?.id !== map?.id || scene?.seat !== seat;
    const changedStorm = changedScene || Boolean(thunder) !== Boolean(weather.thunder);
    if (changedScene) {
      listen(undefined);
      cues.clear();
      heard.clear();
    }
    if (map?.travel?.startedAt == null) travelling = undefined;
    if (changedStorm) stopThunder();
    if (playback && thunder !== weather.thunder) fade(playback.thunder, weather.thunder / 100);
    thunder = weather.thunder;
    const occlusion = map === scene?.map ? scene?.occlusion : undefined;
    scene = map && { id: map.id, map, layers, seat, occlusion };
    syncLayers();
    if (changedStorm) scheduleThunder(true);
    for (const { id, audioCue } of log) {
      if (audioCue?.kind !== 'bell' || audioCue.mapId !== map?.id || heard.has(id)) continue;
      heard.add(id);
      if (!changedScene && !deafened && playback?.context.state === 'running' && serverTime - audioCue.startedAt <= 1500) {
        playCue([[784, .18, .52], [1318, .085, .39], [2352, .045, .23]], 65, audioCue);
      }
    }
    if (heard.size > 300) heard = new Set(log.filter(entry => entry.audioCue).map(entry => entry.id));
  }

  function initializePlayback() {
    const context = new AudioContext();
    const master = context.createGain();
    const ambience = context.createGain();
    const music = context.createGain();
    const thunderGain = context.createGain();
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 5;
    music.connect(limiter);
    ambience.connect(limiter);
    thunderGain.connect(ambience);
    limiter.connect(master).connect(context.destination);
    context.addEventListener('statechange', onStatus);
    playback = { context, master, ambience, music, thunder: thunderGain, openCutoff: context.sampleRate * .48 };
    applyVolume();
  }

  function enable() {
    try {
      if (!playback) initializePlayback();
      playback.context.resume().catch(() => onError('Sound could not be enabled in this browser.'));
      for (const track of playing.values()) {
        if (track.blocked || track.audio.paused) {
          seek(track);
          play(track);
        }
      }
      syncLayers();
      scheduleThunder(true);
    } catch {
      onError('Sound could not be enabled in this browser.');
    }
  }

  return {
    enable, update, listen, needsGesture,
    critical() {
      if (playback?.context.state !== 'running' || preferences.muted || deafened) return;
      playCue([[147, .20, .21], [523, .14, .34], [784, .06, .29]], 57);
    },
    setDeafened(next) {
      if (deafened === next) return;
      deafened = next;
      applyVolume();
    },
    volume(next) {
      preferences = next;
      applyVolume();
    },
  };
}
