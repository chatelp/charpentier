import type { LibraryService, ProjectSummary } from '@charpentier/platform';
import {
  activeVersionId,
  listTrashedVersions,
  listVersions,
  listVersionScenes,
  restoreVersion,
  switchVersion,
  MAIN_VERSION,
  readProjectMeta,
  renameVersion,
  trashVersion,
  versionOwnScenes,
  createVersion,
  type VersionInfo,
} from '@charpentier/schema';
import type * as Y from 'yjs';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useDocSnapshot } from '../hooks/use-doc-snapshot';
import {
  goToVersion,
  sceneInActiveVersion,
  spaced,
  versionLabel,
} from '../commands/version-commands';
import { CloseButton } from '../icons/CloseButton';
import { useHostWords } from '../app/host-words';
import { projectMenu } from '../library/project-menu';
import { isMenuKey, MENU_KEY, menuAnchor, menuGesture, type MenuPointer } from '../menu/gestures';
import { MoreButton } from '../menu/MoreButton';
import type { ThingMenu } from '../menu/thing-menu';
import { TrashFoot } from '../trash/TrashFoot';
import { formatWhen } from '../work/work-format';
import { playSound } from '../sound/sounds';
import { renameProjectEverywhere } from './default-scene';
import { versionArmId, versionMenu } from './version-menu';
import type { WorkspaceContext } from './workspace-context';
import './novel.css';

/** How many of the other novels the sheet shows (the library holds them all). */
const OTHERS = 3;

/** Of a project's keys in the library, the one its line answers here too. */
const OTHER_KEYS = { open: ['Enter'] } as const;

/** The other projects, those opened last. */
const otherProjects = async (
  library: LibraryService,
  projectId: string,
): Promise<readonly ProjectSummary[]> =>
  (await library.list())
    .filter((p) => p.id !== projectId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, OTHERS);

/** The novel's working versions as the sheet and the title show them (DESIGN 1.20). */
interface VersionsView {
  readonly versions: readonly VersionInfo[];
  readonly active: string;
  /** Scenes of Principale, and each other version's own scenes. */
  readonly counts: ReadonlyMap<string, number>;
  /** Versions in the trash, the most recent first. */
  readonly trashed: readonly VersionInfo[];
}

export function readVersionsView(doc: Y.Doc): VersionsView {
  const versions = listVersions(doc);
  const trashed = listTrashedVersions(doc);
  return {
    versions,
    trashed,
    active: activeVersionId(doc),
    counts: new Map(
      [...versions, ...trashed].map((v) => [
        v.id,
        v.isMain ? listVersionScenes(doc, MAIN_VERSION).length : versionOwnScenes(doc, v.id),
      ]),
    ),
  };
}

/**
 * The active version's name, only outside the main one (DESIGN 1.33): in
 * « Principale » the title stands alone, even when other versions exist.
 */
export function useActiveVersionName(root: Y.Doc): string | undefined {
  const { t } = useTranslation();
  const view = useDocSnapshot(root, readVersionsView);
  if (view.versions.length < 2) return undefined;
  const active = view.versions.find((v) => v.id === view.active);
  return active && !active.isMain ? versionLabel(t, active) : undefined;
}

/**
 * The novel's title, top left of the page (docs/DESIGN.md §4.8 « Le titre du
 * roman », 1.19): a flat button that opens the novel's sheet. The same on the
 * Mac, the web and the X250; on the Mac in a window it sits in the title bar,
 * in place of the centred title.
 */
export function NovelButton({
  ctx,
  className = '',
}: {
  readonly ctx: WorkspaceContext;
  readonly className?: string;
}) {
  const { t } = useTranslation();
  const title = useDocSnapshot(ctx.root, readProjectMeta)?.title ?? '';
  // The version is named outside the main one; the tooltip speaks of versions once there are two.
  const version = useActiveVersionName(ctx.root);
  const several = useDocSnapshot(ctx.root, readVersionsView).versions.length > 1;
  return (
    <button
      type="button"
      className={`ch-novel ch-chrome${ctx.novelOpen ? ' is-open' : ''} ${className}`}
      title={t(several ? 'novel.buttonVersions' : 'novel.button')}
      aria-label={
        version
          ? t('novel.buttonLabelVersion', { title, version })
          : t('novel.buttonLabel', { title })
      }
      aria-haspopup="dialog"
      aria-expanded={ctx.novelOpen}
      onClick={() => ctx.toggleNovel()}
    >
      <span className="ch-novel-title">
        {title}
        {version && (
          <>
            {' · '}
            <b>{version}</b>
          </>
        )}
      </span>
      <i aria-hidden="true">⌄</i>
    </button>
  );
}

/** « hier », « le 2 nov. »: when the author last opened a novel. */
export function openedWhen(
  t: WorkspaceContext['t'],
  language: string,
  iso: string,
  now = new Date(),
): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const date = new Date(iso);
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  if (days <= 0) return t('novel.today');
  if (days === 1) return t('novel.yesterday');
  const format = new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  });
  return t('novel.on', { date: format.format(date) });
}

/**
 * The novel's sheet (docs/DESIGN.md §4.8): its title and figures, « Renommer »,
 * the three novels opened last, the library and a new novel. A non-modal
 * dialog: Échap or a click elsewhere closes it, and the focus goes back to
 * the text.
 */
export function NovelSheet({
  ctx,
  mode = 'sheet',
  onClose,
}: {
  readonly ctx: WorkspaceContext;
  /** Opened on the title as a field, or on a new version's name. */
  readonly mode?: 'sheet' | 'renaming' | 'version';
  readonly onClose: (backToText: boolean) => void;
}) {
  const { t } = useTranslation();
  const meta = useDocSnapshot(ctx.root, readProjectMeta);
  const title = meta?.title ?? '';
  const view = useDocSnapshot(ctx.root, readVersionsView);
  const several = view.versions.length > 1;
  const activeVersion = view.versions.find((v) => v.id === view.active);
  const activeName = activeVersion ? versionLabel(t, activeVersion) : '';
  const [renaming, setRenaming] = useState(mode === 'renaming');
  // A new version's name, or a version renamed on its line.
  const [creating, setCreating] = useState(mode === 'version');
  const [renamingVersion, setRenamingVersion] = useState<string | null>(null);
  // A version's line has the focus: R and the sheet's foot speak of the version.
  const [versionLineFocused, setVersionFocused] = useState(false);
  // A line trashed with the focus on it never blurs: no version left, no version's line.
  const versionFocused = versionLineFocused && several;
  // Another project, renamed on its line.
  const [renamingOther, setRenamingOther] = useState<string | null>(null);
  const editing = renaming || creating || renamingVersion !== null || renamingOther !== null;
  const focusLater = (selector: string) =>
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(selector)?.focus());
  const [others, setOthers] = useState<readonly ProjectSummary[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  });

  const { library } = ctx.platform;
  const { projectId } = ctx;
  useEffect(() => {
    let live = true;
    otherProjects(library, projectId).then(
      (found) => live && setOthers(found),
      () => live && setOthers([]),
    );
    return () => {
      live = false;
    };
  }, [library, projectId]);
  const reloadOthers = async () => setOthers(await otherProjects(library, projectId));

  // A click elsewhere closes the sheet (the button toggles it itself); with the menu of one of
  // its lines open, it closes that menu and does nothing more.
  const menuOpen = useRef(false);
  useLayoutEffect(() => {
    menuOpen.current = ctx.menuOf !== null;
  });
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (menuOpen.current) return;
      const target = event.target as Element;
      if (ref.current?.contains(target) || target.closest?.('.ch-novel')) return;
      close.current(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  // The first focus: the first novel of the list (else the library), or the field.
  const entered = useRef(false);
  useEffect(() => {
    if (others === null || entered.current) return;
    entered.current = true;
    if (editing) return;
    const sheet = ref.current;
    (
      sheet?.querySelector<HTMLElement>('.ch-novel-other') ??
      sheet?.querySelector<HTMLElement>('.ch-novel-all')
    )?.focus();
    // Only when the list comes: not after each edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [others]);

  const chapters = ctx.outline.length;
  const scenes = ctx.outline.reduce((n, c) => n + c.scenes.length, 0);
  const words = [...ctx.sceneWords.values()].reduce((a, b) => a + b, 0);
  const number = new Intl.NumberFormat(ctx.language);
  const stats = [
    ...(several
      ? [t('versions.stats', { version: activeName })]
      : [
          t(meta?.kind === 'short-story' ? 'novel.shortStory' : 'novel.novel'),
          t('overview.chapters', { count: chapters }),
        ]),
    t('overview.scenes', { count: scenes }),
    t('overview.words', { count: words, formatted: number.format(words) }),
  ].join(' · ');

  // A working version is a big piece: it goes at the second press (DESIGN §4.7, rule 5).
  const askTrash = (version: VersionInfo) => {
    const count = view.counts.get(version.id) ?? 0;
    ctx.confirmTwice({
      id: versionArmId(version.id),
      what:
        count > 0
          ? t('confirm.what.version', { count })
          : t('confirm.what.versionAlone', { name: versionLabel(t, version) }),
      where: 'inline',
      run: () => trash(version),
    });
  };
  const trash = (version: VersionInfo) => {
    const at = sceneInActiveVersion(ctx, ctx.sceneId);
    trashVersion(ctx.root, version.id);
    const target = sceneInActiveVersion(ctx, at ?? ctx.sceneId);
    if (target && target !== ctx.sceneId) ctx.openScene(target);
    const wasActive = view.active === version.id;
    const name = versionLabel(t, version);
    ctx.offerUndo({
      message: t('versions.trashed', { version: name }),
      name,
      label: t('status.undoTrash.version', { name }),
      undo: () => {
        restoreVersion(ctx.root, version.id);
        if (wasActive) switchVersion(ctx.root, version.id);
      },
    });
    focusLater('.ch-novel-version.is-on');
  };

  // ─── The menus of its lines (docs/DESIGN.md §4.7) ───────────────────────
  const host = useHostWords();
  const menuKey = host.key(MENU_KEY);
  const ids = useId();
  const openMenu = (
    id: string,
    build: (c: WorkspaceContext) => ThingMenu | null,
    around: HTMLElement | null | undefined,
    line: HTMLElement | null | undefined,
    pointer?: MenuPointer,
  ) => {
    const anchor = menuAnchor(around, pointer);
    if (anchor) ctx.openMenu({ id, anchor, surface: 'page', line: line ?? null, build });
  };
  const go = (versionId: string) => {
    playSound('tic');
    goToVersion(ctx, versionId);
  };
  const openVersionMenu = (versionId: string, pointer?: MenuPointer) => {
    const line = ref.current?.querySelector<HTMLElement>(`[data-version="${versionId}"]`);
    openMenu(
      `version:${versionId}`,
      (c) =>
        versionMenu(c, versionId, {
          go: () => go(versionId),
          rename: () => setRenamingVersion(versionId),
          askTrash,
        }),
      line,
      line,
      pointer,
    );
  };
  const otherRow = (id: string) => `[data-other="${CSS.escape(id)}"] .ch-novel-other`;
  // A project is a big piece too. Its keys in the library are not its line's here (R renames
  // the open project): none is shown.
  const otherArm = (p: ProjectSummary) => `trash:project:${p.id}`;
  const askTrashOther = (p: ProjectSummary) =>
    void ctx.confirmTwice({
      id: otherArm(p),
      what: t('confirm.what.project', { name: p.title }),
      where: 'inline',
      run: () => void trashOther(p),
    });
  const trashOther = async (p: ProjectSummary) => {
    const at = others?.indexOf(p) ?? -1;
    const next = others?.[at + 1] ?? others?.[at - 1];
    await library.trash(p.id);
    ctx.offerUndo({
      message: t('thingMenu.trashed.project', { name: p.title }),
      name: p.title,
      label: t('thingMenu.undoTrash.project', { name: p.title }),
      undo: () =>
        void library.restore(p.id).then(async () => {
          await reloadOthers();
          focusLater(otherRow(p.id));
        }),
    });
    await reloadOthers();
    focusLater(next ? otherRow(next.id) : '.ch-novel-all');
  };
  const openOtherMenu = (p: ProjectSummary, pointer?: MenuPointer) => {
    const line = ref.current?.querySelector<HTMLElement>(otherRow(p.id));
    openMenu(
      `project:${p.id}`,
      (c) =>
        projectMenu(c.t, c.platform.keybindings.primaryModifier, {
          name: p.title,
          keys: OTHER_KEYS,
          armed: c.armed?.id === otherArm(p) ? c.armed : null,
          open: () => c.openProject(p.id),
          rename: () => setRenamingOther(p.id),
          askTrash: () => askTrashOther(p),
        }),
      line?.parentElement,
      line,
      pointer,
    );
  };

  const rows = () => [
    ...(ref.current?.querySelectorAll<HTMLElement>('[data-novel-row], [data-trash-row]') ?? []),
  ];
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const handled = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'Escape') {
      handled();
      if (renaming) setRenaming(false);
      else if (creating && !several) onClose(true);
      else if (creating) {
        setCreating(false);
        focusLater('.ch-novel-new-version');
      } else if (renamingVersion !== null) {
        focusLater(`[data-version="${renamingVersion}"]`);
        setRenamingVersion(null);
      } else if (renamingOther !== null) {
        focusLater(otherRow(renamingOther));
        setRenamingOther(null);
      } else onClose(true);
      return;
    }
    if (editing) return;
    const key = event.key.toLowerCase();
    // On a version's line, R and ⌫ act on the version (DESIGN 1.20); elsewhere, R renames the novel.
    const line = (event.target as HTMLElement).closest<HTMLElement>('[data-version]');
    const version = view.versions.find((v) => v.id === line?.dataset['version']);
    // On a line of the trash, R is nobody's: it would rename the project (rule 6).
    const inTrash = (event.target as HTMLElement).closest('.ch-trash-foot') !== null;
    const otherId = (event.target as HTMLElement).closest<HTMLElement>('[data-other]')?.dataset[
      'other'
    ];
    const other = others?.find((p) => p.id === otherId);
    if (isMenuKey(event) && (version || other)) {
      handled();
      if (version) openVersionMenu(version.id);
      else if (other) openOtherMenu(other);
    } else if (key === 'r' && !inTrash && !event.metaKey && !event.ctrlKey && !event.altKey) {
      handled();
      if (version) setRenamingVersion(version.id);
      else setRenaming(true);
    } else if ((event.key === 'Backspace' || event.key === 'Delete') && version) {
      handled();
      // Held down, it is one press.
      if (!version.isMain && !event.repeat) askTrash(version);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      handled();
      const all = rows();
      const at = all.indexOf(document.activeElement as HTMLElement);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      all[at < 0 ? 0 : (at + step + all.length) % all.length]?.focus();
    }
  };

  return (
    <div
      ref={ref}
      className="ch-novel-sheet ch-raised"
      role="dialog"
      aria-label={t('novel.sheet')}
      onKeyDown={onKeyDown}
    >
      {renaming ? (
        <NameField
          initial={title}
          label={t('novel.titleField')}
          submit={t('novel.rename')}
          className="is-title"
          onDone={(next) => {
            setRenaming(false);
            if (next) void renameProjectEverywhere(ctx.platform, ctx.projectId, next, ctx.root);
            focusLater('.ch-novel-rename-button');
          }}
        />
      ) : (
        <>
          <div className="ch-novel-head">
            <h2>{title}</h2>
            <button
              type="button"
              className="ch-btn ch-novel-rename-button"
              data-novel-row
              data-command="renameProject"
              onClick={() => setRenaming(true)}
            >
              {t('novel.rename')}
              {/* On a version's line, R renames the version: the key is not the title's then. */}
              {!versionFocused && <kbd>{t('novel.renameKey')}</kbd>}
            </button>
            <CloseButton purpose="generic" onClose={() => onClose(true)} />
          </div>
          <p className="ch-novel-stats">{stats}</p>
        </>
      )}
      {/*
        Working versions, in retreat (DESIGN 1.33): with the main one alone the
        sheet says nothing of them; the command « Nouvelle version de travail… »
        opens it on the first one's name, where the difference with a variant
        is told once.
      */}
      {(several || creating) && <div className="ch-novel-rule" />}
      {(several || creating) && (
        <p className="ch-label" title={several ? t('versions.everywhere') : undefined}>
          {t(several ? 'versions.title' : 'versions.firstTitle')}
        </p>
      )}
      {several && (
        <div className="ch-novel-versions" role="radiogroup" aria-label={t('versions.title')}>
          {view.versions.map((v) => {
            const name = versionLabel(t, v);
            if (renamingVersion === v.id)
              return (
                <NameField
                  key={v.id}
                  initial={name}
                  label={t('versions.nameField')}
                  submit={t('versions.rename')}
                  onDone={(next) => {
                    setRenamingVersion(null);
                    if (next) renameVersion(ctx.root, v.id, next);
                    focusLater(`[data-version="${v.id}"]`);
                  }}
                />
              );
            const count = view.counts.get(v.id) ?? 0;
            const note = v.isMain
              ? t('versions.scenes', { count })
              : t('versions.when', {
                  what: t('versions.own', { count }),
                  when: openedWhen(t, ctx.language, v.usedAt ?? v.createdAt),
                });
            const on = v.id === view.active;
            return (
              <div
                key={v.id}
                role="radio"
                aria-checked={on}
                // Its words, without the « ⋯ » and the buttons of its line.
                aria-labelledby={`${ids}-${v.id} ${ids}-${v.id}-note`}
                tabIndex={0}
                className={`ch-novel-version${on ? ' is-on' : ''}`}
                data-novel-row
                data-version={v.id}
                onFocus={() => setVersionFocused(true)}
                onBlur={() => setVersionFocused(false)}
                onClick={() => go(v.id)}
                onContextMenu={(event) =>
                  menuGesture(event, (pointer) => openVersionMenu(v.id, pointer))
                }
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  event.stopPropagation();
                  go(v.id);
                }}
              >
                <b id={`${ids}-${v.id}`}>{name}</b>
                <small id={`${ids}-${v.id}-note`}>{note}</small>
                <span className="ch-novel-version-actions">
                  <button
                    type="button"
                    tabIndex={-1}
                    className="ch-btn"
                    onClick={(event) => {
                      event.stopPropagation();
                      setRenamingVersion(v.id);
                    }}
                  >
                    {t('versions.rename')}
                    <kbd>{t('versions.renameKey')}</kbd>
                  </button>
                  {!v.isMain &&
                    // (Its menu, when it is open, asks for the second press itself.)
                    (ctx.armed?.id === versionArmId(v.id) && ctx.menuOf !== `version:${v.id}` ? (
                      <button
                        type="button"
                        tabIndex={-1}
                        className="ch-btn is-lit"
                        onClick={(event) => {
                          event.stopPropagation();
                          askTrash(v);
                        }}
                      >
                        {t('confirm.phrase', { what: ctx.armed.what })}
                        <kbd>{t('versions.trashKey')}</kbd>
                        <span className="ch-confirm-left">
                          {t('confirm.left', { count: ctx.armed.left })}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        tabIndex={-1}
                        className="ch-btn"
                        onClick={(event) => {
                          event.stopPropagation();
                          askTrash(v);
                        }}
                      >
                        {t('versions.trash')}
                        <kbd>{t('versions.trashKey')}</kbd>
                      </button>
                    ))}
                </span>
                <MoreButton
                  label={t('thingMenu.actionsOf.version', { name })}
                  shortcut={menuKey}
                  open={ctx.menuOf === `version:${v.id}`}
                  onOpen={() => openVersionMenu(v.id)}
                />
              </div>
            );
          })}
        </div>
      )}
      {creating ? (
        <NameField
          initial=""
          label={t('versions.nameField')}
          submit={t('versions.create')}
          {...(!several && { lead: t('versions.firstWhat') })}
          note={t('versions.from', {
            version: activeName || t('versions.main'),
            shortcut: spaced(ctx.shortcutLabel('newVariant')),
          })}
          onDone={(name) => {
            if (!name && !several) {
              // The first version given up: the sheet closes, nothing changed.
              onClose(true);
              return;
            }
            setCreating(false);
            if (!name) {
              focusLater('.ch-novel-new-version');
              return;
            }
            createVersion(ctx.root, name);
            ctx.notify(t('versions.switched', { version: name }));
            focusLater('.ch-novel-version.is-on');
          }}
        />
      ) : (
        several && (
          <div className="ch-novel-actions">
            <button
              type="button"
              className="ch-btn ch-novel-new-version"
              data-novel-row
              onClick={() => setCreating(true)}
            >
              {t('versions.new')}
            </button>
          </div>
        )
      )}
      <TrashFoot
        lines={view.trashed.map((v) => {
          const name = versionLabel(t, v);
          const own = view.counts.get(v.id) ?? 0;
          const when = formatWhen(t, v.trashedAt ?? '', ctx.language);
          return {
            id: v.id,
            name,
            detail:
              own > 0
                ? t('trash.detail.version', { count: own, when })
                : t('trash.detail.versionAlone', { when }),
            // Back in the list, without becoming the one read.
            restore: () => {
              restoreVersion(ctx.root, v.id);
              ctx.notify(t('trash.restored.version', { name }));
            },
          };
        })}
        onRestored={(line) => focusLater(`[data-version="${line.id}"]`)}
        listName={t('trash.list.versions')}
        link={several ? undefined : t('trash.versionsLink', { count: view.trashed.length })}
      />
      <div className="ch-novel-rule" />
      <p className="ch-label">{t('novel.others')}</p>
      {others?.length === 0 && <p className="ch-novel-alone">{t('novel.alone')}</p>}
      {others?.map((p) =>
        renamingOther === p.id ? (
          <NameField
            key={p.id}
            initial={p.title}
            label={t('novel.titleField')}
            submit={t('novel.rename')}
            onDone={(next) => {
              setRenamingOther(null);
              if (next)
                void renameProjectEverywhere(ctx.platform, p.id, next).then(async () => {
                  await reloadOthers();
                  focusLater(otherRow(p.id));
                });
              else focusLater(otherRow(p.id));
            }}
          />
        ) : (
          <div
            key={p.id}
            className="ch-novel-other-line"
            data-other={p.id}
            onContextMenu={(event) => menuGesture(event, (pointer) => openOtherMenu(p, pointer))}
          >
            <button
              type="button"
              className="ch-novel-other"
              data-novel-row
              onClick={() => ctx.openProject(p.id)}
            >
              <b>{p.title}</b>
              <small>{openedWhen(t, ctx.language, p.updatedAt)}</small>
            </button>
            <MoreButton
              label={t('thingMenu.actionsOf.project', { name: p.title })}
              shortcut={menuKey}
              open={ctx.menuOf === `project:${p.id}`}
              onOpen={() => openOtherMenu(p)}
            />
          </div>
        ),
      )}
      <div className="ch-novel-actions">
        <button
          type="button"
          className="ch-btn ch-novel-all"
          data-novel-row
          data-command="openLibrary"
          onClick={() => ctx.openLibrary()}
        >
          {t('novel.all')}
          {ctx.shortcutLabel('openLibrary') && <kbd>{ctx.shortcutLabel('openLibrary')}</kbd>}
        </button>
        <button
          type="button"
          className="ch-btn"
          data-novel-row
          data-command="newProject"
          onClick={() => ctx.openLibrary(true)}
        >
          {t('novel.new')}
        </button>
      </div>
      {!editing && (
        <p className="ch-novel-hint">{t(versionFocused ? 'novel.hintVersion' : 'novel.hint')}</p>
      )}
    </div>
  );
}

/**
 * A name as a field (the author writes: sunk, with the vermilion rule): ⏎
 * keeps it, Échap cancels (the sheet handles it); an empty or unchanged name
 * is not saved.
 */
function NameField({
  initial,
  label,
  submit,
  lead,
  note,
  className = '',
  onDone,
}: {
  readonly initial: string;
  readonly label: string;
  readonly submit: string;
  /** Said before the note, in ink: what the thing named is (a first working version). */
  readonly lead?: string;
  readonly note?: string;
  readonly className?: string;
  readonly onDone: (name: string | null) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <form
      className={`ch-novel-renaming ${className}`}
      onSubmit={(event) => {
        event.preventDefault();
        const next = value.trim();
        onDone(next && next !== initial ? next : null);
      }}
    >
      <input
        ref={input}
        value={value}
        aria-label={label}
        onChange={(event) => setValue(event.target.value)}
      />
      {lead && <p className="ch-novel-renaming-lead">{lead}</p>}
      {note && <p className="ch-novel-renaming-note">{note}</p>}
      <div className="ch-novel-renaming-foot">
        <button type="submit" className="ch-btn is-author is-lit" disabled={!value.trim()}>
          {submit}
          <kbd>⏎</kbd>
        </button>
        <button type="button" className="ch-btn" onClick={() => onDone(null)}>
          {t('novel.cancel')}
          <kbd>{t('close.key')}</kbd>
        </button>
      </div>
    </form>
  );
}
