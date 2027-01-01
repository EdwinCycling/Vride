// Match the short landscape layout in ride-hud-layout.css.
export function isCompactHudDock(width, height) {
  return width >= 540 && width <= 900 && height <= 520;
}

// Keep the footer independent of its own measured height during pagination.
export function compactHudPanelBudget(height) {
  return Math.min(144, Math.max(86, Math.floor(height * .26)));
}

// Rows stay in order. A section's heading is counted again on each page.
export function paginateHudSections(sections, capacity) {
  const pages = [];
  let page = [], used = 0, previous = -1;
  for (const [sectionIndex, section] of sections.entries()) {
    for (const [rowIndex, height] of section.rows.entries()) {
      let cost = height + (previous === sectionIndex ? section.gap : section.overhead);
      if (page.length && used + cost > capacity + .5) {
        pages.push(page);
        page = [];
        used = 0;
        previous = -1;
        cost = height + section.overhead;
      }
      page.push({ sectionIndex, rowIndex });
      used += cost;
      previous = sectionIndex;
    }
  }
  if (page.length) pages.push(page);
  return pages;
}

const hiddenClass = 'hud-page-hidden';
const height = node => node.getBoundingClientRect().height;
const marginHeight = node => {
  const style = getComputedStyle(node);
  return height(node) + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
};

function makePager(panel, onChange) {
  const nav = document.createElement('nav');
  const translate = key => globalThis.window?.ICSA_I18N?.t(key) || key;
  nav.className = 'hud-pager';
  nav.setAttribute('aria-label', translate('Ride panel pages'));
  nav.hidden = true;
  nav.innerHTML = '<button type="button">‹</button><span aria-live="polite"></span><button type="button">›</button>';
  nav.children[0].setAttribute('aria-label', translate('Previous page'));
  nav.children[2].setAttribute('aria-label', translate('Next page'));
  nav.children[0].addEventListener('click', () => onChange(-1));
  nav.children[2].addEventListener('click', () => onChange(1));
  panel.append(nav);
  return nav;
}

// Fit either the pacer list or the race sections to the space left in its
// dock. Page controls appear only when all rows cannot fit at once.
export function fitHudPanel(panel, available, state, schedule) {
  const pager = state.pager ||= makePager(panel, direction => {
    state.index = (state.index + direction + state.count) % state.count;
    schedule();
  });
  pager.hidden = true;
  for (const node of panel.querySelectorAll('.' + hiddenClass)) node.classList.remove(hiddenClass);
  panel.classList.toggle('hud-panel-condensed', available < 160);
  const list = panel.querySelector('#pacerRows');
  const nodes = list ? [list] : [...panel.querySelectorAll(':scope > .race-hud__section, :scope > .race-hud__draft, :scope > .race-hud__finish')];
  const sections = nodes.filter(node => !node.hidden && getComputedStyle(node).display !== 'none').map(node => {
    const listNode = list ? list : node.querySelector(':scope > ul, :scope > ol');
    const rows = listNode ? [...listNode.children] : [];
    if (!rows.length) return { node, rows: [node], overhead: 0, gap: 0, whole: true };
    const gap = parseFloat(getComputedStyle(listNode).rowGap) || 0;
    const overhead = Math.max(0, marginHeight(node) - rows.reduce((sum, row) => sum + height(row), 0) - gap * (rows.length - 1));
    return { node, rows, overhead, gap, whole: false };
  });
  const fullHeight = height(panel);
  if (fullHeight <= available + .5 || !sections.length) {
    state.index = 0;
    state.count = 1;
    return;
  }
  const base = fullHeight - sections.reduce((sum, section) => sum + section.overhead +
    section.rows.reduce((n, row) => n + (section.whole ? marginHeight(row) : height(row)), 0) +
    section.gap * (section.rows.length - 1), 0);
  pager.hidden = false;
  const capacity = Math.max(0, available - base - marginHeight(pager));
  const pages = paginateHudSections(sections.map(section => ({
    overhead: section.overhead, gap: section.gap,
    rows: section.rows.map(row => section.whole ? marginHeight(row) : height(row))
  })), capacity);
  state.count = Math.max(1, pages.length);
  state.index = Math.min(state.index || 0, state.count - 1);
  if (state.count === 1) { pager.hidden = true; return; }
  const selected = new Set((pages[state.index] || []).map(({sectionIndex, rowIndex}) => sectionIndex + ':' + rowIndex));
  sections.forEach((section, sectionIndex) => {
    let visible = false;
    section.rows.forEach((row, rowIndex) => {
      const show = selected.has(sectionIndex + ':' + rowIndex);
      visible ||= show;
      row.classList.toggle(hiddenClass, !show);
    });
    section.node.classList.toggle(hiddenClass, !visible);
  });
  pager.children[1].textContent = (state.index + 1) + ' / ' + state.count;
}
