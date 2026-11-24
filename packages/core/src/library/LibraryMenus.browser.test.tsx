import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startApp } from '../conformance/app-under-test';
import '../styles/base.css';
import { entry, key, menu, more, noMenu, opensThreeWays } from '../testing/thing-menus';

beforeEach(() => page.viewport(1440, 900));
afterEach(cleanup);

const option = (name: RegExp) => screen.getByRole('option', { name });

/** The library, with « Mon projet » (open) and « La serre ». */
async function library() {
  const { platform, editor } = await startApp();
  await waitFor(() => expect(document.activeElement).toBe(editor));
  await platform.library.create({ title: 'La serre', kind: 'novel' });
  await userEvent.keyboard('{ControlOrMeta>}o{/ControlOrMeta}');
  await screen.findByRole('heading', { name: 'Bibliothèque' });
  await waitFor(() => expect(document.activeElement).toBe(option(/Mon projet/)));
  const titles = async () => (await platform.library.list()).map((p) => p.title).sort();
  return { titles };
}

describe('the menu of a project, in the library (docs/DESIGN.md §4.7)', () => {
  it('« ⋯ », right click and M, the same menu; the buttons of the card stay', async () => {
    await library();
    within(option(/La serre/)).getByRole('button', { name: /^Ouvrir/ });
    await opensThreeWays({
      button: 'Actions du projet La serre',
      head: 'Projet · La serre',
      target: () => option(/La serre/),
      content: [
        `Ouvrir ${key('Enter')}`,
        `Renommer… ${key('r')}`,
        `Mettre à la corbeille ${key('Backspace')}`,
      ],
    });
    expect(option(/La serre/).getAttribute('aria-selected')).toBe('true');
    // What is around is inert while it is open: a click elsewhere only closes it.
    await userEvent.keyboard('m');
    await menu('Projet · La serre');
    expect(screen.getByText('Bibliothèque').closest('[inert]')).not.toBeNull();
    await userEvent.click(document.body, { position: { x: 20, y: 20 } });
    await noMenu();
    expect(document.activeElement).toBe(option(/La serre/));
  });

  it('renames and opens from the menu', async () => {
    const { titles } = await library();
    await userEvent.click(more('Actions du projet La serre'));
    await userEvent.click(entry(await menu('Projet · La serre'), 'Renommer…'));
    await noMenu();
    const field = await screen.findByRole('textbox', { name: 'Titre du projet' });
    await waitFor(() => expect(document.activeElement).toBe(field));
    await userEvent.fill(field, 'La grande serre');
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('option', { name: /La grande serre/ });
    expect(await titles()).toEqual(['La grande serre', 'Mon projet']);

    await userEvent.click(more('Actions du projet La grande serre'));
    await userEvent.click(entry(await menu('Projet · La grande serre'), 'Ouvrir'));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Bibliothèque' })).toBeNull());
    await waitFor(() => expect(document.title).toContain('La grande serre'));
  });

  it('asks twice in the menu before a project goes; Échap forgets, the next one closes', async () => {
    const { titles } = await library();
    await userEvent.click(more('Actions du projet La serre'));
    const sheet = await menu('Projet · La serre');
    await userEvent.click(entry(sheet, 'Mettre à la corbeille'));
    const asking = entry(sheet, /^Confirmer\u00a0: projet «\u00a0La serre\u00a0» à la corbeille/);
    expect(asking.classList.contains('is-lit')).toBe(true);
    expect(asking.textContent).toMatch(/3\u00a0s$/);
    // Only the menu asks: the card's button does not move under it.
    expect(option(/La serre/).textContent).not.toContain('Confirmer');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(entry(sheet, 'Mettre à la corbeille')).toBeTruthy());
    await userEvent.keyboard('{Escape}');
    await noMenu();
    expect(await titles()).toEqual(['La serre', 'Mon projet']);

    // Two presses of the key shown, and it goes; a held key is one press.
    await userEvent.keyboard('m');
    await menu('Projet · La serre');
    await userEvent.keyboard('{Backspace>4/}');
    expect(await titles()).toEqual(['La serre', 'Mon projet']);
    await userEvent.keyboard('{Backspace}');
    await noMenu();
    await waitFor(async () => expect(await titles()).toEqual(['Mon projet']));
    await waitFor(() => expect(document.activeElement).toBe(option(/Mon projet/)));
    // At the foot of the library, as today.
    await screen.findByRole('button', { name: 'Corbeille (1)' });
  });
});
