import {
  anchorForQuote,
  createAgentWriter,
  createEntity,
  getEntity,
  guids,
  listAllScenes,
  listSignals,
} from '@charpentier/schema';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type * as Y from 'yjs';
import { startApp } from '../conformance/app-under-test';
import '../styles/base.css';
import { entry, key, menu, more, noMenu, opensThreeWays } from '../testing/thing-menus';

beforeEach(() => page.viewport(1440, 900));
afterEach(cleanup);

const point = (name: RegExp) => screen.getByRole('option', { name });

/** Two remarks on the text, one on no passage, and a proposed character. */
async function points() {
  const { docs, prefs, editor } = await startApp();
  await waitFor(() => expect(document.activeElement).toBe(editor));
  await userEvent.keyboard('Il pleuvait sur Nantes. Hélène était très triste.');
  const projectId = String(prefs.get('lastProjectId'));
  const root = docs.get(guids.project(projectId)) as Y.Doc;
  const scene = listAllScenes(root)[0];
  const sceneDoc = docs.get(guids.scene(projectId, scene?.id ?? '')) as Y.Doc;
  const writer = createAgentWriter(root, 'test');
  const remark = (quote: string, title: string) =>
    writer.raiseSignal({
      kind: 'craft',
      title,
      message: 'L’émotion est nommée plutôt que montrée.',
      textAnchor:
        anchorForQuote(sceneDoc, scene?.id ?? '', scene?.activeVariantId ?? '', quote) ?? undefined,
    });
  const rain = remark('Il pleuvait', 'La pluie');
  const sad = remark('très triste', 'La tristesse');
  writer.raiseSignal({
    kind: 'craft',
    title: 'Le rythme',
    message: 'Trois scènes de suite au port.',
  });
  const paul = writer.proposeEntity('characters', { name: 'Paul Vasseur' }, []);
  await userEvent.keyboard('{ControlOrMeta>}l{/ControlOrMeta}');
  await screen.findByRole('tab', { name: /Points à traiter/ });
  await waitFor(() => expect(document.activeElement).toBe(point(/La pluie/)));
  return { root, editor, rain, sad, paul };
}

describe('the menu of a point to deal with (docs/DESIGN.md §4.7)', () => {
  it('a remark: « ⋯ », right click and M, the same menu; its keys, as in the list', async () => {
    const { root, editor, rain, sad } = await points();
    await opensThreeWays({
      button: 'Actions de la remarque La tristesse',
      head: 'Remarque · La tristesse',
      target: () => point(/La tristesse/),
      content: [`Aller au passage ${key('Enter')}`, `Résolu ${key('r')}`, `Ignorer ${key('i')}`],
    });
    // Its line has the light: R, the menu closed, would act on it too.
    expect(point(/La tristesse/).getAttribute('aria-selected')).toBe('true');

    // While it is open the app's shortcuts wait, and what is around is inert.
    await userEvent.keyboard('m');
    const sheet = await menu('Remarque · La tristesse');
    await userEvent.keyboard('{ControlOrMeta>}j{/ControlOrMeta}');
    expect(screen.queryByRole('complementary', { name: 'Plan du manuscrit' })).toBeNull();
    expect(sheet.isConnected).toBe(true);
    await userEvent.keyboard('i');
    await noMenu();
    expect(listSignals(root, { state: 'dismissed' }).map((s) => s.id)).toEqual([sad]);
    // The neighbour has the focus.
    await waitFor(() => expect(document.activeElement?.getAttribute('data-point')).not.toBeNull());

    await userEvent.click(more('Actions de la remarque La pluie'));
    await userEvent.click(entry(await menu('Remarque · La pluie'), 'Aller au passage'));
    await noMenu();
    await waitFor(() =>
      expect(editor.querySelector('.ch-anchor')?.textContent).toBe('Il pleuvait'),
    );
    await userEvent.click(more('Actions de la remarque La pluie'));
    await userEvent.click(entry(await menu('Remarque · La pluie'), 'Résolu'));
    await noMenu();
    expect(listSignals(root, { state: 'resolved' }).map((s) => s.id)).toEqual([rain]);
  });

  it('a remark on no passage: the entry is inert and says why', async () => {
    await points();
    await userEvent.click(more('Actions de la remarque Le rythme'));
    const go = entry(await menu('Remarque · Le rythme'), 'Aller au passage');
    expect(go.getAttribute('aria-disabled')).toBe('true');
    expect(go.title).toBe('Cette remarque ne vise pas un passage du texte.');
  });

  it('a proposed sheet: open, validate, reject; its buttons stay', async () => {
    const { root, paul } = await points();
    const line = () => point(/Paul Vasseur/);
    within(line()).getByRole('button', { name: /^Valider/ });
    await opensThreeWays({
      button: 'Actions de la fiche Paul Vasseur',
      head: 'Fiche · Paul Vasseur',
      target: line,
      content: [`Ouvrir ${key('Enter')}`, `Valider ${key('v')}`, `Rejeter ${key('x')}`],
    });
    await userEvent.keyboard('m');
    await userEvent.click(entry(await menu('Fiche · Paul Vasseur'), 'Valider'));
    await noMenu();
    expect(getEntity(root, 'characters', paul)?.status).toBe('validated');
    expect(getEntity(root, 'characters', paul)?.fields['name']?.status).toBe('validated');

    const other = createAgentWriter(root, 'test').proposeEntity('characters', { name: 'Jean' }, []);
    await screen.findByRole('option', { name: /Jean/ });
    await userEvent.click(more('Actions de la fiche Jean'));
    await menu('Fiche · Jean');
    await userEvent.keyboard('x');
    await noMenu();
    expect(getEntity(root, 'characters', other)?.status).toBe('rejected');

    // A field proposed on a sheet of the author's: the same menu, on the field.
    const helene = createEntity(root, 'characters', { name: 'Hélène' });
    createAgentWriter(root, 'test').proposeField(
      { module: 'characters', entityId: helene, field: 'occupation' },
      'batelière',
      [],
    );
    await screen.findByRole('option', { name: /Hélène/ });
    await userEvent.click(point(/Hélène/), { button: 'right' });
    await userEvent.click(entry(await screen.findByRole('menu'), 'Ouvrir'));
    await noMenu();
    await screen.findByRole('article', { name: 'Hélène' });
  });
});
