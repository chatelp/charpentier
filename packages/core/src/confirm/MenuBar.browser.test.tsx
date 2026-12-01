import type { MenuService } from '@charpentier/platform';
import { guids, readOutline } from '@charpentier/schema';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type * as Y from 'yjs';
import { formatBinding } from '../commands/keybinding';
import { hostPrimary, startApp } from '../conformance/app-under-test';
import '../styles/base.css';

beforeEach(() => page.viewport(1280, 800));
afterEach(cleanup);

/** The Mac's menu bar, played by the test: it sends the commands chosen in it. */
async function withMenuBar() {
  let choose: (id: string) => void = () => {};
  const menu: MenuService = {
    set: () => {},
    onCommand: (listener) => {
      choose = listener;
      return () => {};
    },
  };
  const { editor, docs, prefs } = await startApp({ platform: { menu } });
  await waitFor(() => expect(document.activeElement).toBe(editor));
  await userEvent.keyboard('Il pleuvait.');
  const root = () => docs.get(guids.project(String(prefs.get('lastProjectId')))) as Y.Doc;
  const chapters = () => readOutline(root()).length;
  return { choose: (id: string) => choose(id), editor, chapters };
}
const plate = () =>
  screen.findByRole('button', { name: /^Confirmer\u00a0: chapitre et 1 scène à la corbeille/ });

describe('a question asked from the Mac’s menu bar takes the keyboard (docs/DESIGN.md §4.7, 1.48)', () => {
  it('the plate has the focus, with ⏎: ⏎ does it, and the focus goes back to the text', async () => {
    const { choose, chapters } = await withMenuBar();
    choose('trashChapter');
    const asked = await plate();
    await waitFor(() => expect(document.activeElement).toBe(asked));
    expect(asked.querySelector('kbd')?.textContent).toBe(formatBinding('Enter', hostPrimary));
    expect(chapters()).toBe(1);
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Texte de la scène' })).toBe(
        document.activeElement,
      ),
    );
    // The last chapter went: a new one to write in (DESIGN 1.37).
    await screen.findByText(/^Chapitre .+ et 1 scène mis à la corbeille\.$/);
  });

  it('another key forgets it and does what it does: a letter is written in the text', async () => {
    const { choose, editor, chapters } = await withMenuBar();
    choose('trashChapter');
    await waitFor(async () => expect(document.activeElement).toBe(await plate()));
    await userEvent.keyboard('x');
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Confirmer/ })).toBeNull());
    expect(editor.textContent).toBe('Il pleuvait.x');
    expect(chapters()).toBe(1);
  });

  it('Échap forgets it, closes nothing, and the focus is back in the text', async () => {
    const { choose, editor, chapters } = await withMenuBar();
    choose('trashChapter');
    await waitFor(async () => expect(document.activeElement).toBe(await plate()));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Confirmer/ })).toBeNull());
    expect(document.activeElement).toBe(editor);
    expect(chapters()).toBe(1);
  });

  it('a ⏎ still held from the menu does not confirm; the same entry chosen again does', async () => {
    const { choose, chapters } = await withMenuBar();
    choose('trashChapter');
    const asked = await plate();
    await waitFor(() => expect(document.activeElement).toBe(asked));
    asked.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true }),
    );
    expect(chapters()).toBe(1);
    expect(asked.isConnected).toBe(true);
    choose('trashChapter');
    await screen.findByText(/^Chapitre .+ et 1 scène mis à la corbeille\.$/);
  });
});
