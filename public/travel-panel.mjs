import { helpIcon } from './context-help.mjs';
import { TRAVEL_BLUEPRINTS } from './travel-route.mjs';

export function travelWalkButton(actor, escape, compact = false) {
  const on = actor.travelWalking !== false;
  const label = compact ? `Walk during travel for ${actor.name}` : 'Walk during travel';
  const status = on ? 'On' : 'Off';
  return `<button type="button" class="button ghost compact${on ? ' active' : ''}" data-action="travel-walking"
    data-value="${escape(actor.id)}" aria-label="${escape(label)}" aria-pressed="${on}">${compact ? status : `${label} · ${status}`}</button>`;
}

export function renderTravelPanel({ view, map, mode }, ui) {
  const { action, field, option, feedback, panelHeader, escape } = ui;
  const travel = map?.travel;
  const travellers = view.actors.filter(actor => actor.kind === 'player' && actor.mapId === map?.id);
  const active = map?.id === view.mapId || travellers.length > 0;
  const encounter = view.encounters?.[map?.id];
  const moving = travel?.startedAt != null;
  const sources = view.maps.filter(entry => !entry.travel);
  return `<div class="detail-content">
    ${panelHeader(mode === 'create' ? 'Create a route' : 'Travel', 'compass')}
    ${mode !== 'create' && travel ? `<section class="sheet-section">
      <h3>${escape(map.name)}</h3>
      <p class="empty">${moving ? 'The party is travelling.' : `Journey paused at ${travel.distance * 5} ft.`}</p>
      ${action(moving ? 'Pause travel' : 'Start or resume travel', 'travel-toggle',
        { value: moving ? 'pause' : 'resume', variant: 'primary', disabled: !active && !moving || Boolean(encounter) })}
      ${!active && !moving ? '<p class="empty">Send characters here from Scene tools to run this journey.</p>' : ''}
      ${encounter ? '<p class="empty">Finish the encounter before continuing the journey.</p>' : ''}
      <form data-form="set-travel-pace" data-map-id="${escape(map.id)}" class="form-stack">
        ${field('Pace (tiles per second)', `<input name="pace" type="number" min="0.25" max="4" step="any" value="${escape(travel.pace)}" required>`)}
        <p class="empty">Changes save automatically.</p>
        ${feedback()}
      </form>
    </section>` : ''}
    ${mode !== 'create' && travel && travellers.length ? `<section class="sheet-section">
      <h3>Walk during travel</h3>
      <ul class="travel-walkers">${travellers.map(actor => `<li><span>${escape(actor.name)}</span>${travelWalkButton(actor, escape, true)}</li>`).join('')}</ul>
    </section>` : ''}
    ${mode !== 'play' ? `<form data-form="create-travel-map" class="form-stack sheet-section">
      ${field('Journey name', '<input name="name" required maxlength="64" autocomplete="off">')}
      ${field('Route blueprint', `<select name="blueprint">${TRAVEL_BLUEPRINTS.map(([id, name]) => option(id, name)).join('')}</select>`)}
      ${field('Source map (for a custom route)', `<select name="sourceMapId">${option('', 'Choose a static map')}${sources.map(entry => option(entry.id, entry.name)).join('')}</select>`)}
      ${field('Pace (tiles per second)', '<input name="pace" type="number" min="0.25" max="4" step="0.25" value="1.25" required>')}
      ${helpIcon('custom routes', 'Lay out terrain and scenery along a north–south path and set the spawn on that path. The game repeats the pattern as the party travels.')}
      <button type="submit" class="button compact">Create travel map</button>
      ${feedback()}
    </form>` : !travel ? `<p class="empty">Choose a travel map from Scene, or build a route in the map editor.</p>${action('Create a route', 'open-map-editor', { value: 'routes' })}` : ''}
  </div>`;
}
