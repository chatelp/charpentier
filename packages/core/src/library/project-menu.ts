import type { TFunction } from 'i18next';
import type { PrimaryModifier } from '../commands/keybinding';
import type { Armed } from '../confirm/two-presses';
import {
  menuEntry,
  surfaceKey,
  trashMenuEntry,
  type SurfaceKeys,
  type ThingMenu,
  standFor,
} from '../menu/thing-menu';

/**
 * The menu of a project (docs/DESIGN.md §4.7, the table « Contenu, par chose »), in the library
 * and among « Vos autres projets » of the project's sheet. A project is a big piece: its trash
 * asks twice.
 */

/** The keys the library answers itself. */
export const PROJECT_KEYS = {
  open: ['Enter'],
  rename: ['r', 'F2'],
  trash: ['Backspace', 'Delete'],
} as const;

export function projectMenu(
  t: TFunction,
  primary: PrimaryModifier,
  project: {
    readonly name: string;
    readonly keys: SurfaceKeys<keyof typeof PROJECT_KEYS>;
    /** This very project, waiting for its second press. */
    readonly armed: Armed | null;
    open(): void;
    rename(): void;
    askTrash(): void;
  },
): ThingMenu {
  const keyOf = (name: keyof typeof PROJECT_KEYS) => surfaceKey(primary, project.keys, name);
  return standFor(
    {
      head: { kind: t('thingMenu.kind.project'), name: project.name },
      groups: [
        {
          id: 'project',
          entries: [
            menuEntry('open', t('thingMenu.entry.open'), keyOf('open'), {
              run: () => project.open(),
            }),
            menuEntry('rename', t('thingMenu.entry.rename'), keyOf('rename'), {
              run: () => project.rename(),
            }),
          ],
        },
        {
          id: 'trash',
          entries: [
            trashMenuEntry(t, keyOf('trash'), () => project.askTrash(), {
              big: true,
              armed: project.armed,
            }),
          ],
        },
      ],
    },
    { rename: 'renameProject' },
  );
}
