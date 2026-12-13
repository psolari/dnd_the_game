import { requestCampaign, sessionStorageKey, storedToken } from './campaign-api.mjs';
import { confirmAction } from './action-confirmation.mjs';

const $ = selector => document.querySelector(selector);
const admin = $('#account-admin');
const form = $('#add-player');
const refresh = $('#refresh-accounts');
const feedback = $('#admin-feedback');
const list = $('#account-list');
const campaign = $('#admin-campaign');
const submit = form.querySelector('button[type="submit"]');
let busy = false;

function accountRow(account) {
  const row = document.createElement('li');
  const identity = document.createElement('div');
  const name = document.createElement('strong');
  const characters = document.createElement('p');
  const access = document.createElement('span');
  const control = document.createElement('button');

  name.textContent = account.name;
  characters.textContent = account.characters.map(character => character.name + (character.active ? ' (in play)'
    : character.outOfPlay ? ' (out of play)' : ''))
    .join(', ') || 'No characters yet';
  identity.append(name, characters);
  access.className = account.removed ? 'admin-access removed' : 'admin-access';
  access.textContent = account.removed ? 'Removed' : 'Active';
  control.className = account.removed ? 'button ghost' : 'button danger';
  control.type = 'button';
  control.textContent = account.removed ? 'Restore' : 'Remove';
  control.setAttribute('aria-label', `${control.textContent} ${account.name}`);
  control.addEventListener('click', () => changeAccess(account));
  row.append(identity, access, control);
  return row;
}

async function changeAccess(account) {
  if (busy) return;
  if (account.removed) {
    return loadAccounts({ type: 'restorePlayerAccount', accountId: account.id }, `${account.name} can sign in again.`);
  }
  if (await confirmAction(`Remove ${account.name}?`, 'Remove account',
    'This signs the player out on all devices, blocks sign-in, and takes their character off the map. Their characters and journal stay in the campaign.')) {
    return loadAccounts({ type: 'removePlayerAccount', accountId: account.id }, `${account.name} was signed out and removed.`);
  }
}

function showRoster(result) {
  campaign.textContent = result.campaignName;
  campaign.hidden = false;
  list.replaceChildren(...result.accounts.map(accountRow));
  $('#no-accounts').hidden = result.accounts.length > 0;
  admin.hidden = false;
}

async function loadAccounts(action, message = '') {
  if (busy) return false;
  const token = storedToken();
  if (!token) {
    feedback.textContent = 'Sign in as Dungeon Master at the campaign table to manage accounts.';
    return false;
  }
  busy = refresh.disabled = submit.disabled = true;
  refresh.hidden = false;
  feedback.classList.remove('error');
  feedback.textContent = action ? 'Saving…' : 'Loading player accounts…';
  try {
    const result = await requestCampaign('/api/admin/accounts', token, action ? { method: 'POST', body: JSON.stringify(action) } : {});
    showRoster(result);
    feedback.textContent = message;
    return true;
  } catch (error) {
    if ([401, 403].includes(error.status) || (error.status === 409 && !action)) {
      admin.hidden = campaign.hidden = refresh.hidden = true;
      list.replaceChildren();
    }
    feedback.classList.add('error');
    feedback.textContent = error.status === 401 ? 'Sign in again at the campaign table.' : error.message;
    return false;
  } finally {
    busy = refresh.disabled = submit.disabled = false;
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const name = new FormData(form).get('name');
  if (await loadAccounts({ type: 'createPlayerAccount', name }, `${name.trim()} can now sign in.`)) {
    form.reset();
    form.elements.name.focus();
  }
});
refresh.addEventListener('click', () => loadAccounts());
window.addEventListener('storage', event => {
  if (event.key === sessionStorageKey || event.key === null) location.reload();
});

loadAccounts();
