import {
  addInterviewMessage,
  agentOrigin,
  authorWriteNote,
  createAgentWriter,
  guids,
} from '@charpentier/schema';
import type { Platform, SyncService } from '@charpentier/platform';
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect } from 'vitest';
import type * as Y from 'yjs';
import { createFakeCompagnon } from '../testing/fake-compagnon';
import { waitClock } from '../mentor/answer-wait';
import { hostPrimary, startApp } from './app-under-test';

const mod = hostPrimary === 'Meta' ? 'Meta' : 'Control';
const chord = (keys: string) => `{${mod}>}${keys}{/${mod}}`;

async function command(title: string) {
  await userEvent.keyboard(chord('k'));
  await screen.findByRole('dialog', { name: 'Ligne de commande' });
  await userEvent.keyboard(`${title}{Enter}`);
}

/** The command line asks for a name: the answer. */
async function answer(text: string) {
  await screen.findByRole('dialog', { name: 'Ligne de commande' });
  await userEvent.keyboard(`${chord('a')}${text}{Enter}`);
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Ligne de commande' })).toBeNull(),
  );
}

/** The entry points fade while the author types: the mouse brings them back. */
async function mouseBack() {
  window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 4, movementY: 2 }));
  await waitFor(() => expect(document.querySelector('.ch-app[data-typing]')).toBeNull());
}

/** A project with something in it: two chapters, three scenes, a variant, a restore point. */
async function written(options: Parameters<typeof startApp>[0] = {}) {
  const app = await startApp(options);
  await waitFor(() => expect(document.activeElement).toBe(app.editor));
  await userEvent.keyboard('Hélène attache la barque au quai de la Fosse.');
  await command('Créer un point de restauration');
  await command('Nouvelle scène');
  await answer('La maison');
  await userEvent.keyboard('La maison du père sent le goudron.');
  await command('Nouveau chapitre');
  await answer('Le fleuve');
  await userEvent.keyboard('La Loire monte depuis trois jours.');
  await command('Nouvelle variante (copie');
  await answer('Au présent');
  await mouseBack();
  return app;
}

async function drawerOpen() {
  await userEvent.keyboard(chord('j'));
  await screen.findByRole('complementary', { name: 'Plan du manuscrit' });
  await mouseBack();
}

/** The settings, on a section, with what the platform brings for it. */
async function settingsAt(section: string, platform: Partial<Platform> = {}) {
  await written({ platform });
  await command('Réglages de l');
  const rail = await screen.findByRole('listbox', { name: 'Sections des réglages' });
  await userEvent.click(within(rail).getByRole('option', { name: new RegExp(`^${section}`) }));
  await screen.findByRole('region', { name: section });
  await mouseBack();
}

/** A sync service, signed in or not; nothing reaches a server. */
function fakeSync(signedIn: boolean): SyncService {
  return {
    status: () => (signedIn ? 'synced' : 'off'),
    onStatusChange: () => () => {},
    account: async () =>
      signedIn ? { server: 'https://ecrire.example.org', email: 'auteur@example.org' } : null,
    signIn: async () => 'ok',
    signOut: async () => {},
    devices: async () => [],
    revokeDevice: async () => true,
    openAdmin: async () => 'opened',
  };
}

/** The views fade in: what is measured is the screen once it has stopped moving. */
export async function settled() {
  await waitFor(() => {
    const moving = document
      .getAnimations()
      .filter(
        (a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity,
      );
    expect(moving).toHaveLength(0);
  });
}

/**
 * The states of the app a conformance test walks through (docs/PLAN.md 7.6): each starts a new
 * app and brings it where the author can be. A screen added to the app gets its line here.
 */
export const SCREENS: Readonly<Record<string, () => Promise<unknown>>> = {
  'writing, at rest': () => written(),
  'the manuscript drawer': async () => {
    await written();
    await userEvent.keyboard(chord('j'));
    await screen.findByRole('complementary', { name: 'Plan du manuscrit' });
  },
  'the menu of a scene': async () => {
    await written();
    await userEvent.keyboard(chord('j'));
    await screen.findByRole('complementary', { name: 'Plan du manuscrit' });
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la scène La maison' }));
    await screen.findByRole('menu', { name: 'Scène · La maison' });
  },
  'the menu of the text, a word selected': async () => {
    await written();
    const editor = screen.getByRole('textbox', { name: 'Texte de la scène' });
    // The first word selected in the text (the locators of the test tool cannot name a line of
    // this editor), then a right click on it.
    editor.focus();
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    const first = walker.nextNode();
    if (!first?.textContent) throw new Error('no text');
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(first, first.textContent.indexOf(' '));
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(range);
    await waitFor(() => expect(document.getSelection()?.toString()).toBe(range.toString()));
    const box = range.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    document.elementFromPoint(x, y)?.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: x,
        clientY: y,
      }),
    );
    await screen.findByRole('menu', { name: /^Texte · / });
  },
  'the menu of the scene, from its header': async () => {
    await written();
    await userEvent.click(screen.getByRole('button', { name: /^Texte et actions de la scène / }));
    await screen.findByRole('menu', { name: /^Scène · / });
  },
  'the status line after a trash': async () => {
    await written();
    await userEvent.keyboard(chord('j'));
    await screen.findByRole('complementary', { name: 'Plan du manuscrit' });
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la scène La maison' }));
    await screen.findByRole('menu', { name: 'Scène · La maison' });
    await userEvent.click(screen.getByRole('menuitem', { name: /^Mettre à la corbeille/ }));
    // The scene has text: a second press (DESIGN §4.7, rule 5).
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /^Confirmer\u00a0: scène de/ }),
    );
    await screen.findByRole('button', {
      name: 'Annuler la mise à la corbeille de la scène La maison',
    });
  },
  'a scene with text, waiting for its second press in its menu': async () => {
    await written();
    await userEvent.keyboard(chord('j'));
    await screen.findByRole('complementary', { name: 'Plan du manuscrit' });
    await userEvent.click(screen.getByRole('button', { name: 'Actions de la scène La maison' }));
    await screen.findByRole('menu', { name: 'Scène · La maison' });
    await userEvent.click(screen.getByRole('menuitem', { name: /^Mettre à la corbeille/ }));
    await screen.findByRole('menuitem', { name: /^Confirmer\u00a0: scène de/ });
  },
  'the status line, asking for the second press of a chapter': async () => {
    await written();
    await userEvent.keyboard(chord('j'));
    await screen.findByRole('complementary', { name: 'Plan du manuscrit' });
    screen.getByRole('treeitem', { name: /Le fleuve/ }).focus();
    await userEvent.keyboard('{Backspace}');
    await screen.findByRole('button', { name: /^Confirmer\u00a0: chapitre et 1 scène/ });
  },
  'the trash at the foot of the drawer, unfolded': async () => {
    await written();
    await userEvent.keyboard(chord('j'));
    await screen.findByRole('complementary', { name: 'Plan du manuscrit' });
    screen.getByRole('treeitem', { name: 'Chapitre 1' }).focus();
    await userEvent.keyboard('{Backspace}');
    await screen.findByRole('button', { name: /^Confirmer/ });
    await userEvent.keyboard('{Backspace}');
    await userEvent.click(await screen.findByRole('button', { name: 'Corbeille, 1 élément' }));
    await screen.findByRole('button', { name: 'Remettre Chapitre 1' });
    await mouseBack();
  },
  'the trash of the characters, unfolded': async () => {
    await written();
    await command('Nouveau personnage');
    await answer('Hélène');
    const list = await screen.findByRole('listbox', { name: 'Personnages' });
    (await within(list).findByRole('option', { name: /Hélène/ })).focus();
    await userEvent.keyboard('{Backspace}');
    await userEvent.click(await screen.findByRole('button', { name: 'Corbeille, 1 élément' }));
    await screen.findByRole('button', { name: 'Remettre Hélène' });
  },
  'the trash of the versions, unfolded': async () => {
    await written();
    await command('Nouvelle version de travail');
    const sheet = await screen.findByRole('dialog', { name: 'Le projet' });
    await userEvent.type(
      await within(sheet).findByRole('textbox', { name: 'Nom de la version' }),
      'Autre fin{Enter}',
    );
    await waitFor(() => expect(within(sheet).getAllByRole('radio')).toHaveLength(2));
    (within(sheet).getAllByRole('radio')[1] as HTMLElement).focus();
    await userEvent.keyboard('{Backspace}');
    await within(sheet).findByRole('button', { name: /^Confirmer/ });
    await userEvent.keyboard('{Backspace}');
    await userEvent.click(
      await within(sheet).findByRole('button', { name: 'Versions de travail à la corbeille (1)' }),
    );
    await within(sheet).findByRole('button', { name: 'Remettre Autre fin' });
  },
  'the Compagnon panel': async () => {
    await written();
    await userEvent.keyboard(chord('l'));
    await screen.findByRole('tab', { name: /Points à traiter/ });
  },
  'the Compagnon panel, a proposed sheet to deal with': async () => {
    const { docs, prefs } = await written();
    const root = docs.get(guids.project(String(prefs.get('lastProjectId')))) as Y.Doc;
    createAgentWriter(root, 'test').proposeEntity('characters', { name: 'Paul' }, []);
    createAgentWriter(root, 'test').raiseSignal({ kind: 'craft', message: 'Le rythme.' });
    await userEvent.keyboard(chord('l'));
    await screen.findByRole('option', { name: /Paul/ });
  },
  // Waiting for his answer, long enough for « Arrêter » to be in plain sight (DESIGN 1.34).
  'the conversation, waiting for the Compagnon': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await command('Parler au Compagnon');
    await screen.findByRole('textbox', { name: 'Votre question au Compagnon' });
    const now = waitClock.now;
    waitClock.now = () => now() - 31_000;
    await userEvent.keyboard('Que veut Hélène ?{Enter}');
    waitClock.now = now;
    await screen.findByText('C’est plus long que d’habitude.', { exact: false });
  },
  'the interview, its answer stopped': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await userEvent.keyboard(chord('0'));
    await screen.findByRole('textbox', { name: 'Parlez de votre projet…' });
    await userEvent.keyboard('Hélène est batelière.{Enter}');
    await screen.findByRole('status', { name: 'Le Compagnon réfléchit…' });
    await userEvent.keyboard(chord('.'));
    await screen.findByRole('button', { name: 'Envoyer à nouveau' });
  },
  'the interview, guided, a question asked': async () => {
    const { docs, prefs } = await written({ platform: { agents: createFakeCompagnon().agents } });
    const mentor = docs.get(guids.mentor(String(prefs.get('lastProjectId')))) as Y.Doc;
    addInterviewMessage(
      mentor,
      {
        role: 'compagnon',
        text: '',
        mode: 'guided',
        section: 'meta',
        question: 'En une phrase, qui veut quoi ?',
        why: 'Le pitch dit ce que le roman promet au lecteur.',
      },
      agentOrigin('interview'),
    );
    await userEvent.keyboard(chord('0'));
    await userEvent.click(await screen.findByRole('button', { name: /Dirigé/i }));
    await screen.findByText('En une phrase, qui veut quoi ?');
  },
  'the display sheet': async () => {
    await written();
    await userEvent.click(screen.getByTitle(/^Affichage/));
    await screen.findByRole('dialog', { name: 'Affichage' });
  },
  'the project sheet': async () => {
    await written();
    await command('Nouvelle version de travail');
    const sheet = await screen.findByRole('dialog', { name: 'Le projet' });
    await userEvent.keyboard('Fin à Nantes{Enter}');
    await waitFor(() => expect(sheet.querySelectorAll('[role=radio]')).toHaveLength(2));
  },
  'the overview': async () => {
    await written();
    await userEvent.keyboard(chord('{Shift>}p{/Shift}'));
    await waitFor(() => expect(document.querySelector('.ch-overview')).not.toBeNull());
  },
  'the project sheet, with other projects': async () => {
    const { platform } = await written();
    await platform.library.create({ title: 'La serre', kind: 'novel' });
    await userEvent.click(screen.getByRole('button', { name: /renommer, changer de projet/ }));
    await screen.findByRole('button', { name: 'Actions du projet La serre' });
  },
  'the menu of a card, in the overview': async () => {
    await written();
    await userEvent.keyboard(chord('{Shift>}p{/Shift}'));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Actions de la scène La maison' }),
    );
    await screen.findByRole('menu', { name: 'Scène · La maison' });
  },
  'the Atelier, a character': async () => {
    await written();
    await command('Nouveau personnage');
    await answer('Hélène Varenne');
    await waitFor(() => expect(document.querySelector('.ch-atelier')).not.toBeNull());
  },
  'the Atelier, the notebook': async () => {
    await written();
    await userEvent.keyboard(chord('7'));
    await waitFor(() => expect(document.querySelector('.ch-atelier')).not.toBeNull());
  },
  'the Carnet, a note': async () => {
    const { docs, prefs } = await written();
    const mentor = docs.get(guids.mentor(String(prefs.get('lastProjectId')))) as Y.Doc;
    authorWriteNote(mentor, {
      path: '/memories/projet/histoire/le-fleuve.md',
      text: '# Le fleuve\nIl monte depuis trois jours.',
    });
    await userEvent.keyboard(chord('7'));
    await screen.findByRole('article', { name: /Le fleuve/ });
  },
  'the settings': async () => {
    await written();
    await command('Réglages de l');
    await waitFor(() => expect(document.querySelector('.ch-aset-group')).not.toBeNull());
  },
  // ─── The menus of the drawer's things, the Compagnon there to be asked (rule 1) ───
  'the menu of a chapter, the Compagnon there': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await drawerOpen();
    await userEvent.click(screen.getByRole('button', { name: 'Actions du chapitre Chapitre 1' }));
    await screen.findByRole('menu', { name: 'Chapitre · Chapitre 1' });
  },
  'the menu of the last chapter, the Compagnon there': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await drawerOpen();
    await userEvent.click(screen.getByRole('button', { name: 'Actions du chapitre Le fleuve' }));
    await screen.findByRole('menu', { name: 'Chapitre · Le fleuve' });
  },
  'the menu of a variant': async () => {
    await written();
    await drawerOpen();
    await userEvent.click(
      screen.getByRole('button', { name: 'Actions de la variante Au présent' }),
    );
    await screen.findByRole('menu', { name: 'Variante · Au présent' });
  },
  'the menu of the manuscript, the Compagnon there': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await drawerOpen();
    await userEvent.click(screen.getByRole('button', { name: /^Actions du manuscrit/ }));
    await screen.findByRole('menu', { name: /^Manuscrit · / });
  },
  'the menu of a restore point, in the drawer': async () => {
    await written();
    await drawerOpen();
    const [first] = await screen.findAllByRole('button', {
      name: /^Actions du point de restauration/,
    });
    if (first) await userEvent.click(first);
    await screen.findByRole('menu', { name: /^Point de restauration · / });
  },
  'the Compagnon panel, the Compagnon there': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await userEvent.keyboard(chord('l'));
    await screen.findByRole('tab', { name: /Points à traiter/ });
  },
  // ─── The Atelier's other rails ───
  'the Atelier, the structure, the Compagnon there': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await userEvent.keyboard(chord('3'));
    await screen.findByRole('listbox', { name: 'Structure' });
  },
  'the Atelier, the rules of the world': async () => {
    await written();
    await userEvent.keyboard(chord('4'));
    await screen.findByRole('listbox', { name: 'Règles du monde' });
  },
  'the Atelier, the clues, the Compagnon there': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await userEvent.keyboard(chord('5'));
    await screen.findByRole('listbox', { name: /Indices/ });
  },
  'the Atelier, style and voice, empty, the Compagnon there': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await userEvent.keyboard(chord('6'));
    await screen.findByRole('heading', { name: /Style/ });
  },
  'the Atelier, a character, the Compagnon there': async () => {
    await written({ platform: { agents: createFakeCompagnon().agents } });
    await command('Nouveau personnage');
    await answer('Hélène Varenne');
    await waitFor(() => expect(document.querySelector('.ch-work-btn')).not.toBeNull());
  },
  // ─── The sections of the settings ───
  'the settings, writing': () => settingsAt('Écriture'),
  'the settings, the Compagnon there': () =>
    settingsAt('Compagnon', { agents: createFakeCompagnon().agents }),
  'the settings, the Compagnon’s key to unlock': () =>
    settingsAt('Compagnon', {
      agents: {
        ...createFakeCompagnon().agents,
        status: () => 'locked' as const,
        unlock: async () => 'unlocked' as const,
      },
    }),
  'the settings, the sync, signed out': () =>
    settingsAt('Synchronisation', { sync: fakeSync(false) }),
  'the settings, the sync, signed in': () =>
    settingsAt('Synchronisation', { sync: fakeSync(true) }),
  'the settings, the library': () =>
    settingsAt('Bibliothèque', {
      libraryFolder: {
        current: async () => '/Users/pierre/Documents/Charpentier',
        choose: async () => false,
        reveal: async () => {},
      },
    }),
  'the library': async () => {
    await written();
    await userEvent.keyboard(chord('o'));
    await screen.findByRole('heading', { name: 'Bibliothèque' });
  },
};
