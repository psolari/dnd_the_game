import { createSceneAudio } from './scene-audio.mjs';
import { AMBIENT_SOUNDS, weatherSoundLevels } from './soundscape.mjs';

const preferenceKey = 'tablebound.audio';
const defaults = { volume: 72, ambience: 78, music: 70, muted: false };

function savedPreferences() {
  const result = { ...defaults };
  try {
    const stored = JSON.parse(localStorage.getItem(preferenceKey));
    for (const key of ['volume', 'ambience', 'music']) {
      if (Number.isInteger(stored?.[key]) && stored[key] >= 0 && stored[key] <= 100) result[key] = stored[key];
    }
    result.muted = stored?.muted === true;
  } catch {}
  return result;
}

function range(label, attributes, value, ariaLabel = label) {
  return `<label class="sound-range"><span>${label}</span>
    <input type="range" min="0" max="100" step="1" value="${value}" aria-label="${ariaLabel}" ${attributes}>
    <output aria-hidden="true">${value}%</output></label>`;
}

export function createSoundPanel(dialog, opener, { ui, run, uploadMusic, getToken }) {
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
  let uploading = false;

  const isDirector = () => view?.role === 'dm' && !view.previewActorId;
  const setStatus = (message, success = false) => {
    status.classList.toggle('success', success);
    status.textContent = message;
  };
  const audio = createSceneAudio({ getToken, onStatus: syncStatus, onError: setStatus });
  audio.volume(preferences);

  function syncStatus() {
    const prompt = audible && audio.needsGesture() && !preferences.muted;
    const label = prompt ? 'Enable sound' : 'Sound';
    if (opener.textContent !== label) opener.textContent = label;
    opener.classList.toggle('sound-available', prompt);
    enable.hidden = !audio.needsGesture();
    mute.setAttribute('aria-pressed', String(preferences.muted));
  }

  function libraryRows(library, inMix) {
    return library.map(({ id, name }) => `<li>
      <span>${escape(name)}</span>
      ${inMix.has(id) ? '<small>In mix</small>'
        : `<button type="button" class="button ghost compact" data-sound-command="play" data-track="${escape(id)}" aria-label="Play ${escape(name)}">Play</button>`}
    </li>`).join('');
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
    query('[data-sound-layers]').innerHTML = sounds.length ? sounds.map(({ id, name, volume }) => `<li>
      <span class="sound-layer-name">${escape(name)}</span>
      ${director ? range('Level', `data-sound-level="${escape(id)}"`, volume, `${escape(name)} level`) : ''}
      ${director ? `<button type="button" class="button ghost compact" data-sound-command="stop" data-track="${escape(id)}" aria-label="Stop ${escape(name)}">Stop</button>` : ''}
    </li>`).join('') : `<li class="empty">${weatherLabel ? 'Only weather audio is playing.' : 'No sounds are playing in this scene.'}</li>`;
    if (director) {
      query('[data-sound-ambience]').innerHTML = libraryRows(AMBIENT_SOUNDS, inMix);
      query('[data-sound-music]').innerHTML = libraryRows(view.musicLibrary ?? [], inMix);
    }
  }

  function update(nextView, nextScene) {
    view = nextView;
    scene = nextScene;
    opener.hidden = !view;
    const sounds = scene?.soundscape?.layers ?? [];
    const weather = weatherSoundLevels(scene?.weather, scene?.soundscape?.weatherEnabled ?? true);
    audible = Boolean(sounds.length || weather.rain || weather.wind);
    audio.update(scene, view?.serverTime);
    syncStatus();
    const key = JSON.stringify([scene?.id, scene?.name, scene?.soundscape, weather, isDirector(), view?.musicLibrary]);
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
    if (audible && audio.needsGesture() && !preferences.muted) audio.enable();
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
      await run('setSceneSound', { mapId: scene.id, trackId: button.dataset.track, playing: command === 'play' }, statusScope);
    } finally {
      button.disabled = false;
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

  return { update, close: () => { if (dialog.open) dialog.close(); } };
}
