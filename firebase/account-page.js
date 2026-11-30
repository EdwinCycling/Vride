import {
  auth, onAuthStateChanged, signInWithGoogle, signOutUser, completeRedirectSignIn,
  listLocalImportSources, importLocalSource,
} from './vride-firebase.js';

const $ = selector => document.querySelector(selector);
const signedOut = $('#signedOut');
const signedIn = $('#signedIn');
const status = $('#status');
const error = $('#error');
let currentUser = null;

function showError(message) { error.textContent = message || 'Firebase sign-in failed. Please try again.'; }
function sources() {
  const select = $('#source');
  select.replaceChildren();
  const found = listLocalImportSources();
  for (const source of found) {
    const option = document.createElement('option');
    option.value = source.type === 'legacy' ? 'legacy' : `account:${source.id}`;
    option.textContent = source.type === 'legacy' ? 'Older browser data (not linked to an account)' : `Local account ${source.id}`;
    select.append(option);
  }
  if (!found.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No importable data found in this browser';
    select.append(option);
    $('#import').disabled = true;
  } else $('#import').disabled = false;
}

function render(user) {
  currentUser = user;
  signedOut.hidden = !!user;
  signedIn.hidden = !user;
  error.textContent = '';
  if (!user) { status.textContent = ''; return; }
  $('#displayName').textContent = user.displayName || 'Google account';
  $('#email').textContent = user.email || '';
  $('#avatar').src = user.photoURL || '';
  rawSetLocal('vride-firebase-uid', user.uid);
  sources();
  status.textContent = 'Signed in. Your browser and cloud copies are being checked safely.';
}

const rawSetLocal = (key, value) => Storage.prototype.setItem.call(localStorage, key, value);

$('#googleSignIn').addEventListener('click', async event => {
  error.textContent = '';
  event.currentTarget.disabled = true;
  try { await signInWithGoogle(); }
  catch (reason) { showError(reason?.code === 'auth/unauthorized-domain' ? 'This site is not on Firebase Authentication’s authorized domain list.' : reason?.message); }
  finally { event.currentTarget.disabled = false; }
});

$('#continue').addEventListener('click', () => { location.href = '/ride.html'; });
$('#signOut').addEventListener('click', async event => {
  event.currentTarget.disabled = true;
  try {
    await signOutUser();
    Storage.prototype.removeItem.call(localStorage, 'vride-firebase-uid');
    sessionStorage.removeItem('vride-firebase-ready');
  } catch (reason) { showError(reason?.message); }
  finally { event.currentTarget.disabled = false; }
});

$('#import').addEventListener('click', async event => {
  if (!currentUser) return;
  const sourceValue = $('#source').value;
  const source = sourceValue === 'legacy' ? { type: 'legacy', id: null } : { type: 'account', id: sourceValue.slice('account:'.length) };
  if (source.type === 'account' && source.id !== currentUser.uid &&
      !window.confirm('This copies data from another account’s local browser cache into the signed-in account. Continue only if you control both accounts.')) return;
  event.currentTarget.disabled = true;
  error.textContent = '';
  status.textContent = 'Importing selected local items…';
  try {
    const result = await importLocalSource(currentUser.uid, source);
    const skipped = result.errors.length;
    status.textContent = `${result.imported.length} item(s) imported.${skipped ? ` ${skipped} item(s) were skipped; review the details below.` : ''}`;
    error.textContent = result.errors.map(item => `${item.key}: ${item.message}`).join('\n');
  } catch (reason) { showError(reason?.message); }
  finally { event.currentTarget.disabled = false; }
});

completeRedirectSignIn().catch(reason => showError(reason?.message));
onAuthStateChanged(auth, user => {
  render(user);
  if (user) location.replace('/ride.html');
}, reason => showError(reason?.message));
