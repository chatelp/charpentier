import { useEffect, useState } from 'react';
import { COMMAND_EVENT, type CommandAnnouncement } from '../commands/announce';
import { playSound } from '../sound/sounds';
import { ThingMenuHost } from './ThingMenuSheet';
import type { MenuRequest, ThingMenu } from './thing-menu';

type OwnRequest = Omit<MenuRequest<never>, 'build'>;

/** The menu a surface without the workspace's context holds open (see `OwnMenuHost`). */
export interface OwnMenu {
  /** The thing whose menu is open, if any: its « ⋯ » stays lit. */
  readonly menuOf: string | null;
  readonly request: OwnRequest | null;
  openMenu(request: OwnRequest): void;
  /** `back`: the thing's line takes the focus again. */
  close(back: boolean): void;
}

export function useOwnMenu(): OwnMenu {
  const [request, setRequest] = useState<OwnRequest | null>(null);
  return {
    menuOf: request?.id ?? null,
    request,
    openMenu: (next) => {
      playSound('tic');
      setRequest(next);
    },
    close: (back) => {
      if (!request) return;
      setRequest(null);
      if (!back) return;
      playSound('toc');
      // Synchronous: what was chosen may move it next.
      if (request.line?.isConnected) request.line.focus();
    },
  };
}

/**
 * The host of a thing's menu (docs/DESIGN.md §4.7) on a surface that has no workspace context:
 * the library, the Compagnon's panel. Rendered beside the surface, not in it: what is around
 * the sheet is inert while it is open.
 */
export function OwnMenuHost({
  menu,
  build,
  onDismiss,
}: {
  readonly menu: OwnMenu;
  /** The content of a thing's menu, read at every render (null: the thing is gone). */
  build(id: string): ThingMenu | null;
  /** Closed without a choice: what waited for its second press is forgotten. */
  readonly onDismiss?: () => void;
}) {
  const { request, close } = menu;
  const open = request !== null;
  // An open menu holds the keyboard: the keys it shows act on its thing, the app's wait.
  useEffect(() => {
    if (!open) return;
    const hold = (event: Event) => {
      if ((event as CustomEvent<CommandAnnouncement>).detail.from === 'key') event.preventDefault();
    };
    window.addEventListener(COMMAND_EVENT, hold);
    return () => window.removeEventListener(COMMAND_EVENT, hold);
  }, [open]);
  if (!request) return null;
  return (
    <ThingMenuHost
      key={request.id}
      menu={build(request.id)}
      line={request.line}
      anchor={request.anchor}
      surface={request.surface}
      onGone={() => close(false)}
      onClose={() => {
        onDismiss?.();
        close(true);
      }}
      onChoose={(run) => {
        close(true);
        run();
      }}
    />
  );
}
