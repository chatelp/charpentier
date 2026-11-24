import { type Note, type NoteBook, noteParts } from '@charpentier/schema';
import {
  menuEntry,
  menuGroups,
  NO_KEY,
  surfaceKey,
  trashMenuEntry,
  type ThingMenu,
} from '../menu/thing-menu';
import type { WorkspaceContext } from '../workspace/workspace-context';

/** The menu of a note of the Carnet (docs/DESIGN.md §4.7, the table « Contenu, par chose »). */

/** The keys the Carnet answers itself, for the note that has the focus. */
export const NOTE_KEYS = {
  correct: ['Enter'],
  keep: ['v'],
  origin: ['o'],
  trash: ['Backspace', 'Delete'],
} as const;

/** What the Carnet does to the note, by its keys and its buttons too. */
export interface NoteActions {
  correct(): void;
  keep(): void;
  /** The exchange the note comes from; null when it is no longer in a thread. */
  readonly showExchange: (() => void) | null;
  move(book: NoteBook): void;
  trash(): void;
}

/** `note`: as it is now (undefined: it has gone). */
export function noteMenu(
  ctx: WorkspaceContext,
  note: Note | undefined,
  act: NoteActions,
): ThingMenu | null {
  if (!note) return null;
  const { t } = ctx;
  const primary = ctx.platform.keybindings.primaryModifier;
  const keyOf = (name: keyof typeof NOTE_KEYS) => surfaceKey(primary, NOTE_KEYS, name);
  const { title, book } = noteParts(note);
  const other: NoteBook = book === 'projet' ? 'auteur' : 'projet';
  return {
    head: { kind: t('thingMenu.kind.note'), name: title },
    groups: menuGroups([
      {
        id: 'note',
        entries: [
          menuEntry('correct', t('thingMenu.entry.correct'), keyOf('correct'), {
            run: act.correct,
          }),
          note.by === 'compagnon' &&
            menuEntry('keep', t('thingMenu.entry.keep'), keyOf('keep'), { run: act.keep }),
          // (A note the author wrote comes from no exchange.)
          note.sources.length > 0 &&
            menuEntry(
              'showExchange',
              t('thingMenu.entry.showExchange'),
              keyOf('origin'),
              act.showExchange ? { run: act.showExchange } : {},
              !act.showExchange && t('thingMenu.inert.noExchange'),
            ),
        ],
      },
      {
        id: 'move',
        entries: [
          menuEntry(
            'move',
            t('thingMenu.entry.moveNote', { notebook: t(`notebook.books.${other}`) }),
            NO_KEY,
            { run: () => act.move(other) },
          ),
        ],
      },
      { id: 'trash', entries: [trashMenuEntry(t, keyOf('trash'), act.trash)] },
    ]),
  };
}
