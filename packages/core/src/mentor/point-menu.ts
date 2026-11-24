import type { PrimaryModifier } from '../commands/keybinding';
import type { TFunction } from 'i18next';
import { menuEntry, surfaceKey, type ThingMenu } from '../menu/thing-menu';

/**
 * The menu of a point to deal with (docs/DESIGN.md §4.7, the table « Contenu, par chose »): a
 * remark of the Compagnon's, or a proposal of his for a sheet.
 */

/** The keys the panel answers itself, for the point that has the light. */
export const POINT_KEYS = {
  open: ['Enter'],
  resolve: ['r'],
  dismiss: ['i'],
  accept: ['v'],
  reject: ['x'],
} as const;

/** The point, and what the panel does to it by its keys and its buttons too. */
export type PointThing = {
  readonly name: string;
  open(): void;
} & (
  | {
      readonly kind: 'signal';
      /** It is on a passage of the text. */
      readonly passage: boolean;
      resolve(): void;
      dismiss(): void;
    }
  | { readonly kind: 'proposal'; decide(accept: boolean): void }
);

export function pointMenu(t: TFunction, primary: PrimaryModifier, point: PointThing): ThingMenu {
  const keyOf = (name: keyof typeof POINT_KEYS) => surfaceKey(primary, POINT_KEYS, name);
  if (point.kind === 'proposal')
    return {
      head: { kind: t('thingMenu.kind.sheet'), name: point.name },
      groups: [
        {
          id: 'go',
          entries: [
            // ⏎ on a proposal opens its sheet: that is what the entry says.
            menuEntry('open', t('thingMenu.entry.open'), keyOf('open'), {
              run: () => point.open(),
            }),
          ],
        },
        {
          id: 'decide',
          entries: [
            menuEntry('validate', t('thingMenu.entry.validate'), keyOf('accept'), {
              run: () => point.decide(true),
            }),
            menuEntry('reject', t('thingMenu.entry.reject'), keyOf('reject'), {
              run: () => point.decide(false),
            }),
          ],
        },
      ],
    };
  return {
    head: { kind: t('thingMenu.kind.signal'), name: point.name },
    groups: [
      {
        id: 'go',
        entries: [
          menuEntry(
            'open',
            t('thingMenu.entry.goToPassage'),
            keyOf('open'),
            { run: () => point.open() },
            !point.passage && t('thingMenu.inert.noPassage'),
          ),
        ],
      },
      {
        id: 'deal',
        entries: [
          menuEntry('resolve', t('thingMenu.entry.resolve'), keyOf('resolve'), {
            run: () => point.resolve(),
          }),
          menuEntry('dismiss', t('thingMenu.entry.dismiss'), keyOf('dismiss'), {
            run: () => point.dismiss(),
          }),
        ],
      },
    ],
  };
}
