// Single source of the user-visible Vride version. See AGENTS.md.
window.VRIDE_VERSION = '1.20270102.05';

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-vride-version]').forEach(element => {
    element.textContent = `v${window.VRIDE_VERSION}`;
  });
});
