/* =========================================================
   Workspace shell for the board.
   Loads BEFORE script.js: it decides which workspace the board
   belongs to, seeds a blank one, and paints the switcher bar.
   ========================================================= */

(function () {
  if (!window.OpStore) return;

  const session = OpStore.requireAuth();
  if (!session) return;

  /* ---------- resolve the active workspace ---------- */
  let id = OpStore.activeId();

  if (!id) {
    // no ?ws= — fall back to whatever the session last opened
    const latest = OpStore.list().sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (!latest) { location.replace(OpStore.urls.workspaces); return; }
    id = latest.id;
    OpStore.setActiveWorkspace(id);
    history.replaceState(null, '', location.pathname + '?ws=' + encodeURIComponent(id));
  }

  const ws = OpStore.get(id);
  if (!ws) { location.replace(OpStore.urls.workspaces); return; }

  /* ---------- blank boards ---------- */
  // Write empty values for every seeded field BEFORE script.js reads them,
  // so a "blank" workspace opens on a clean sheet instead of the template.
  if (ws.blank && localStorage.getItem(OpStore.ns('seeded')) === null) {
    document.querySelectorAll('textarea.describe[data-key]').forEach((t) => {
      localStorage.setItem(OpStore.ns(t.dataset.key), '');
    });
    document.querySelectorAll('[data-edit-key]').forEach((t) => {
      // inline-editable static text lives under the "text:" sub-namespace
      localStorage.setItem(OpStore.ns('text:' + t.dataset.editKey), '');
    });
    if (localStorage.getItem(OpStore.ns('apps')) === null) {
      localStorage.setItem(OpStore.ns('apps'), '[]');
    }
    localStorage.setItem(OpStore.ns('seeded'), '1');
  }

  /* ---------- keep "last opened" fresh ---------- */
  OpStore.touch(ws.id);
  window.addEventListener('pagehide', () => OpStore.touch(ws.id));

  /* ---------- top bar ---------- */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const back = el('a', 'ws-bar__back', '\u2190 Workspaces');
  back.href = OpStore.urls.workspaces;

  const name = el('span', 'ws-bar__name', ws.name);

  const right = el('div', 'ws-bar__right');

  const switcher = el('select', 'ws-bar__switch');
  switcher.title = 'Switch workspace';
  OpStore.list()
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((w) => {
      const opt = el('option', null, w.name);
      opt.value = w.id;
      if (w.id === ws.id) opt.selected = true;
      switcher.appendChild(opt);
    });
  switcher.addEventListener('change', () => {
    if (switcher.value && switcher.value !== ws.id) OpStore.open(switcher.value);
  });

  const newBtn = el('a', 'ws-bar__btn', '+ New workspace');
  newBtn.href = OpStore.urls.workspaces + '?new=1';

  const out = el('button', 'ws-bar__btn', 'Sign out');
  out.type = 'button';
  out.addEventListener('click', () => OpStore.signOut());

  const bar = el('div', 'ws-bar');
  bar.append(back, name, right);
  right.append(switcher, newBtn, out);
  document.body.prepend(bar);

  // The board binds wheel/drag/dblclick on window for zoom + pan.
  // Swallow those on the bar so the switcher stays usable.
  ['pointerdown', 'dblclick'].forEach((type) =>
    bar.addEventListener(type, (e) => e.stopPropagation())
  );
  bar.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
})();
