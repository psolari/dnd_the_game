import { elevationAt } from './map-geometry.mjs';
import { project } from './world-mesh.mjs';

export function createMapPingDialog(dialog, { send, escape, onClose }) {
  const form = dialog.querySelector('.map-ping-form');
  const players = form.querySelector('[data-ping-players]');
  const list = players.querySelector('[data-ping-list]');
  let scope;

  function close() {
    if (dialog.open) dialog.close();
  }

  form.elements.audience.addEventListener('change', () => {
    players.hidden = form.elements.audience.value !== 'selected';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const fields = new FormData(form);
    const recipientIds = fields.get('audience') === 'selected' ? fields.getAll('recipient') : undefined;
    if (recipientIds?.length === 0) {
      form.querySelector('[data-form-feedback]').textContent = 'Select at least one player.';
      return;
    }
    const sending = scope;
    const payload = { mapId: sending.mapId, x: Number(fields.get('column')) - 1, y: Number(fields.get('row')) - 1,
      recipientIds, allowUnseen: fields.has('allowUnseen') };
    if (await send(payload, form) && scope === sending) close();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    scope = undefined;
    list.replaceChildren();
    onClose();
  });

  return {
    open(map, point, recipients) {
      if (dialog.open) return;
      scope = { mapId: map.id };
      form.reset();
      form.elements.column.max = map.width;
      form.elements.row.max = map.height;
      form.elements.column.value = point ? point.x + 1 : '';
      form.elements.row.value = point ? point.y + 1 : '';
      players.hidden = true;
      list.innerHTML = recipients.map(actor => `<label class="field check-field"><input type="checkbox" name="recipient" value="${escape(actor.id)}">
        ${escape(actor.name)}${actor.playerName && actor.playerName !== actor.name ? ` · ${escape(actor.playerName)}` : ''}</label>`).join('')
        || '<p class="empty">No players are in this scene.</p>';
      form.querySelector('[data-form-feedback]').textContent = '';
      dialog.showModal();
      form.elements[point ? 'audience' : 'column'].focus();
    },
    clearUnless(nextMapId) {
      if (scope?.mapId !== nextMapId) close();
    },
  };
}

export function createMapPingMarkers(layer, status) {
  const markers = new Map();
  let expiry;
  let offset = 0;

  function refresh() {
    clearTimeout(expiry);
    const now = performance.now() + offset;
    let latest;
    let nextExpiry = Infinity;
    for (const [id, marker] of markers) {
      if (marker.ping.expiresAt <= now) {
        marker.element.remove();
        markers.delete(id);
        continue;
      }
      nextExpiry = Math.min(nextExpiry, marker.ping.expiresAt);
      latest = marker.ping;
    }
    const summary = latest ? `DM ping · Column ${latest.x + 1}, row ${latest.y + 1}` : '';
    if (status && status.textContent !== summary) status.textContent = summary;
    if (Number.isFinite(nextExpiry)) expiry = setTimeout(refresh, Math.max(1, nextExpiry - now));
  }

  return {
    update(pings, clockOffset) {
      offset = clockOffset;
      const ids = new Set(pings.map(ping => ping.id));
      for (const [id, { element }] of markers) {
        if (ids.has(id)) continue;
        element.remove();
        markers.delete(id);
      }
      for (const ping of pings) {
        if (markers.has(ping.id)) continue;
        const element = document.createElement('span');
        element.className = 'map-ping-marker';
        element.hidden = true;
        layer.append(element);
        markers.set(ping.id, { ping, element });
      }
      refresh();
    },
    paint(camera, map, width, height) {
      for (const { ping: { x, y }, element } of markers.values()) {
        // Use only the player's projected elevation, even for a DM-authorized
        // ping in fog. The marker does not need undiscovered terrain metadata.
        const position = project(camera, [x + .5, elevationAt(map, x, y) + .065, y + .5], width, height);
        const onScreen = position && position.x >= 0 && position.x <= width && position.y >= 0 && position.y <= height;
        element.hidden = !onScreen;
        if (onScreen) element.style.transform = `translate(${position.x}px, ${position.y}px)`;
      }
    },
  };
}
