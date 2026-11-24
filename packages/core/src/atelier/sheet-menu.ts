import {
  getEntity,
  reconsiderEntity,
  rejectEntity,
  type EntityInfo,
  type EntityModule,
} from '@charpentier/schema';
import {
  menuEntry,
  menuGroups,
  NO_KEY,
  surfaceKey,
  trashMenuEntry,
  type SurfaceKeys,
  type ThingMenu,
} from '../menu/thing-menu';
import { playSound } from '../sound/sounds';
import type { WorkspaceContext } from '../workspace/workspace-context';
import { trashEntityAndNotify, validateSheet } from './atelier-actions';
import { shownValue, type SheetTarget } from './atelier-data';
import { moduleDefs } from './module-defs';

/**
 * The menu of a sheet (docs/DESIGN.md §4.7, the table « Contenu, par chose »): on its line in
 * a module's list, with the list's keys, and at the head of the open sheet, without keys (its
 * own are its fields').
 */

/** The keys the list answers itself. */
export const ENTRY_KEYS = {
  open: ['Enter'],
  validate: ['v'],
  reject: ['x'],
  trash: ['Backspace', 'Delete'],
} as const;
type EntryKey = keyof typeof ENTRY_KEYS;

/** What the surface lends to the menu. */
export interface SheetHands {
  /** Opens the sheet (in the list only: the open sheet is open). */
  open?(): void;
  /** The sheet left the list (trashed, rejected): the focus goes on. */
  left(): void;
  readonly keys?: SurfaceKeys<EntryKey>;
}

/** A proposed sheet taken, with its name; its other fields wait for the author, one by one. */
export function validateProposedSheet(
  ctx: WorkspaceContext,
  module: EntityModule,
  entityId: string,
): void {
  playSound('click');
  validateSheet(ctx.root, module, entityId);
}

export function rejectProposedSheet(
  ctx: WorkspaceContext,
  module: EntityModule,
  entityId: string,
): void {
  playSound('toc');
  rejectEntity(ctx.root, module, entityId);
}

/** « Reprendre » a rejected sheet: a proposal again. */
export function reconsiderSheet(
  ctx: WorkspaceContext,
  module: EntityModule,
  entityId: string,
): void {
  playSound('click');
  reconsiderEntity(ctx.root, module, entityId);
}

/** The name of a sheet, as its line and its head show it. */
export function sheetTitle(
  ctx: WorkspaceContext,
  module: EntityModule,
  entity: EntityInfo | undefined,
): string {
  const def = moduleDefs[module];
  const field = def.kind === 'entity' ? entity?.fields[def.titleField] : undefined;
  const title = field && shownValue(field);
  return typeof title === 'string' && title ? title : ctx.t(`atelier.untitled.${module}`);
}

/** `title`: the name of a sheet that is not an entity (the structure's model). */
export function sheetMenu(
  ctx: WorkspaceContext,
  target: SheetTarget,
  title: string,
  hands: SheetHands,
): ThingMenu | null {
  const { t, root } = ctx;
  const primary = ctx.platform.keybindings.primaryModifier;
  const keyOf = (name: EntryKey) => surfaceKey(primary, hands.keys ?? {}, name);
  const module = target.module as EntityModule;
  const { entityId } = target;
  const entity = entityId === undefined ? undefined : getEntity(root, module, entityId);
  if (entityId !== undefined && !entity) return null;
  const name = entity ? sheetTitle(ctx, module, entity) : title;
  const proposed = entity?.status === 'proposed';
  return {
    head: { kind: t('thingMenu.kind.sheet'), name },
    groups: menuGroups([
      {
        id: 'sheet',
        entries: [
          hands.open &&
            menuEntry('open', t('thingMenu.entry.open'), keyOf('open'), { run: hands.open }),
        ],
      },
      {
        id: 'status',
        entries: [
          entity &&
            proposed &&
            menuEntry('validate', t('thingMenu.entry.validate'), keyOf('validate'), {
              run: () => validateProposedSheet(ctx, module, entity.id),
            }),
          entity &&
            proposed &&
            menuEntry('reject', t('thingMenu.entry.reject'), keyOf('reject'), {
              run: () => {
                rejectProposedSheet(ctx, module, entity.id);
                hands.left();
              },
            }),
          // Its line's own button, when « Afficher les rejets » shows it.
          entity?.status === 'rejected' &&
            menuEntry('reconsider', t('thingMenu.entry.reconsider'), NO_KEY, {
              run: () => reconsiderSheet(ctx, module, entity.id),
            }),
        ],
      },
      {
        id: 'trash',
        entries: [
          entity &&
            trashMenuEntry(t, keyOf('trash'), () => {
              trashEntityAndNotify(ctx, module, entity.id, name);
              hands.left();
            }),
        ],
      },
    ]),
  };
}
