// Mockup over the running app (DESIGN 1.46): a word underlined by the language check, and its
// corrections opened by a click on it. `window.PASSAGE = { etat: 'survol' | 'corrections', mot }`.
(() => {
  const { etat = 'corrections', mot = 'remontaint' } = window.PASSAGE ?? {};
  const prose = document.querySelector('.ProseMirror');
  const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode()) && !node.data.includes(mot));
  if (!node) return;
  const at = node.data.indexOf(mot);
  const range = document.createRange();
  range.setStart(node, at);
  range.setEnd(node, at + mot.length);
  // ProseMirror puts its own DOM back: the word is marked by a CSS highlight, as a decoration would.
  const style = document.createElement('style');
  style.textContent = `::highlight(pied-mot){text-decoration:underline wavy var(--ch-mentor) 1px;text-underline-offset:4px;background:var(--ch-mentor-soft)}`;
  document.head.append(style);
  CSS.highlights.set('pied-mot', new Highlight(range));
  const word = range;
  if (etat !== 'corrections') return;
  const box = word.getBoundingClientRect();
  const sheet = document.createElement('div');
  sheet.className = 'ch-menu';
  sheet.setAttribute('role', 'menu');
  sheet.style.left = `${box.left - 8}px`;
  sheet.style.top = `${box.bottom + 6}px`;
  const item = (label, key, serif) =>
    `<div class="ch-menu-item" role="menuitem"${serif ? ' style="font:14px var(--ch-font-text)"' : ''}><span class="ch-menu-label">${label}</span>${key ? `<kbd>${key}</kbd>` : ''}</div>`;
  sheet.innerHTML = `
    <p class="ch-menu-head ch-label">Orthographe</p>
    <div class="ch-menu-group" role="group">
      ${item('remontaient', '', true)}${item('remontait', '', true)}${item('remontant', '', true)}
    </div>
    <div class="ch-menu-group" role="group">
      ${item('Ignorer', '')}${item('Ajouter au dictionnaire', '')}
    </div>`;
  document.body.append(sheet);
})();
