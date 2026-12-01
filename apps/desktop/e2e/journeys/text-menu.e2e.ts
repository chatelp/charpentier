import { afterEach, expect, it } from 'vitest';
import { cleanUp, folders, launch } from '../harness';

afterEach(cleanUp);

// DESIGN 1.39 (rule 1 of §5.0): the right click in the text opens the app's menu, never
// Electron's (which shows nothing at all), its formats one gesture away; « Coller » takes what
// the system's clipboard holds, as ⌘V does.
it('the right click in the text opens the app’s menu: italic, then a paste from the clipboard', async () => {
  const { app, window, editor } = await launch(folders());
  await editor.click();
  await window.keyboard.type('Il pleuvait sur Nantes.');
  const line = editor.locator('p').first();
  await line.dblclick({ position: { x: 30, y: 10 } });
  // (The page's selection, read in the page: Node knows no `document`.)
  const word = await window.evaluate(() =>
    String((globalThis as { getSelection?: () => unknown }).getSelection?.() ?? ''),
  );
  expect(word.trim()).not.toBe('');
  await line.click({ button: 'right', position: { x: 30, y: 10 } });
  const menu = window.getByRole('menu', { name: /^Texte · / });
  await menu.waitFor();
  await menu.getByRole('menuitemcheckbox', { name: /^Italique/ }).click();
  await expect.poll(() => editor.locator('em').textContent()).toBe(word.trim());

  // The clipboard of the system, written by another application.
  await app.evaluate(({ clipboard }) => clipboard.writeText(' Collé depuis ailleurs.'));
  await window.keyboard.press('End');
  await line.click({ button: 'right', position: { x: 4, y: 10 } });
  await menu.waitFor();
  await window.keyboard.press('End');
  await menu.getByRole('menuitem', { name: /^Coller/ }).click();
  await expect.poll(() => editor.textContent()).toContain('Collé depuis ailleurs.');
}, 90_000);
