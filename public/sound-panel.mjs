import { createSceneAudio } from './scene-audio.mjs';
import { AMBIENT_SOUNDS, weatherSoundLevels } from './soundscape.mjs';
import { SOUND_RANGE_FT } from './spatial-audio.mjs';
import { createSoundEmitterPanel } from './sound-emitter-panel.mjs';

const preferenceKey = 'tablebound.audio';
const defaults = { volume: 72, ambience: 78, music: 70, muted: false, criticalEffects: true, tableVisualEffects: true };

function savedPreferences() {
  const result = { ...defaults };
  try {
    const stored = JSON.parse(localStorage.getItem(preferenceKey));
    for (const key of ['volume', 'ambience', 'music']) {
      if (Number.isInteger(stored?.[key]) && stored[key] >= 0 && stored[key] <= 100) result[key] = stored[key];
    }
    result.muted = stored?.muted === true;
    result.criticalEffects = stored?.criticalEffects !== false;
    result.tableVisualEffects = stored?.tableVisualEffects !== false;
  } catch {}
  return result;
}

function range(label, attributes, value, ariaLabel = label) {
  return `<label class="sound-range"><span>${label}</span>
    <input type="range" min="0" max="100" step="1" value="${value}" aria-label="${ariaLabel}" ${attributes}>
    <output aria-hidden="true">${value}%</output></label>`;
}

export function createSoundPanel(dialog, opener, { ui, run, uploadMusic, getToken, onEffectsPreference }) {
  const { icon, feedback, escape } = ui;
  const preferences = savedPreferences();
  dialog.innerHTML = `
    <header class="dialog-heading">
      <h2 id="sound-title">Sound</h2>
      <button type="button" class="icon-button" data-sound-command="close" aria-label="Close sound controls">${icon('x')}</button>
    </header>
    <div class="sound-main">
      <section class="sound-local" aria-labelledby="sound-local-title">
        <div class="sound-heading">
          <h3 id="sound-local-title">Your audio</h3>
          <div class="sound-buttons">
            <button class="button compact" type="button" data-sound-command="enable">Enable sound</button>
            <button class="button ghost compact" type="button" data-sound-command="mute" aria-pressed="false">Mute</button>
          </div>
        </div>
        <div class="sound-local-levels">
          ${range('Overall', 'data-sound-local="volume"', preferences.volume, 'Overall volume')}
          ${range('Ambience', 'data-sound-local="ambience"', preferences.ambience, 'Ambience volume')}
          ${range('Music', 'data-sound-local="music"', preferences.music, 'Music volume')}
        </div>
        <label class="field check-field"><input type="checkbox" data-effects-preference="criticalEffects"${preferences.criticalEffects ? ' checked' : ''}> Critical hit effects</label>
        <label class="field check-field"><input type="checkbox" data-effects-preference="tableVisualEffects"${preferences.tableVisualEffects ? ' checked' : ''}> Table visual effects</label>
      </section>
      <div class="sound-columns">
        <section class="sound-mix" aria-labelledby="sound-mix-title">
          <h3 id="sound-mix-title">Scene mix</h3>
          <p class="sound-scene-name" data-sound-scene></p>
          <div class="sound-weather">
            <label><input type="checkbox" data-sound-weather> Weather audio</label>
            <span data-sound-weather-label></span>
          </div>
          <ul class="sound-layers" data-sound-layers></ul>
        </section>
        <section class="sound-library" data-sound-library aria-labelledby="sound-library-title" hidden>
          <h3 id="sound-library-title">Sound library</h3>
          <details open>
            <summary>Ambience</summary>
            <ul class="sound-layers" data-sound-ambience></ul>
          </details>
          <details open>
            <summary>Music</summary>
            <form class="sound-upload">
              <label class="field">Music file
                <input type="file" name="music" accept=".mp3,.ogg,.opus,.wav,.m4a,.flac" required>
              </label>
              <button class="button ghost compact" type="submit" disabled>Upload music</button>
            </form>
            <ul class="sound-layers" data-sound-music></ul>
          </details>
        </section>
      </div>
      <details class="sound-emitters" hidden></details>
      <div class="sound-feedback">${feedback()}</div>
    </div>`;

  const query = selector => dialog.querySelector(selector);
  const statusScope = query('.sound-feedback');
  const status = query('[data-form-feedback]');
  const enable = query('[data-sound-command="enable"]');
  const mute = query('[data-sound-command="mute"]');
  const weatherToggle = query('[data-sound-weather]');
  const upload = query('.sound-upload');
  const fileInput = upload.elements.music;
  const uploadButton = upload.querySelector('button');
  let view;
  let scene;
  let snapshot;
  let audible = false;
  let deafened = false;
  let uploading = false;

  const isDirector = () => view?.role === 'dm' && !view.previewActorId;
  const setStatus = (message, success = false) => {
    status.classList.toggle('success', success);
    status.textContent = message;
  };
  const audio = createSceneAudio({ getToken, onStatus: syncStatus, onError: setStatus });
  const emitters = createSoundEmitterPanel(query('.sound-emitters'), { escape, act: (type, payload) => {
    setStatus('');
    return run(type, payload, statusScope);
  } });
  audio.volume(preferences);

  function syncStatus() {
    const prompt = audible && !deafened && audio.needsGesture() && !preferences.muted;
    const label = prompt ? 'Enable sound' : 'Sound';
    if (opener.textContent !== label) opener.textContent = label;
    opener.classList.toggle('sound-available', prompt);
    enable.hidden = deafened || !audio.needsGesture();
    mute.setAttribute('aria-pressed', String(preferences.muted));
  }

  function libraryRows(library, inMix) {
    return library.map(({ id, name }) => `<li>
      <span>${escape(name)}</span>
      ${inMix.has(id) ? '<small>In mix</small>'
        : `<button type="button" class="button ghost compact" data-sound-command="play" data-track="${escape(id)}" aria-label="Play ${escape(name)}">Play</button>`}
    </li>`).join('');
  }

  function positionForm(id, name, position, open) {
    const label = position ? `Column ${position.x + 1}, row ${position.y + 1}` : 'Scene-wide';
    return `<details class="sound-position" data-track="${escape(id)}" ${open ? 'open' : ''}>
      <summary aria-label="Position ${escape(name)}">${label}</summary>
      <form data-sound-position="${escape(id)}">
        <p>Place at a map tile. Audible within ${SOUND_RANGE_FT} ft.</p>
        <label class="field">Column <input type="number" name="x" required min="1" max="${scene.width}" value="${(position?.x ?? scene.spawn?.x ?? 0) + 1}"></label>
        <label class="field">Row <input type="number" name="y" required min="1" max="${scene.height}" value="${(position?.y ?? scene.spawn?.y ?? 0) + 1}"></label>
        <div class="sound-buttons">
          <button type="submit" class="button compact">Set position</button>
          ${position ? `<button type="button" class="button ghost compact" data-sound-command="clear-position" data-track="${escape(id)}">Play scene-wide</button>` : ''}
        </div>
      </form>
    </details>`;
  }

  function renderScene(sounds, weather) {
    const director = Boolean(scene && isDirector());
    const inMix = new Set(sounds.map(sound => sound.id));
    dialog.classList.toggle('sound-listener', !director);
    query('[data-sound-library]').hidden = !director;
    query('[data-sound-scene]').textContent = scene?.name ?? '';
    weatherToggle.checked = scene?.soundscape?.weatherEnabled ?? true;
    weatherToggle.closest('label').hidden = !director;
    const weatherLabel = weather.thunder ? 'Rain and thunder' : weather.rain ? 'Rain' : weather.wind ? 'Winter wind' : '';
    query('[data-sound-weather-label]').textContent = weatherLabel || (director && !weatherToggle.checked ? 'Off for this scene' : '');
    const layers = query('[data-sound-layers]');
    const openPositions = new Set(Array.from(layers.querySelectorAll('.sound-position[open]'), details => details.dataset.track));
    layers.innerHTML = sounds.length ? sounds.map(({ id, name, volume, position }) => `<li class="sound-layer">
      <div class="sound-layer-controls">
        <span class="sound-layer-name">${escape(name)}</span>
        ${director ? range('Level', `data-sound-level="${escape(id)}"`, volume, `${escape(name)} level`) : ''}
        ${director ? `<button type="button" class="button ghost compact" data-sound-command="stop" data-track="${escape(id)}" aria-label="Stop ${escape(name)}">Stop</button>` : ''}
      </div>
      ${director ? positionForm(id, name, position, openPositions.has(id)) : ''}
    </li>`).join('') : `<li class="empty">${weatherLabel ? 'Only weather audio is playing.' : 'No sounds are playing in this scene.'}</li>`;
    if (director) {
      query('[data-sound-ambience]').innerHTML = libraryRows(AMBIENT_SOUNDS, inMix);
      query('[data-sound-music]').innerHTML = libraryRows(view.musicLibrary ?? [], inMix);
    }
  }

  function update(nextView, nextScene, conditions = {}) {
    deafened = conditions.deafened === true;
    audio.setDeafened(deafened);
    view = nextView;
    scene = nextScene;
    opener.hidden = !view;
    const playingEmitters = (scene?.soundscape?.emitters ?? []).filter(emitter => emitter.position && emitter.startedAt != null);
    const layers = scene?.soundscape?.layers ?? [];
    const sounds = isDirector() ? layers : [...layers, ...playingEmitters];
    const weather = weatherSoundLevels(scene?.weather, scene?.soundscape?.weatherEnabled ?? true);
    audible = Boolean(layers.length || playingEmitters.length || weather.rain || weather.wind);
    const seat = view && (view.previewActorId ?? view.characterId ?? view.role);
    audio.update(scene, view?.serverTime, view?.log, seat);
    syncStatus();
    emitters.update(isDirector() ? scene : undefined);
    const key = JSON.stringify([scene?.id, scene?.name, scene?.width, scene?.height, scene?.soundscape, weather, isDirector(), view?.musicLibrary]);
    if (key === snapshot) return;
    snapshot = key;
    renderScene(sounds, weather);
  }

  function updatePreferences() {
    audio.volume(preferences);
    syncStatus();
    try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch {}
  }

  opener.addEventListener('click', () => {
    if (!view) return;
    if (audible && !deafened && audio.needsGesture() && !preferences.muted) audio.enable();
    if (!dialog.open) dialog.showModal();
  });

  dialog.addEventListener('click', async event => {
    const button = event.target.closest('[data-sound-command]');
    if (!button || button.disabled) return;
    const command = button.dataset.soundCommand;
    if (command === 'close') return dialog.close();
    if (command === 'enable') {
      setStatus('');
      audio.enable();
      return;
    }
    if (command === 'mute') {
      preferences.muted = !preferences.muted;
      updatePreferences();
      return;
    }
    if (!isDirector() || !scene) return;
    setStatus('');
    button.disabled = true;
    try {
      const change = command === 'clear-position' ? { position: null } : { playing: command === 'play' };
      await run('setSceneSound', { mapId: scene.id, trackId: button.dataset.track, ...change }, statusScope);
    } finally {
      button.disabled = false;
    }
  });

  dialog.addEventListener('submit', async event => {
    const form = event.target;
    const trackId = form.dataset.soundPosition;
    if (!trackId) return;
    event.preventDefault();
    if (!isDirector() || !scene) return;
    setStatus('');
    const x = form.elements.x.valueAsNumber - 1;
    const y = form.elements.y.valueAsNumber - 1;
    const button = event.submitter;
    if (button) button.disabled = true;
    try {
      await run('setSceneSound', { mapId: scene.id, trackId, position: { x, y } }, statusScope);
    } finally {
      if (button) button.disabled = false;
    }
  });

  dialog.addEventListener('input', event => {
    const input = event.target;
    const local = input.dataset.soundLocal;
    if (local || input.dataset.soundLevel) input.nextElementSibling.textContent = `${input.value}%`;
    if (local) {
      preferences[local] = Number(input.value);
      updatePreferences();
    }
  });

  dialog.addEventListener('change', async event => {
    const input = event.target;
    const key = input.dataset.effectsPreference;
    if (key) {
      preferences[key] = input.checked;
      updatePreferences();
      onEffectsPreference?.();
      return;
    }
    if (!isDirector() || !scene) return;
    if (input === fileInput) {
      uploadButton.disabled = uploading || !fileInput.files.length;
      return;
    }
    if (input === weatherToggle) {
      setStatus('');
      const saved = await run('setWeatherSound', { mapId: scene.id, enabled: input.checked }, statusScope);
      if (!saved) input.checked = scene?.soundscape?.weatherEnabled ?? true;
    }
    if (input.dataset.soundLevel) {
      setStatus('');
      const trackId = input.dataset.soundLevel;
      const saved = await run('setSceneSound', { mapId: scene.id, trackId, volume: Number(input.value) }, statusScope);
      if (!saved && input.isConnected) {
        input.value = scene?.soundscape?.layers.find(layer => layer.id === trackId)?.volume ?? input.value;
        input.nextElementSibling.textContent = `${input.value}%`;
      }
    }
  });

  upload.addEventListener('submit', async event => {
    event.preventDefault();
    const file = fileInput.files[0];
    if (!file || !isDirector() || uploading) return;
    uploading = uploadButton.disabled = true;
    setStatus('Uploading music…', true);
    try {
      await uploadMusic(file);
      upload.reset();
      setStatus('Music added to the library.', true);
    } catch (error) {
      setStatus(error.message);
    } finally {
      uploading = false;
      uploadButton.disabled = !fileInput.files.length;
    }
  });

  return { update, listen: audio.listen, criticalEffects: () => preferences.criticalEffects, tableVisualEffects: () => preferences.tableVisualEffects,
    critical: audio.critical, close: () => { if (dialog.open) dialog.close(); } };
}
