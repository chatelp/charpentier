import {
  addInterviewMessage,
  agentOrigin,
  agentWriteNote,
  AUTHOR,
  authorWriteNote,
  findNote,
  guids,
  listNotes,
  listTrashedNotes,
} from '@charpentier/schema';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type * as Y from 'yjs';
import { startApp } from '../conformance/app-under-test';
import '../styles/base.css';
import { entry, key, labels, menu, more, noMenu, opensThreeWays } from '../testing/thing-menus';

beforeEach(() => page.viewport(1440, 900));
afterEach(cleanup);

const NANTES = '/memories/projet/a-reprendre/ce-qui-attend-helene.md';
const LOST = '/memories/projet/histoire/le-grand-pere.md';

const note = (title: RegExp) => screen.getByRole('article', { name: title });

/** The Carnet: two notes of the Compagnon's (the exchange of one is gone), one of the author's. */
async function notebook() {
  const { docs, prefs, editor } = await startApp();
  await waitFor(() => expect(document.activeElement).toBe(editor));
  const mentor = docs.get(guids.mentor(String(prefs.get('lastProjectId')))) as Y.Doc;
  const origin = agentOrigin('interview');
  const answer = addInterviewMessage(
    mentor,
    { role: 'compagnon', text: 'Je le note : un acheteur, ou son frère Paul.', mode: 'free' },
    origin,
  );
  agentWriteNote(
    mentor,
    { path: NANTES, text: '# Ce qui attend Hélène\nUn acheteur, ou son frère.', sources: [answer] },
    origin,
  );
  agentWriteNote(
    mentor,
    { path: LOST, text: '# Le grand-père\nMarinier de Loire.', sources: ['gone'] },
    origin,
  );
  authorWriteNote(
    mentor,
    { path: '/memories/auteur/accompagnement/une-question.md', text: '# Une question\nÀ la fois.' },
    AUTHOR,
  );
  await userEvent.keyboard('{ControlOrMeta>}7{/ControlOrMeta}');
  await screen.findByRole('heading', { level: 2, name: 'Carnet' });
  await waitFor(() => expect(document.activeElement).toBe(note(/Ce qui attend/)));
  return { mentor };
}

describe('the menu of a note of the Carnet (docs/DESIGN.md §4.7)', () => {
  it('« ⋯ », right click and M, the same menu; the buttons of the note stay', async () => {
    const { mentor } = await notebook();
    within(note(/Ce qui attend/)).getByRole('button', { name: /^Corriger/ });
    await opensThreeWays({
      button: 'Actions de la note Ce qui attend Hélène',
      head: 'Note · Ce qui attend Hélène',
      target: () => note(/Ce qui attend/),
      content: [
        `Corriger ${key('Enter')}`,
        `Garder telle quelle ${key('v')}`,
        `Voir l’échange ${key('o')}`,
        'Déplacer vers «\u00a0Vous\u00a0»',
        `Mettre à la corbeille ${key('Backspace')}`,
      ],
    });
    // The key shown acts on the note.
    await userEvent.keyboard('m');
    await menu('Note · Ce qui attend Hélène');
    await userEvent.keyboard('v');
    await noMenu();
    expect(findNote(mentor, NANTES)).toMatchObject({ by: 'author', authorship: 'kept' });
    // Kept: the Compagnon's no more, nothing to keep.
    await userEvent.keyboard('m');
    let sheet = await menu('Note · Ce qui attend Hélène');
    expect(labels(sheet)).not.toContain('Garder telle quelle');
    await userEvent.click(entry(sheet, 'Corriger'));
    const title = await screen.findByRole('textbox', { name: 'Titre de la note' });
    await waitFor(() => expect(document.activeElement).toBe(title));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(note(/Ce qui attend/)));
    await userEvent.keyboard('m');
    sheet = await menu('Note · Ce qui attend Hélène');
    await userEvent.click(entry(sheet, 'Voir l’échange'));
    await screen.findByText(/vient de ce message/);
  });

  it('an exchange no longer in the thread is inert and says it; the author’s own note has none', async () => {
    await notebook();
    await userEvent.click(more('Actions de la note Le grand-père'));
    let sheet = await menu('Note · Le grand-père');
    const exchange = entry(sheet, 'Voir l’échange');
    expect(exchange.getAttribute('aria-disabled')).toBe('true');
    expect(exchange.title).toBe('L’échange d’où vient cette note n’est plus dans le fil.');
    await userEvent.keyboard('{Escape}');
    await noMenu();
    await userEvent.click(more('Actions de la note Une question'));
    sheet = await menu('Note · Une question');
    expect(labels(sheet)).toEqual([
      'Corriger',
      'Déplacer vers «\u00a0Ce projet\u00a0»',
      'Mettre à la corbeille',
    ]);
  });

  it('moves a note to the other notebook, and it keeps the focus', async () => {
    const { mentor } = await notebook();
    await userEvent.click(more('Actions de la note Le grand-père'));
    await userEvent.click(
      entry(await menu('Note · Le grand-père'), 'Déplacer vers «\u00a0Vous\u00a0»'),
    );
    await noMenu();
    expect(listNotes(mentor).find((n) => n.text.startsWith('# Le grand-père'))).toMatchObject({
      path: '/memories/auteur/histoire/le-grand-pere.md',
      by: 'author',
    });
    const vous = screen.getByRole('region', { name: 'Vous' });
    within(vous).getByRole('article', { name: /Le grand-père/ });
    await waitFor(() => expect(document.activeElement).toBe(note(/Le grand-père/)));
  });

  it('goes to the trash at once, said by its name with « Annuler », which brings it back', async () => {
    const { mentor } = await notebook();
    await userEvent.click(more('Actions de la note Ce qui attend Hélène'));
    await userEvent.click(
      entry(await menu('Note · Ce qui attend Hélène'), 'Mettre à la corbeille'),
    );
    await noMenu();
    expect(listTrashedNotes(mentor)).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(note(/Le grand-père/)));
    await screen.findByText(/^Note .+ mise à la corbeille\.$/);
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Annuler la mise à la corbeille de la note Ce qui attend Hélène',
      }),
    );
    expect(listTrashedNotes(mentor)).toHaveLength(0);
    await waitFor(() => expect(document.activeElement).toBe(note(/Ce qui attend/)));
    // By its key, the same.
    await userEvent.keyboard('{Backspace}');
    expect(listTrashedNotes(mentor)).toHaveLength(1);
    await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
    await waitFor(() => expect(listTrashedNotes(mentor)).toHaveLength(0));
  });
});
