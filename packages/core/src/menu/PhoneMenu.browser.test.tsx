import { cleanup, screen, waitFor } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startApp } from '../conformance/app-under-test';
import { settled } from '../conformance/screens';
import '../styles/base.css';
import { entry, menu, more, noMenu } from '../testing/thing-menus';

beforeEach(() => page.viewport(375, 740));
afterEach(async () => {
  cleanup();
  await page.viewport(1440, 900);
});

async function drawer() {
  const { editor } = await startApp();
  await waitFor(() => expect(document.activeElement).toBe(editor));
  await userEvent.keyboard('{ControlOrMeta>}j{/ControlOrMeta}');
  await screen.findByRole('tree', { name: 'Plan du manuscrit' });
  await settled();
  return screen.getByRole('treeitem', { name: 'Scène 1' });
}

const touch = (el: HTMLElement, type: string, x: number, y: number) =>
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      pointerType: 'touch',
      isPrimary: true,
      clientX: x,
      clientY: y,
    }),
  );

describe('the menu of a thing on a phone (docs/DESIGN.md §4.7)', () => {
  it('« ⋯ » always there, at 60 %; a sheet at the foot, 44 px entries, no keys', async () => {
    await drawer();
    const button = more('Actions de la scène Scène 1');
    await userEvent.hover(document.querySelector('.ch-nav-hint') as HTMLElement);
    expect(getComputedStyle(more('Actions du chapitre Chapitre 1')).opacity).toBe('0.6');
    await userEvent.click(button);
    const sheet = await menu('Scène · Scène 1');
    const box = sheet.getBoundingClientRect();
    expect([Math.round(box.left), Math.round(window.innerWidth - box.right)]).toEqual([16, 16]);
    expect(Math.round(window.innerHeight - box.bottom)).toBe(16);
    const open = entry(sheet, 'Ouvrir');
    expect(open.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(getComputedStyle(open.querySelector('kbd') as HTMLElement).display).toBe('none');
    // A tap elsewhere closes it.
    await userEvent.click(document.querySelector('.ch-app') as HTMLElement, {
      position: { x: 180, y: 8 },
    });
    await noMenu();
  });

  it('a long press is the right click; a finger that slips or leaves early is not', async () => {
    const line = await drawer();
    const at = line.getBoundingClientRect();
    const name = line.querySelector('.ch-nav-name') as HTMLElement;
    const [x, y] = [at.left + 30, at.top + 10];
    const wait = () => new Promise((r) => setTimeout(r, 700));

    touch(name, 'pointerdown', x, y);
    touch(name, 'pointermove', x, y + 30);
    await wait();
    expect(screen.queryByRole('menu')).toBeNull();
    touch(name, 'pointerdown', x, y);
    touch(name, 'pointerup', x, y);
    await wait();
    expect(screen.queryByRole('menu')).toBeNull();

    touch(name, 'pointerdown', x, y);
    await menu('Scène · Scène 1');
    // The finger leaves: nothing is pressed, the menu stays.
    const end = new Event('touchend', { bubbles: true, cancelable: true });
    name.dispatchEvent(end);
    expect(end.defaultPrevented).toBe(true);
    const later = new Event('touchend', { bubbles: true, cancelable: true });
    name.dispatchEvent(later);
    expect(later.defaultPrevented).toBe(false);
    expect(screen.queryByRole('menu')).not.toBeNull();
  });
});
