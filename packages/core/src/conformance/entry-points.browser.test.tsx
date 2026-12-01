import { cleanup } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, expect, it } from 'vitest';
import { createWorkspaceRegistry } from '../commands/workspace-commands';
import '../styles/base.css';
import { hostPrimary } from './app-under-test';
import { ENTRY_TO_MAKE, WITHOUT_BUTTON } from './entry-rules';
import { SCREENS, settled } from './screens';

afterEach(cleanup);

function visible(el: Element): boolean {
  const box = el.getBoundingClientRect();
  if (box.width < 1 || box.height < 1) return false;
  for (let node: Element | null = el; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0')
      return false;
  }
  return true;
}

/** The commands whose control the author can see and click on this screen. */
async function entriesOnScreen(): Promise<Set<string>> {
  const found = new Set<string>();
  for (const el of [...document.querySelectorAll('[data-command]')]) {
    if (el.closest('[aria-hidden="true"], [inert]')) continue;
    if (!visible(el)) {
      // Shown when the mouse comes over its line?
      const line = el.parentElement?.closest('li, [role="radio"], [role="option"], article, tr');
      if (line && visible(line)) await userEvent.hover(line);
      if (!visible(el)) continue;
    }
    for (const id of (el.getAttribute('data-command') ?? '').split(/\s+/)) if (id) found.add(id);
  }
  return found;
}

// DESIGN §5.0, rule 1: everything is found with the mouse, on the thing. Every command of
// the registry has a control the author sees and clicks (marked `data-command`), on at least
// one of the app's screens; the command line and the Mac's menu bar do not count.
it('every command has a visible entry, the validated rare ones aside', async () => {
  await page.viewport(1440, 900);
  const found = new Set<string>();
  for (const open of Object.values(SCREENS)) {
    await open();
    await settled();
    for (const id of await entriesOnScreen()) found.add(id);
    cleanup();
  }
  const ids = createWorkspaceRegistry(hostPrimary, []).ids();
  // The lists name commands that exist.
  expect(Object.keys(WITHOUT_BUTTON).filter((id) => !ids.includes(id))).toEqual([]);
  expect(ENTRY_TO_MAKE.filter((id) => !ids.includes(id))).toEqual([]);
  // A control marked with a command that does not exist is a mistake.
  expect([...found].filter((id) => !ids.includes(id))).toEqual([]);
  const missing = ids.filter((id) => !found.has(id) && !(id in WITHOUT_BUTTON));
  // Exactly the entries still to make: a new command without a button fails here, and so
  // does a line left in the list once its entry exists.
  expect(missing.sort()).toEqual([...ENTRY_TO_MAKE].sort());
}, 120_000);
