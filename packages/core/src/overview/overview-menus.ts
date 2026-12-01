import type { OutlineChapter } from '@charpentier/schema';
import {
  menuEntry,
  menuGroups,
  NO_KEY,
  standFor,
  surfaceKey,
  type ThingMenu,
} from '../menu/thing-menu';
import type { WorkspaceContext } from '../workspace/workspace-context';

/**
 * What the overview adds to the manuscript's menus (docs/DESIGN.md §4.7): its own keys, and
 * the menu of a restore point. (A scene, a chapter, a variant: `navigator-menus.ts`.)
 */

/** The keys a card or a chip answers itself here (R, V, H are not the card's: they keep none). */
export const OVERVIEW_KEYS = {
  open: ['Enter'],
  moveUp: ['Alt-ArrowUp'],
  moveDown: ['Alt-ArrowDown'],
} as const;

/** A chapter's name answers the keys that walk, and the menu's. */
export const HEAD_KEYS = {} as const;

const CHECKPOINT_KEYS = { preview: ['Enter'], toVariant: ['Shift-Enter'] } as const;

/** What takes the focus when a card or a column leaves: the next one, else the one before. */
export function cardNeighbour(outline: readonly OutlineChapter[], id: string): string | undefined {
  const index = outline.findIndex((c) => c.id === id);
  if (index >= 0) return (outline[index + 1] ?? outline[index - 1])?.id;
  const chapter = outline.find((c) => c.scenes.some((s) => s.id === id));
  const at = chapter?.scenes.findIndex((s) => s.id === id) ?? -1;
  return (chapter?.scenes[at + 1] ?? chapter?.scenes[at - 1] ?? chapter)?.id;
}

/** A restore point of the strip, by its date (no trash: a point is not thrown away). */
export function checkpointMenu(
  ctx: WorkspaceContext,
  name: string,
  act: { preview(): void; restore(): void; toVariant(): void },
): ThingMenu {
  const { t } = ctx;
  const primary = ctx.platform.keybindings.primaryModifier;
  return standFor(
    {
      head: { kind: t('thingMenu.kind.checkpoint'), name },
      groups: menuGroups([
        {
          id: 'checkpoint',
          entries: [
            menuEntry(
              'preview',
              t('thingMenu.entry.previewCheckpoint'),
              surfaceKey(primary, CHECKPOINT_KEYS, 'preview'),
              { run: act.preview },
            ),
            menuEntry('restore', t('thingMenu.entry.restoreCheckpoint'), NO_KEY, {
              run: act.restore,
            }),
            menuEntry(
              'toVariant',
              t('thingMenu.entry.checkpointToVariant'),
              surfaceKey(primary, CHECKPOINT_KEYS, 'toVariant'),
              { run: act.toVariant },
            ),
          ],
        },
      ]),
    },
    { restore: 'restoreCheckpoint', toVariant: 'variantFromCheckpoint' },
  );
}
