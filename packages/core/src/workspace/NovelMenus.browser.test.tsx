import { activeVersionId, guids, listVersions } from '@charpentier/schema';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type * as Y from 'yjs';
import { startApp } from '../conformance/app-under-test';
import '../styles/base.css';
import { command, entry, key, menu, more, noMenu, opensThreeWays } from '../testing/thing-menus';

beforeEach(() => page.viewport(1440, 900));
afterEach(cleanup);

const sheet = () => screen.getByRole('dialog', { name: 'Le projet' });

/** The project's sheet: « Principale » and « Autre fin » (active), two other projects. */
async function projectSheet() {
  const { platform, docs, prefs, editor } = await startApp();
  await waitFor(() => expect(document.activeElement).toBe(editor));
  await platform.library.create({ title: 'La serre', kind: 'novel' });
  await new Promise((r) => setTimeout(r, 5));
  await platform.library.create({ title: 'Le phare', kind: 'novel' });
  const root = docs.get(guids.project(String(prefs.get('lastProjectId')))) as Y.Doc;
  await command('Nouvelle version de travail');
  await screen.findByRole('dialog', { name: 'Le projet' });
  await userEvent.keyboard('Autre fin{Enter}');
  await waitFor(() => expect(within(sheet()).getAllByRole('radio')).toHaveLength(2));
  await waitFor(() => expect(document.activeElement).toBe(version(/Autre fin/)));
  const titles = async () => (await platform.library.list()).map((p) => p.title).sort();
  return { root, editor, titles };
}

const version = (name: RegExp) => within(sheet()).getByRole('radio', { name });
const project = (name: RegExp) => within(sheet()).getByRole('button', { name });

describe('the menu of a working version, in the project’s sheet (docs/DESIGN.md §4.7)', () => {
  it('« ⋯ », right click and M, the same menu; Principale is never thrown away', async () => {
    const { root } = await projectSheet();
    await opensThreeWays({
      button: 'Actions de la version de travail Autre fin',
      head: 'Version de travail · Autre fin',
      target: () => version(/Autre fin/),
      // (The active one: nothing to pass to.)
      content: [`Renommer… ${key('r')}`, `Mettre à la corbeille ${key('Backspace')}`],
    });
    await opensThreeWays({
      button: 'Actions de la version de travail Principale',
      head: 'Version de travail · Principale',
      target: () => version(/Principale/),
      content: [`Passer à cette version ${key('Enter')}`, `Renommer… ${key('r')}`],
    });
    await userEvent.keyboard('m');
    await userEvent.click(
      entry(await menu('Version de travail · Principale'), 'Passer à cette version'),
    );
    await noMenu();
    expect(listVersions(root).find((v) => v.id === activeVersionId(root))?.isMain).toBe(true);
    expect(version(/Principale/).getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(version(/Principale/));

    // « Renommer… »: the field on the line, as R.
    await userEvent.click(more('Actions de la version de travail Autre fin'));
    await userEvent.click(entry(await menu('Version de travail · Autre fin'), 'Renommer…'));
    await noMenu();
    const field = await within(sheet()).findByRole('textbox', { name: 'Nom de la version' });
    await waitFor(() => expect(document.activeElement).toBe(field));
    await userEvent.fill(field, 'Fin à Nantes');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(version(/Fin à Nantes/)));
  });

  it('asks twice in the menu, then offers the way back; a click elsewhere only closes the menu', async () => {
    const { root } = await projectSheet();
    await userEvent.click(more('Actions de la version de travail Autre fin'));
    await menu('Version de travail · Autre fin');
    await userEvent.click(document.querySelector('.ch-app') as HTMLElement, {
      position: { x: 700, y: 500 },
    });
    await noMenu();
    expect(document.activeElement).toBe(version(/Autre fin/));

    await userEvent.keyboard('m');
    const opened = await menu('Version de travail · Autre fin');
    await userEvent.click(entry(opened, 'Mettre à la corbeille'));
    const asking = entry(opened, /^Confirmer\u00a0: version/);
    expect(asking.classList.contains('is-lit')).toBe(true);
    expect(sheet().textContent).not.toContain('Confirmer');
    expect(listVersions(root)).toHaveLength(2);
    await userEvent.click(asking);
    await noMenu();
    expect(listVersions(root)).toHaveLength(1);
    expect(sheet()).toBeTruthy();
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Annuler la mise à la corbeille de la version Autre fin',
      }),
    );
    expect(listVersions(root)).toHaveLength(2);
  });
});

describe('the menu of another project, in the project’s sheet (docs/DESIGN.md §4.7)', () => {
  it('« ⋯ », right click and M, the same menu; only the key that acts there', async () => {
    await projectSheet();
    await opensThreeWays({
      button: 'Actions du projet Le phare',
      head: 'Projet · Le phare',
      target: () => project(/^Le phare/),
      content: [`Ouvrir ${key('Enter')}`, 'Renommer…', 'Mettre à la corbeille'],
    });
    await userEvent.keyboard('m');
    await userEvent.click(entry(await menu('Projet · Le phare'), 'Ouvrir'));
    await waitFor(() => expect(document.title).toContain('Le phare'));
  });

  it('renames it on its line, and puts it in the trash at the second press, with the way back', async () => {
    const { titles } = await projectSheet();
    await userEvent.click(more('Actions du projet Le phare'));
    await userEvent.click(entry(await menu('Projet · Le phare'), 'Renommer…'));
    const field = await within(sheet()).findByRole('textbox', { name: 'Titre du projet' });
    await waitFor(() => expect(document.activeElement).toBe(field));
    // Échap cancels on the line, and the sheet stays.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(project(/^Le phare/)));
    await userEvent.keyboard('m');
    await userEvent.click(entry(await menu('Projet · Le phare'), 'Renommer…'));
    await userEvent.fill(
      await within(sheet()).findByRole('textbox', { name: 'Titre du projet' }),
      'Le grand phare',
    );
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(project(/^Le grand phare/)));
    expect(await titles()).toEqual(['La serre', 'Le grand phare', 'Mon projet']);

    await userEvent.keyboard('m');
    const opened = await menu('Projet · Le grand phare');
    await userEvent.click(entry(opened, 'Mettre à la corbeille'));
    expect(await titles()).toHaveLength(3);
    await userEvent.click(
      entry(opened, /^Confirmer\u00a0: projet «\u00a0Le grand phare\u00a0» à la corbeille/),
    );
    await noMenu();
    await waitFor(async () => expect(await titles()).toEqual(['La serre', 'Mon projet']));
    await waitFor(() => expect(document.activeElement).toBe(project(/^La serre/)));
    await screen.findByText(/^Projet .+ mis à la corbeille\.$/);
    await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
    await waitFor(async () =>
      expect(await titles()).toEqual(['La serre', 'Le grand phare', 'Mon projet']),
    );
    await waitFor(() => expect(document.activeElement).toBe(project(/^Le grand phare/)));
  });
});
