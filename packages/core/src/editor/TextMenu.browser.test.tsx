import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatBinding } from '../commands/keybinding';
import { hostPrimary, startApp } from '../conformance/app-under-test';
import '../styles/base.css';

beforeEach(() => page.viewport(1280, 800));
afterEach(cleanup);

const key = (binding: string) => formatBinding(binding, hostPrimary);
const known = new Set(['il', 'pleuvait', 'sur', 'nantes', 'hier', 'et']);

async function writing(text = 'Il pleuvait sur Nantes hier.') {
  const { editor } = await startApp({
    platform: {
      spellcheck: {
        misspelled: async (words) => words.filter((w) => !known.has(w.toLowerCase())),
        suggest: async (word) => (word === 'pleuvai' ? ['pleuvait', 'pleurai'] : []),
      },
    },
  });
  await waitFor(() => expect(document.activeElement).toBe(editor));
  await userEvent.keyboard(text);
  return editor;
}

/** Selects `word` in the text, as a double click does. */
function select(editor: HTMLElement, word: string) {
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const at = node.textContent?.indexOf(word) ?? -1;
    if (at < 0) continue;
    const range = document.createRange();
    range.setStart(node, at);
    range.setEnd(node, at + word.length);
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return range.getBoundingClientRect();
  }
  throw new Error(word);
}

/** The end of the text's first paragraph. */
const endOf = (editor: HTMLElement) => {
  const box = (editor.querySelector('p') as HTMLElement).getBoundingClientRect();
  return new DOMRect(box.right - 6, box.top, 4, box.height);
};

/** The cursor at the end of the text, by a real click there. */
async function caretAtEnd(editor: HTMLElement) {
  const box = (editor.querySelector('p') as HTMLElement).getBoundingClientRect();
  await userEvent.click(editor.querySelector('p') as HTMLElement, {
    position: { x: box.width - 1, y: box.height / 2 },
  });
  await userEvent.keyboard('{End}');
  await waitFor(() => expect(document.getSelection()?.isCollapsed).toBe(true));
}

/** A right click on the middle of `box`, once the editor has read the page's selection. */
async function rightClick(box: DOMRect) {
  // (The editor reads a selection set in the page at its `selectionchange`, an event later.)
  await new Promise((resolve) => setTimeout(resolve, 50));
  const at = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const target = document.elementFromPoint(at.x, at.y) as HTMLElement;
  const event = new MouseEvent('contextmenu', {
    bubbles: true,
    cancelable: true,
    button: 2,
    clientX: at.x,
    clientY: at.y,
  });
  target.dispatchEvent(event);
  return { event, menu: await screen.findByRole('menu') };
}

const item = (menu: HTMLElement, name: string | RegExp) =>
  within(menu).getByRole('menuitem', { name });
const format = (menu: HTMLElement, name: string | RegExp) =>
  within(menu).getByRole('menuitemcheckbox', { name });

describe('the menu of the text (docs/DESIGN.md §4.1, 1.39)', () => {
  it('opens at the right click in the text, never the browser’s, with its groups in order', async () => {
    const editor = await writing();
    const { event, menu } = await rightClick(select(editor, 'Nantes'));
    expect(event.defaultPrevented).toBe(true);
    expect(menu.getAttribute('aria-label')).toBe('Texte · Scène 1');
    expect(
      [...menu.querySelectorAll('[role^="menuitem"]')].map(
        (m) => m.querySelector('.ch-menu-label')?.textContent,
      ),
    ).toEqual([
      'Italique',
      'Citation',
      'Insérer un séparateur',
      'Couper',
      'Copier',
      'Coller',
      'Scène…',
    ]);
    expect(format(menu, /Italique/).querySelector('kbd')?.textContent).toBe(key('Mod-i'));
    expect(item(menu, /Copier/).querySelector('kbd')?.textContent).toBe(key('Mod-c'));
  });

  it('puts the selection in italics, in one gesture, the focus and the selection back; checked, it takes them away', async () => {
    const editor = await writing();
    let { menu } = await rightClick(select(editor, 'Nantes'));
    expect(format(menu, /Italique/).getAttribute('aria-checked')).toBe('false');
    await userEvent.click(format(menu, /Italique/));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(editor.querySelector('em')?.textContent).toBe('Nantes');
    expect(document.activeElement).toBe(editor);
    expect(document.getSelection()?.toString()).toBe('Nantes');
    ({ menu } = await rightClick(select(editor, 'Nantes')));
    const checked = format(menu, /Italique/);
    expect(checked.getAttribute('aria-checked')).toBe('true');
    expect(checked.querySelector('.ch-menu-check')?.textContent).toBe('✓');
    await userEvent.click(checked);
    await waitFor(() => expect(editor.querySelector('em')).toBeNull());
  });

  it('makes the paragraph a quotation, and puts a separator after it, the cursor after the separator', async () => {
    const editor = await writing();
    let { menu } = await rightClick(select(editor, 'Nantes'));
    await userEvent.click(format(menu, /Citation/));
    await waitFor(() =>
      expect(editor.querySelector('blockquote')?.textContent).toContain('Nantes'),
    );
    ({ menu } = await rightClick(select(editor, 'pleuvait')));
    expect(format(menu, /Citation/).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(format(menu, /Citation/));
    await waitFor(() => expect(editor.querySelector('blockquote')).toBeNull());

    // The cursor at the paragraph's end (a real click), then the separator from the menu.
    await caretAtEnd(editor);
    ({ menu } = await rightClick(endOf(editor)));
    await userEvent.click(item(menu, /Insérer un séparateur/));
    await waitFor(() => expect(editor.querySelector('hr')).not.toBeNull());
    await userEvent.keyboard('Après.');
    expect(editor.lastElementChild?.textContent).toBe('Après.');
    expect(editor.firstElementChild?.textContent).toBe('Il pleuvait sur Nantes hier.');
  });

  it('cuts and copies the selection (the formats kept); « Couper » and « Copier » are inert without one', async () => {
    const editor = await writing();
    let copied = '';
    const take = (event: ClipboardEvent) => {
      copied = event.clipboardData?.getData('text/plain') ?? '';
    };
    window.addEventListener('copy', take);
    window.addEventListener('cut', take);
    try {
      let { menu } = await rightClick(select(editor, 'Nantes'));
      await userEvent.click(item(menu, /Copier/));
      await waitFor(() => expect(copied).toBe('Nantes'));
      expect(editor.textContent).toBe('Il pleuvait sur Nantes hier.');
      ({ menu } = await rightClick(select(editor, 'hier')));
      await userEvent.click(item(menu, /Couper/));
      await waitFor(() => expect(copied).toBe('hier'));
      await waitFor(() => expect(editor.textContent).toBe('Il pleuvait sur Nantes .'));
    } finally {
      window.removeEventListener('copy', take);
      window.removeEventListener('cut', take);
    }
    // Nothing selected: nothing to cut or copy, and it says why.
    await caretAtEnd(editor);
    const { menu } = await rightClick(endOf(editor));
    expect(item(menu, /Couper/).getAttribute('aria-disabled')).toBe('true');
    expect(item(menu, /Copier/).title).toBe('Sélectionnez d’abord le texte.');
  });

  it('pastes what the clipboard holds; a browser that refuses, it says how to paste instead', async () => {
    const editor = await writing();
    const clipboard = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
    try {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { readText: async () => ' Collé.' },
      });
      await caretAtEnd(editor);
      let { menu } = await rightClick(endOf(editor));
      await userEvent.click(item(menu, /Coller/));
      await waitFor(() => expect(editor.textContent).toBe('Il pleuvait sur Nantes hier. Collé.'));
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { readText: () => Promise.reject(new Error('refused')) },
      });
      ({ menu } = await rightClick(select(editor, 'Nantes')));
      await userEvent.click(item(menu, /Coller/));
      await screen.findByText(
        `Le navigateur n’a pas permis de coller depuis le menu. ${key('Mod-v')} colle ici.`,
      );
      expect(editor.textContent).toBe('Il pleuvait sur Nantes hier. Collé.');
    } finally {
      delete (navigator as { clipboard?: unknown }).clipboard;
      if (clipboard) Object.defineProperty(Navigator.prototype, 'clipboard', clipboard);
    }
  });

  it('opens the scene’s menu in its place from « Scène… », « ‹ Retour » at its head', async () => {
    const editor = await writing();
    const { menu } = await rightClick(select(editor, 'Nantes'));
    await userEvent.click(item(menu, /Scène…/));
    await waitFor(() => expect(menu.getAttribute('aria-label')).toBe('Scène · Scène 1'));
    expect(item(menu, /Renommer/)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(item(menu, 'Ouvrir')));
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(menu.getAttribute('aria-label')).toBe('Texte · Scène 1'));
    await waitFor(() => expect(document.activeElement).toBe(item(menu, /Scène…/)));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(document.activeElement).toBe(editor);
  });

  it('offers the corrections of a marked word, in the book’s font; one is chosen, the word is right', async () => {
    const editor = await writing('Il pleuvai sur Nantes.');
    await waitFor(
      () => expect(editor.querySelector('.ch-lang-spelling')?.textContent).toBe('pleuvai'),
      { timeout: 3000 },
    );
    const box = (editor.querySelector('.ch-lang-spelling') as HTMLElement).getBoundingClientRect();
    const { menu } = await rightClick(box);
    const group = within(menu).getByRole('group', { name: 'Corrections' });
    const suggestion = within(group).getByRole('menuitem', { name: 'pleuvait' });
    expect(suggestion.classList.contains('is-book')).toBe(true);
    within(group).getByRole('menuitem', { name: /^Ajouter .+pleuvai.+ au dictionnaire/ });
    await userEvent.click(suggestion);
    await waitFor(() => expect(editor.textContent).toBe('Il pleuvait sur Nantes.'));
  });
});

describe('the scene’s « ⋯ » in its header (docs/DESIGN.md §4.1, 1.39)', () => {
  it('has « Texte » first, then the scene’s menu; the format goes to the selection', async () => {
    const editor = await writing();
    select(editor, 'Nantes');
    const more = screen.getByRole('button', { name: 'Texte et actions de la scène Scène 1' });
    await userEvent.click(more);
    const menu = await screen.findByRole('menu', { name: 'Scène · Scène 1' });
    expect(within(menu).getAllByRole('group')[0]?.getAttribute('aria-label')).toBe('Texte');
    item(menu, /Renommer/);
    // None of the drawer's own keys, which do nothing here.
    expect(item(menu, /Renommer/).querySelector('kbd')).toBeNull();
    await userEvent.click(format(menu, /Italique/));
    await waitFor(() => expect(editor.querySelector('em')?.textContent).toBe('Nantes'));
    expect(document.activeElement).toBe(editor);
  });
});

describe('what the right click aims at, and what comes back (docs/DESIGN.md §4.1, 1.47)', () => {
  it('in the selection, the selection; out of it, the cursor at the point clicked first', async () => {
    const editor = await writing();
    select(editor, 'Nantes');
    // Out of the selection: on « pleuvait ».
    const { menu } = await rightClick(select(editor, 'pleuvait'));
    // (A real right click does not move the page's selection by itself: set it back.)
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(menu.isConnected).toBe(false);
    select(editor, 'Nantes');
    await waitFor(() => expect(document.getSelection()?.toString()).toBe('Nantes'));
    const box = (() => {
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      const node = walker.nextNode() as Text;
      const range = document.createRange();
      const at = node.data.indexOf('pleuvait') + 3;
      range.setStart(node, at);
      range.setEnd(node, at + 1);
      return range.getBoundingClientRect();
    })();
    const again = await rightClick(box);
    expect(document.getSelection()?.isCollapsed).toBe(true);
    expect(item(again.menu, /Copier/).getAttribute('aria-disabled')).toBe('true');
    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard('X');
    expect(editor.textContent).toBe('Il pleXuvait sur Nantes hier.');
  });

  it('« Coller » says it before anything, when the browser says it refuses', async () => {
    const editor = await writing();
    const permissions = navigator.permissions;
    try {
      Object.defineProperty(navigator, 'permissions', {
        configurable: true,
        value: { query: async () => ({ state: 'denied' }) },
      });
      const { menu } = await rightClick(select(editor, 'Nantes'));
      const paste = item(menu, /Coller/);
      expect(paste.getAttribute('aria-disabled')).toBe('true');
      expect(paste.title).toBe(
        `Le navigateur ne permet pas de coller depuis un menu\u00a0: ${key('Mod-v')} colle ici.`,
      );
    } finally {
      Object.defineProperty(navigator, 'permissions', { configurable: true, value: permissions });
    }
  });

  it('a word added to the dictionary says so, with « Annuler », which brings its underline back', async () => {
    const editor = await writing('Il pleuvai sur Nantes.');
    await waitFor(
      () => expect(editor.querySelector('.ch-lang-spelling')?.textContent).toBe('pleuvai'),
      { timeout: 3000 },
    );
    const box = (editor.querySelector('.ch-lang-spelling') as HTMLElement).getBoundingClientRect();
    const { menu } = await rightClick(box);
    await userEvent.click(item(menu, /^Ajouter .+pleuvai.+ au dictionnaire/));
    await waitFor(() => expect(editor.querySelector('.ch-lang-spelling')).toBeNull());
    const undo = await screen.findByRole('button', {
      name: 'Annuler l’ajout de « pleuvai » au dictionnaire du projet'.replace(/« | »/g, (m) =>
        m === '« ' ? '«\u00a0' : '\u00a0»',
      ),
    });
    await userEvent.click(undo);
    await waitFor(
      () => expect(editor.querySelector('.ch-lang-spelling')?.textContent).toBe('pleuvai'),
      { timeout: 3000 },
    );
  });
});
