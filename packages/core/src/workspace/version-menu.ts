import { activeVersionId, listVersions, type VersionInfo } from '@charpentier/schema';
import { versionLabel } from '../commands/version-commands';
import {
  menuEntry,
  menuGroups,
  surfaceKey,
  trashMenuEntry,
  type ThingMenu,
} from '../menu/thing-menu';
import type { WorkspaceContext } from './workspace-context';

/**
 * The menu of a working version, on its line of the project's sheet (docs/DESIGN.md §4.7, the
 * table « Contenu, par chose »). A version is a big piece: its trash asks twice; Principale is
 * never thrown away.
 */

/** The keys a version's line answers itself. */
export const VERSION_KEYS = {
  open: ['Enter'],
  rename: ['r'],
  trash: ['Backspace', 'Delete'],
} as const;

/** The id a version's two presses are armed under. */
export const versionArmId = (versionId: string) => `trash:version:${versionId}`;

export function versionMenu(
  ctx: WorkspaceContext,
  versionId: string,
  act: {
    go(): void;
    rename(): void;
    askTrash(version: VersionInfo): void;
  },
): ThingMenu | null {
  const { t } = ctx;
  const version = listVersions(ctx.root).find((v) => v.id === versionId);
  if (!version) return null;
  const primary = ctx.platform.keybindings.primaryModifier;
  const keyOf = (name: keyof typeof VERSION_KEYS) => surfaceKey(primary, VERSION_KEYS, name);
  return {
    head: { kind: t('thingMenu.kind.version'), name: versionLabel(t, version) },
    groups: menuGroups([
      {
        id: 'version',
        entries: [
          versionId !== activeVersionId(ctx.root) &&
            menuEntry('switch', t('thingMenu.entry.switchVersion'), keyOf('open'), {
              run: act.go,
            }),
          menuEntry('rename', t('thingMenu.entry.rename'), keyOf('rename'), { run: act.rename }),
        ],
      },
      {
        id: 'trash',
        entries: [
          !version.isMain &&
            trashMenuEntry(t, keyOf('trash'), () => act.askTrash(version), {
              big: true,
              armed: ctx.armed?.id === versionArmId(versionId) ? ctx.armed : null,
            }),
        ],
      },
    ]),
  };
}
