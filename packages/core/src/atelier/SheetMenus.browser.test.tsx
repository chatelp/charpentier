import {
  createAgentWriter,
  createEntity,
  getEntity,
  guids,
  listEntities,
} from '@charpentier/schema';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type * as Y from 'yjs';
import { startApp } from '../conformance/app-under-test';
import '../styles/base.css';
import { entry, key, menu, noMenu, opensThreeWays } from '../testing/thing-menus';

beforeEach(() => page.viewport(1440, 900));
afterEach(cleanup);

const mod = (keys: string) => `{ControlOrMeta>}${keys}{/ControlOrMeta}`;
/** The « ⋯ » of a line of the list (the open sheet's head has one too). */
const more = (name: string) =>
  within(screen.getByRole('listbox', { name: 'Personnages' })).getByRole('button', { name });
/** Listed in the order of their creation. */
const later = () => new Promise((r) => setTimeout(r, 5));
const option = (name: RegExp | string) => screen.getByRole('option', { name });

/** Three characters: Hélène and Jeanne, the author's, and Paul, proposed by the Compagnon. */
async function characters() {
  const { docs, prefs, editor } = await startApp();
  await waitFor(() => expect(document.activeElement).toBe(editor));
  const root = docs.get(guids.project(String(prefs.get('lastProjectId')))) as Y.Doc;
  const helene = createEntity(root, 'characters', { name: 'Hélène Varenne' });
  await later();
  const jeanne = createEntity(root, 'characters', { name: 'Jeanne' });
  await later();
  const paul = createAgentWriter(root, 'bottom-up').proposeEntity(
    'characters',
    { name: 'Paul Vasseur', residence: 'Anneau B' },
    [],
  );
  return { root, editor, helene, jeanne, paul };
}

describe('the menu of a sheet (docs/DESIGN.md §4.7)', () => {
  it('in the list: « ⋯ », right click and M, the same menu, with the list’s keys', async () => {
    const { root, helene } = await characters();
    await userEvent.keyboard(mod('2'));
    await screen.findByRole('option', { name: /Hélène/ });
    await opensThreeWays({
      button: () => more('Actions de la fiche Hélène Varenne'),
      head: 'Fiche · Hélène Varenne',
      target: () => option('Hélène Varenne'),
      content: [`Ouvrir ${key('Enter')}`, `Mettre à la corbeille ${key('Backspace')}`],
    });
    // The menu of another line: that one takes the light, its keys are its own.
    await userEvent.click(more('Actions de la fiche Jeanne'));
    await menu('Fiche · Jeanne');
    expect(option(/Jeanne/).getAttribute('aria-selected')).toBe('true');
    await userEvent.keyboard('{Escape}');
    await noMenu();
    expect(document.activeElement).toBe(option(/Jeanne/));

    // « Ouvrir »: into its sheet.
    await userEvent.keyboard('m');
    await userEvent.click(entry(await menu('Fiche · Jeanne'), 'Ouvrir'));
    await noMenu();
    await waitFor(() =>
      expect(document.activeElement?.closest('article')?.getAttribute('aria-label')).toBe('Jeanne'),
    );

    // To the trash at once, with the way back; the neighbour has the focus.
    option(/Hélène/).focus();
    await userEvent.click(more('Actions de la fiche Hélène Varenne'));
    await userEvent.click(entry(await menu('Fiche · Hélène Varenne'), 'Mettre à la corbeille'));
    await noMenu();
    expect(getEntity(root, 'characters', helene)).toBeUndefined();
    await waitFor(() => expect(document.activeElement).toBe(option(/Jeanne/)));
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Annuler la mise à la corbeille de la fiche Hélène Varenne',
      }),
    );
    expect(getEntity(root, 'characters', helene)).toBeDefined();
  });

  it('a proposed sheet is validated or rejected from its menu', async () => {
    const { root, paul } = await characters();
    await userEvent.keyboard(mod('2'));
    await screen.findByRole('option', { name: /Paul/ });
    await opensThreeWays({
      button: () => more('Actions de la fiche Paul Vasseur'),
      head: 'Fiche · Paul Vasseur',
      target: () => option(/Paul/),
      content: [
        `Ouvrir ${key('Enter')}`,
        `Valider ${key('v')}`,
        `Rejeter ${key('x')}`,
        `Mettre à la corbeille ${key('Backspace')}`,
      ],
    });
    // The key shown acts, on this sheet.
    await userEvent.keyboard('m');
    await menu('Fiche · Paul Vasseur');
    await userEvent.keyboard('v');
    await noMenu();
    expect(getEntity(root, 'characters', paul)?.status).toBe('validated');
    expect(getEntity(root, 'characters', paul)?.fields['name']?.status).toBe('validated');
    expect(getEntity(root, 'characters', paul)?.fields['residence']?.status).toBe('proposed');
    expect(document.activeElement).toBe(option(/Paul/));

    const other = createAgentWriter(root, 'bottom-up').proposeEntity(
      'characters',
      { name: 'Le passeur' },
      [],
    );
    await screen.findByRole('option', { name: /Le passeur/ });
    await userEvent.click(more('Actions de la fiche Le passeur'));
    await userEvent.click(entry(await menu('Fiche · Le passeur'), 'Rejeter'));
    await noMenu();
    expect(getEntity(root, 'characters', other)?.status).toBe('rejected');
    await waitFor(() => expect(document.activeElement).toBe(option(/Paul/)));

    // Rejected and shown: « Reprendre », as its line says.
    await userEvent.keyboard('{Shift>}X{/Shift}');
    await screen.findByRole('option', { name: /Le passeur/ });
    await userEvent.click(more('Actions de la fiche Le passeur'));
    await userEvent.click(entry(await menu('Fiche · Le passeur'), 'Reprendre'));
    await noMenu();
    expect(getEntity(root, 'characters', other)?.status).toBe('proposed');
  });

  it('what is not a sheet of its own (the structure’s model) only opens', async () => {
    await characters();
    await userEvent.keyboard(mod('3'));
    await screen.findByRole('option', { name: 'Modèle narratif' });
    await userEvent.click(option('Modèle narratif'), { button: 'right' });
    const sheet = await menu('Fiche · Modèle narratif');
    expect(within(sheet).getAllByRole('menuitem')).toHaveLength(1);
    await userEvent.click(entry(sheet, 'Ouvrir'));
    await noMenu();
    // No sheet of an entity, no « ⋯ » at its head.
    expect(document.querySelector('.ch-sheet-head .ch-more')).toBeNull();
  });

  it('at the head of the open sheet, without keys; a tab stop, which has the focus again', async () => {
    const { root, paul } = await characters();
    await userEvent.keyboard(mod('2'));
    await userEvent.click(await screen.findByRole('option', { name: /Paul/ }));
    const sheet = await screen.findByRole('article', { name: 'Paul Vasseur' });
    const button = within(sheet).getByRole('button', { name: 'Actions de la fiche Paul Vasseur' });
    expect(button.tabIndex).toBe(0);
    expect(button.title).toBe('Actions');
    await userEvent.click(button);
    let opened = await menu('Fiche · Paul Vasseur');
    expect(opened.querySelectorAll('kbd')).toHaveLength(0);
    expect(
      within(opened)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual(['Valider', 'Rejeter', 'Mettre à la corbeille']);
    await userEvent.keyboard('{Escape}');
    await noMenu();
    expect(document.activeElement).toBe(button);
    await userEvent.keyboard('{Enter}');
    await menu('Fiche · Paul Vasseur');
    await userEvent.keyboard('{Escape}');
    await noMenu();
    await userEvent.click(within(sheet).getByRole('heading', { name: 'Paul Vasseur' }), {
      button: 'right',
    });
    opened = await menu('Fiche · Paul Vasseur');
    await userEvent.click(entry(opened, 'Mettre à la corbeille'));
    await noMenu();
    expect(getEntity(root, 'characters', paul)).toBeUndefined();
    // Back in the list, on the neighbour.
    await waitFor(() => expect(document.activeElement).toBe(option(/Jeanne/)));
  });

  it('at the head of the sheet beside the text, which closes when its sheet leaves', async () => {
    const { root, editor, helene } = await characters();
    await userEvent.keyboard('Ce soir-là, Hélène attendait.');
    await waitFor(() => expect(editor.querySelector('.ch-who')).not.toBeNull());
    await userEvent.click(editor.querySelector('.ch-who') as HTMLElement);
    const panel = await screen.findByRole('complementary', { name: 'Fiche' });
    const button = within(panel).getByRole('button', {
      name: 'Actions de la fiche Hélène Varenne',
    });
    // Beside the close cross, not under it.
    const cross = panel.querySelector('.ch-close')?.getBoundingClientRect() as DOMRect;
    const box = button.getBoundingClientRect();
    expect(box.right <= cross.left || box.top >= cross.bottom).toBe(true);
    await userEvent.click(button);
    await userEvent.click(entry(await menu('Fiche · Hélène Varenne'), 'Mettre à la corbeille'));
    await noMenu();
    expect(listEntities(root, 'characters').map((e) => e.id)).not.toContain(helene);
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Fiche' })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(editor));
  });
});
