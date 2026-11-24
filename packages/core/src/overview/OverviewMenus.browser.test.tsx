import { createChapter, createScene, getScene, guids, readOutline } from '@charpentier/schema';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type * as Y from 'yjs';
import { listenToCommands, startApp } from '../conformance/app-under-test';
import '../styles/base.css';
import {
  answer,
  command,
  entry,
  key,
  labels,
  menu,
  more,
  noMenu,
  opensThreeWays,
} from '../testing/thing-menus';

beforeEach(() => page.viewport(1440, 900));
afterEach(cleanup);

/** « Chapitre 1 » (Scène 1, with text and a variant « Sombre », the open one) and « Deux » (B, C). */
async function overview() {
  const { docs, prefs, editor } = await startApp();
  await waitFor(() => expect(document.activeElement).toBe(editor));
  await userEvent.keyboard('Il pleuvait sur Nantes.');
  await userEvent.keyboard('{ControlOrMeta>}s{/ControlOrMeta}');
  await screen.findByText('Point de restauration créé.');
  await command('Nouvelle variante (copie');
  await answer('Sombre');
  const root = docs.get(guids.project(String(prefs.get('lastProjectId')))) as Y.Doc;
  const two = createChapter(root, { title: 'Deux' });
  createScene(root, { chapterId: two, title: 'B' });
  createScene(root, { chapterId: two, title: 'C' });
  await userEvent.keyboard('{ControlOrMeta>}{Shift>}p{/Shift}{/ControlOrMeta}');
  await screen.findByRole('region', { name: 'Vue d’ensemble du manuscrit' });
  await waitFor(() => expect(document.activeElement).toBe(card('I.1 Scène 1')));
  const outline = () =>
    readOutline(root).map((c) => `${c.title}: ${c.scenes.map((s) => s.title).join(', ')}`);
  return { root, outline };
}

const card = (name: string) => screen.getByRole('article', { name });
const head = (name: string) => screen.getByRole('heading', { level: 3, name: new RegExp(name) });

describe('the menu of a thing, in the overview (docs/DESIGN.md §4.7)', () => {
  it('a scene card: « ⋯ », right click and M, the same menu; only the keys that act there', async () => {
    const { outline } = await overview();
    await opensThreeWays({
      button: 'Actions de la scène B',
      head: 'Scène · B',
      target: () => card('II.1 B'),
      content: [
        `Ouvrir ${key('Enter')}`,
        'Renommer…',
        'Nouvelle scène après',
        'Nouvelle variante (copie)',
        'Créer un point de restauration',
        `Monter ${key('Alt-ArrowUp')}`,
        `Descendre ${key('Alt-ArrowDown')}`,
        'Déplacer vers le chapitre…',
        'Mettre à la corbeille',
      ],
    });
    // In the card's corner, always at its place, under nothing.
    const corner = more('Actions de la scène B').getBoundingClientRect();
    const box = card('II.1 B').getBoundingClientRect();
    expect(Math.round(box.right - corner.right)).toBe(6);
    expect(Math.round(corner.top - box.top)).toBe(6);

    // It acts, and the card has the focus again.
    await userEvent.click(more('Actions de la scène B'));
    await userEvent.click(entry(await menu('Scène · B'), 'Descendre'));
    await noMenu();
    expect(outline()).toEqual(['Chapitre 1: Scène 1', 'Deux: C, B']);
    await waitFor(() => expect(document.activeElement).toBe(card('II.2 B')));
    // The last scene: inert, and it says why.
    await userEvent.keyboard('m');
    const down = entry(await menu('Scène · B'), 'Descendre');
    expect(down.getAttribute('aria-disabled')).toBe('true');
    expect(down.title).toBe('C’est déjà la dernière scène.');
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    await noMenu();
    expect(outline()).toEqual(['Chapitre 1: Scène 1', 'Deux: B, C']);
  });

  it('the open scene’s card shows the keys of its commands; a new scene takes the light', async () => {
    const { outline } = await overview();
    const heard = listenToCommands();
    await userEvent.click(more('Actions de la scène Scène 1'));
    const sheet = await menu('Scène · Scène 1');
    const point = entry(sheet, 'Créer un point de restauration');
    expect(point.querySelector('kbd')?.textContent).toBe(key('Mod-s'));
    expect(point.dataset['command']).toBe('createCheckpoint');
    expect(labels(sheet)).toContain('Changer de variante…');
    await userEvent.click(point);
    await noMenu();
    await waitFor(() =>
      expect(heard.take()).toEqual([{ id: 'createCheckpoint', from: 'control' }]),
    );
    heard.stop();

    await userEvent.click(more('Actions de la scène B'));
    await userEvent.click(entry(await menu('Scène · B'), 'Nouvelle scène après'));
    await answer('Entre');
    expect(outline()).toEqual(['Chapitre 1: Scène 1', 'Deux: B, Entre, C']);
    await waitFor(() => expect(document.activeElement).toBe(card('II.2 Entre')));
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(outline()).toEqual(['Chapitre 1: Scène 1', 'Deux: B, C, Entre']);
  });

  it('asks twice before a scene that has text goes, then offers the way back; the neighbour has the focus', async () => {
    const { outline } = await overview();
    await userEvent.click(more('Actions de la scène Scène 1'));
    const sheet = await menu('Scène · Scène 1');
    await userEvent.click(entry(sheet, 'Mettre à la corbeille'));
    const asking = entry(sheet, /^Confirmer\u00a0: scène et ses 2 variantes à la corbeille/);
    expect(asking.classList.contains('is-lit')).toBe(true);
    expect(outline()).toEqual(['Chapitre 1: Scène 1', 'Deux: B, C']);
    // Échap forgets, and the menu stays; the next one closes it.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(entry(sheet, 'Mettre à la corbeille')).toBeTruthy());
    await userEvent.click(entry(sheet, 'Mettre à la corbeille'));
    await userEvent.click(entry(sheet, /^Confirmer/));
    await noMenu();
    expect(outline()).toEqual(['Chapitre 1: ', 'Deux: B, C']);
    // Nothing else in its column: its chapter's name.
    await waitFor(() => expect(document.activeElement).toBe(head('Chapitre 1')));
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Annuler la mise à la corbeille de la scène Scène 1',
      }),
    );
    expect(outline()).toEqual(['Chapitre 1: Scène 1', 'Deux: B, C']);
  });

  it('a chapter’s name: ↑ from its first card reaches it, its menu is the drawer’s, without keys', async () => {
    const { outline } = await overview();
    await opensThreeWays({
      button: 'Actions du chapitre Deux',
      head: 'Chapitre · Deux',
      target: () => head('Deux'),
      content: [
        'Renommer…',
        'Nouvelle scène dans ce chapitre',
        'Nouveau chapitre après',
        'Monter',
        'Descendre',
        'Avis sur tout le chapitre',
        'Bilan du chapitre',
        'Mettre à la corbeille',
      ],
    });
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(document.activeElement).toBe(card('II.1 B')));
    await userEvent.keyboard('{ArrowUp}');
    await waitFor(() => expect(document.activeElement).toBe(head('Deux')));
    // There, no key acts on a card that has not the light.
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}r{Enter}');
    expect(outline()).toEqual(['Chapitre 1: Scène 1', 'Deux: B, C']);
    expect(document.activeElement).toBe(head('Deux'));

    await userEvent.keyboard('m');
    const sheet = await menu('Chapitre · Deux');
    expect(entry(sheet, 'Descendre').title).toBe('C’est déjà le dernier chapitre.');
    expect(entry(sheet, 'Bilan du chapitre').title).toBe(
      'Le Compagnon n’est pas disponible dans cette version.',
    );
    await userEvent.click(entry(sheet, 'Monter'));
    await noMenu();
    expect(outline()).toEqual(['Deux: B, C', 'Chapitre 1: Scène 1']);
    await waitFor(() => expect(document.activeElement).toBe(head('Deux')));

    await userEvent.keyboard('m');
    const again = await menu('Chapitre · Deux');
    await userEvent.click(entry(again, 'Mettre à la corbeille'));
    await userEvent.click(entry(again, /^Confirmer\u00a0: chapitre et 2 scènes à la corbeille/));
    await noMenu();
    expect(outline()).toEqual(['Chapitre 1: Scène 1']);
    await waitFor(() => expect(document.activeElement).toBe(head('Chapitre 1')));
    await screen.findByRole('button', { name: 'Annuler la mise à la corbeille du chapitre Deux' });
  });

  it('the chips of the strip: a variant, of the open scene and of another one', async () => {
    const { root } = await overview();
    const strip = screen.getByRole('contentinfo', { name: /Variantes et restauration/ });
    const chip = (name: string) => within(strip).getByRole('button', { name });
    await opensThreeWays({
      button: 'Actions de la variante Variante 1',
      head: 'Variante · Variante 1',
      target: () => chip('Variante 1'),
      content: [
        `Lire cette variante ${key('Enter')}`,
        'Renommer…',
        'Nouvelle variante à partir de celle-ci',
        'Mettre à la corbeille',
      ],
    });
    await userEvent.keyboard('m');
    await userEvent.click(entry(await menu('Variante · Variante 1'), 'Lire cette variante'));
    await noMenu();
    const sceneId = () => readOutline(root)[0]?.scenes[0]?.id ?? '';
    expect(getScene(root, sceneId())?.activeVariantId).toBe(
      getScene(root, sceneId())?.variants[0]?.id,
    );
    expect(document.activeElement).toBe(chip('Variante 1'));

    // A scene that is not the open one: what its chips do is done to it.
    await userEvent.click(card('II.1 B'));
    const only = await screen.findByRole('button', { name: 'Actions de la variante Variante 1' });
    await userEvent.click(only);
    let sheet = await menu('Variante · Variante 1');
    const trash = entry(sheet, 'Mettre à la corbeille');
    expect(trash.getAttribute('aria-disabled')).toBe('true');
    expect(trash.title).toBe('Une scène garde au moins une variante.');
    await userEvent.click(entry(sheet, 'Renommer…'));
    await answer('Au présent');
    const b = () => readOutline(root)[1]?.scenes[0];
    expect(b()?.variants.map((v) => v.name)).toEqual(['Au présent']);
    expect(getScene(root, sceneId())?.variants.map((v) => v.name)).toContain('Sombre');

    // Its active variant, copied: that scene opens first, as the command acts on the open scene.
    await userEvent.click(more('Actions de la variante Au présent'));
    sheet = await menu('Variante · Au présent');
    await userEvent.click(entry(sheet, 'Nouvelle variante à partir de celle-ci'));
    await answer('Au passé');
    expect(b()?.variants.map((v) => v.name)).toEqual(['Au présent', 'Au passé']);
    await waitFor(() => expect(document.title).toBe('Mon projet — B (Au passé)'));

    // To the trash at once, with the way back; the scene's card has the focus.
    await userEvent.click(
      await screen.findByRole('button', { name: 'Actions de la variante Au passé' }),
    );
    await userEvent.click(entry(await menu('Variante · Au passé'), 'Mettre à la corbeille'));
    await noMenu();
    expect(b()?.variants.map((v) => v.name)).toEqual(['Au présent']);
    await screen.findByRole('button', {
      name: 'Annuler la mise à la corbeille de la variante Au passé',
    });
    await waitFor(() => expect(document.activeElement).toBe(card('II.1 B')));
  });

  it('trashes a variant of a scene that is not the open one', async () => {
    const { root } = await overview();
    // B is opened, then « Scène 1 » is selected in the overview: not the open one any more.
    await userEvent.click(more('Actions de la scène B'));
    await userEvent.click(entry(await menu('Scène · B'), 'Créer un point de restauration'));
    await waitFor(() => expect(document.title).toBe('Mon projet — B'));
    await userEvent.click(card('I.1 Scène 1'));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Actions de la variante Sombre' }),
    );
    const sheet = await menu('Variante · Sombre');
    const doomed = entry(sheet, 'Mettre à la corbeille');
    expect(doomed.hasAttribute('aria-disabled')).toBe(false);
    await userEvent.click(doomed);
    await noMenu();
    expect(readOutline(root)[0]?.scenes[0]?.variants).toHaveLength(1);
    expect(document.title).toBe('Mon projet — B');
    await screen.findByText(/Variante « Sombre » mise à la corbeille/);
  });

  it('a restore point: preview, restore, a variant of it, and no trash', async () => {
    await overview();
    const strip = screen.getByRole('contentinfo', { name: /Variantes et restauration/ });
    // The point is the first variant's: that one is read.
    await userEvent.click(within(strip).getByRole('button', { name: 'Variante 1' }));
    const point = await within(strip).findByRole('button', { name: /^Aujourd.*· Point manuel/ });
    const button = point.parentElement?.querySelector('.ch-more');
    const name = (button?.getAttribute('aria-label') ?? '').replace(
      'Actions du point de restauration ',
      '',
    );
    await opensThreeWays({
      button: `Actions du point de restauration ${name}`,
      head: `Point de restauration · ${name}`,
      target: () => point,
      content: [
        `Voir l’aperçu ${key('Enter')}`,
        'Restaurer',
        `En faire une variante ${key('Shift-Enter')}`,
      ],
    });
    await userEvent.keyboard('m');
    await userEvent.click(entry(await menu(`Point de restauration · ${name}`), 'Voir l’aperçu'));
    const preview = await screen.findByRole('dialog', { name: /^Aujourd/ });
    await waitFor(() => expect(document.activeElement).toBe(preview));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(point));
    // The key shown acts on the chip, and in the menu (not the entry that has the focus).
    await userEvent.keyboard('m');
    await menu(`Point de restauration · ${name}`);
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    await noMenu();
    await screen.findByText(/^Variante « .* » créée\.$/);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement?.closest('.ch-overview')).not.toBeNull());
  });
});
