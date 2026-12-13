import { THUNDER_CLIPS, weatherSoundLevels } from './soundscape.mjs';

const FADE_SECONDS = .09;

export function createSceneAudio({ getToken, onStatus, onError }) {
  const playing = new Map();
  const thunderBuffers = new Map();
  let scene;
  let clock;
  let playback;
  let preferences = { volume: 72, ambience: 78, music: 70, muted: false };
  let thunder = 0;
  let thunderTimer;
  let thunderSource;
  let stormSequence = 0;
  let thunderIndex = Math.floor(Math.random() * THUNDER_CLIPS.length);

  const fade = (gain, value) => gain.gain.setTargetAtTime(value, playback.context.currentTime, FADE_SECONDS);
  const needsGesture = () => playback?.context.state !== 'running' || [...playing.values()].some(track => track.blocked);

  function applyVolume() {
    if (!playback) return;
    fade(playback.master, preferences.muted ? 0 : preferences.volume / 100);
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
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(playback[layer.kind]);
    const track = { ...layer, audio, source, gain };
    playing.set(key, track);
    audio.addEventListener('loadedmetadata', () => {
      if (!track.disposed) seek(track);
    }, { once: true });
    audio.src = layer.kind === 'music'
      ? `/api/music/${encodeURIComponent(layer.id)}?${new URLSearchParams({ token: getToken() })}`
      : `/audio/${layer.id}.mp3`;
    fade(gain, layer.volume / 100);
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
      track.gain.disconnect();
    }, 360);
  }

  function syncLayers() {
    if (!playback) return;
    const layers = new Map((scene?.layers ?? []).map(layer => [`${scene.id}:${layer.id}:${layer.startedAt ?? 'weather'}`, layer]));
    for (const [key, track] of playing) {
      if (!layers.has(key)) stopLayer(key, track);
    }
    for (const [key, layer] of layers) {
      const track = playing.get(key);
      if (!track) startLayer(layer, key);
      else if (track.volume !== layer.volume) {
        track.volume = layer.volume;
        fade(track.gain, layer.volume / 100);
      }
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
      if (playback.context.state !== 'running' || preferences.muted) return;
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

  function update(map, serverTime) {
    if (Number.isFinite(serverTime) && clock?.time !== serverTime) clock = { time: serverTime, receivedAt: performance.now() };
    const weather = weatherSoundLevels(map?.weather, map?.soundscape?.weatherEnabled ?? true);
    const layers = [...(map?.soundscape?.layers ?? [])];
    if (weather.rain && !layers.some(layer => layer.id === 'rain')) {
      layers.push({ id: 'rain', name: 'Rainfall', kind: 'ambience', volume: weather.rain });
    }
    if (weather.wind && !layers.some(layer => layer.id === 'wind')) {
      layers.push({ id: 'wind', name: 'Winter wind', kind: 'ambience', volume: weather.wind });
    }
    const changedStorm = scene?.id !== map?.id || Boolean(thunder) !== Boolean(weather.thunder);
    if (changedStorm) stopThunder();
    if (playback && thunder !== weather.thunder) fade(playback.thunder, weather.thunder / 100);
    thunder = weather.thunder;
    scene = map && { id: map.id, layers };
    syncLayers();
    if (changedStorm) scheduleThunder(true);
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
    playback = { context, master, ambience, music, thunder: thunderGain };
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
    enable, update, needsGesture,
    volume(next) {
      preferences = next;
      applyVolume();
    },
  };
}
