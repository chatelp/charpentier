import {
  activeVersionId,
  MAIN_VERSION,
  sceneIsCommon,
  checkpointText,
  createVariantFromCheckpoint,
  fragmentPlainText,
  listCheckpoints,
  moveScene,
  moveSceneStep,
  readProjectMeta,
  restoreCheckpoint,
  setActiveVariant,
  variantFragment,
  type CheckpointInfo,
} from '@charpentier/schema';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Doc as YDoc } from 'yjs';
import type * as Y from 'yjs';
import { formatCheckpointDate, variantLabel } from '../commands/variant-commands';
import { sceneNumbers } from '../atelier/atelier-data';
import { countWords } from '../editor/word-count';
import { useDocSnapshot } from '../hooks/use-doc-snapshot';
import type { WorkspaceContext } from '../workspace/workspace-context';
import { useSceneHistory } from './use-scene-history';
import './overview.css';
import { CloseButton } from '../icons/CloseButton';
import { renameProjectEverywhere } from '../workspace/default-scene';
import '../workspace/novel.css';
import { useActiveVersionName } from '../workspace/NovelTitle';
import { useHostWords } from '../app/host-words';
import { isMenuKey, MENU_KEY, menuAnchor, menuGesture, type MenuPointer } from '../menu/gestures';
import { MoreButton } from '../menu/MoreButton';
import type { ThingMenu } from '../menu/thing-menu';
import {
  chapterMenu,
  sceneMenu,
  variantMenu,
  type DrawerHands,
} from '../navigator/navigator-menus';
import { cardNeighbour, checkpointMenu, HEAD_KEYS, OVERVIEW_KEYS } from './overview-menus';

const readCheckpoints = (doc: Y.Doc) => listCheckpoints(doc);
/** Restore points shown in the strip; the others through « Tous (N)… ». */
const SHOWN_CHECKPOINTS = 3;
/** Opening lines of a restore point in its preview. */
const PREVIEW_LENGTH = 220;

/** Moves the focus to the previous or next chip of the same group in the strip. */
function stepChip(from: HTMLElement, step: number) {
  const chips = [
    ...(from.closest('[data-strip-group]')?.querySelectorAll<HTMLElement>('[data-chip]') ?? []),
  ];
  chips[Math.max(0, Math.min(chips.length - 1, chips.indexOf(from) + step))]?.focus();
}

export interface OverviewProps {
  readonly ctx: WorkspaceContext;
  /** False while the command line is open on top. */
  readonly active: boolean;
  /** Open a scene and go back to writing. */
  readonly onOpen: (sceneId: string) => void;
  readonly onClose: () => void;
  /** A restore point of the open scene: its preview shows at once (from the drawer's menu). */
  readonly preview?: string | null;
  /** The Compagnon's key, at the strip's right end, before the help (DESIGN 1.25). */
  readonly compagnon?: ReactNode;
}

/**
 * Overview of the manuscript (docs/DESIGN.md §4.4): a column per chapter, a
 * card per scene. Arrows move, ⌥ + arrows move the scene, ↵ writes, Échap goes back.
 */
export function Overview({
  ctx,
  active,
  onOpen,
  onClose,
  preview: asked,
  compagnon,
}: OverviewProps) {
  const { t, i18n } = useTranslation();
  const host = useHostWords();
  const { outline } = ctx;
  const words = ctx.sceneWords;
  const numbers = useMemo(() => sceneNumbers(outline), [outline]);
  const [selectedId, setSelectedId] = useState(ctx.sceneId);
  const cards = useRef(new Map<string, HTMLElement>());
  const heads = useRef(new Map<string, HTMLElement>());
  const number = new Intl.NumberFormat(i18n.language);

  const all = outline.flatMap((c, ci) => c.scenes.map((s, si) => ({ scene: s, ci, si })));
  const selected = all.find((x) => x.scene.id === selectedId) ?? all[0];

  const total = [...words.values()].reduce((a, b) => a + b, 0);
  const title = useDocSnapshot(ctx.root, readProjectMeta)?.title ?? '';
  // Working versions (DESIGN 1.20): the active one under the title, and on its own scenes.
  const versionName = useActiveVersionName(ctx.root);
  const activeVersion = activeVersionId(ctx.root);
  // The title renamed in place (docs/DESIGN.md §4.8, 1.19): R, or « Renommer ».
  const [renaming, setRenaming] = useState(false);
  // The card that has the light has the focus, when the light moves and when the focus was
  // lost with its element; a chip of the strip or a chapter's name keeps it otherwise.
  const focusedCard = useRef<string | null>(null);
  // What a menu's action left to focus (a card, a chapter's name), once it is there.
  const toFocus = useRef<string | null>(null);
  const [, setFocusAsked] = useState(0);
  const menuOpen = ctx.menuOf !== null;
  const focusThing = (id: string | undefined) => {
    if (!id) return;
    toFocus.current = id;
    setFocusAsked((n) => n + 1);
  };
  useEffect(() => {
    if (!active || !selected || renaming || menuOpen) return;
    const moved = focusedCard.current !== selected.scene.id;
    focusedCard.current = selected.scene.id;
    const asked = toFocus.current;
    toFocus.current = null;
    const there = asked && (cards.current.get(asked) ?? heads.current.get(asked));
    const focused = document.activeElement;
    if (there) there.focus();
    else if (moved || !focused || focused === document.body)
      cards.current.get(selected.scene.id)?.focus();
  });
  const doneRenaming = (next: string | null) => {
    setRenaming(false);
    if (next) void renameProjectEverywhere(ctx.platform, ctx.projectId, next, ctx.root);
  };

  // ─── The strip: variants and restore points of the selected scene (docs/DESIGN.md §4.4) ───
  const history = useSceneHistory(ctx.platform, ctx.projectId, selected?.scene.id);
  const allCheckpoints = useDocSnapshot(history?.historyDoc ?? noHistoryDoc(), readCheckpoints);
  const checkpoints = history
    ? allCheckpoints.filter((c) => c.variantId === selected?.scene.activeVariantId)
    : [];
  const [previewId, setPreviewId] = useState<string | null>(asked ?? null);
  const preview = checkpoints.find((c) => c.id === previewId);
  const previewRef = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    if (preview) previewRef.current?.focus();
  }, [preview]);

  // Two neighbouring points of the same minute get their seconds.
  const chipDate = (
    c: CheckpointInfo,
    before: CheckpointInfo | undefined,
    after: CheckpointInfo | undefined,
  ) => {
    const label = formatCheckpointDate(ctx, c.createdAt);
    const same = (other: CheckpointInfo | undefined) =>
      other !== undefined && formatCheckpointDate(ctx, other.createdAt) === label;
    return same(before) || same(after) ? formatCheckpointDate(ctx, c.createdAt, true) : label;
  };
  /** The date a chip of the strip shows. */
  const shownDate = (index: number) => {
    const checkpoint = checkpoints[index];
    const next = index + 1 < SHOWN_CHECKPOINTS ? checkpoints[index + 1] : undefined;
    return checkpoint ? chipDate(checkpoint, checkpoints[index - 1], next) : '';
  };
  const reasonOf = (c: CheckpointInfo) =>
    c.label ? `« ${c.label} »` : t(`history.reason.${c.reason}`);
  const closePreview = () => {
    setPreviewId(null);
    strip.current?.querySelector<HTMLElement>(`[data-chip="${previewId}"]`)?.focus();
  };
  const restore = (checkpoint: CheckpointInfo) => {
    if (!history) return;
    restoreCheckpoint(history.sceneDoc, history.historyDoc, checkpoint.id);
    ctx.notify(
      t('status.checkpointRestored', { date: formatCheckpointDate(ctx, checkpoint.createdAt) }),
    );
    closePreview();
  };
  const toVariant = (checkpoint: CheckpointInfo) => {
    if (!history || !selected) return;
    const name = formatCheckpointDate(ctx, checkpoint.createdAt);
    createVariantFromCheckpoint(ctx.root, history.sceneDoc, history.historyDoc, selected.scene.id, {
      checkpointId: checkpoint.id,
      name,
      activate: true,
    });
    ctx.notify(t('status.variantCreated', { name }));
    closePreview();
  };
  const allPoints = () =>
    ctx.openPalette({
      kind: 'pick',
      placeholder: t('palette.pickCheckpoint'),
      empty: t('palette.noCheckpoints'),
      items: checkpoints.map((c) => ({
        id: c.id,
        label: [formatCheckpointDate(ctx, c.createdAt), c.label].filter(Boolean).join(' · '),
        detail: t(`history.reason.${c.reason}`),
      })),
      onPick: setPreviewId,
    });

  // ─── The menu of a thing (docs/DESIGN.md §4.7) ──────────────────────────
  const menuKey = host.key(MENU_KEY);
  const hands: DrawerHands = {
    focus: focusThing,
    open: onOpen,
    keys: OVERVIEW_KEYS,
    neighbour: cardNeighbour,
  };
  /**
   * `line`: what has the focus again; its « ⋯ » is in `around`. The menu is the page's here,
   * of the strip's chips too: it opens over the page.
   */
  const openMenu = (
    id: string,
    build: (c: WorkspaceContext) => ThingMenu | null,
    line: HTMLElement | null,
    around: HTMLElement | null,
    pointer?: MenuPointer,
  ) => {
    const anchor = menuAnchor(around, pointer);
    if (anchor) ctx.openMenu({ id, anchor, surface: 'page', line, build });
  };
  const openCardMenu = (sceneId: string, pointer?: MenuPointer) => {
    const card = cards.current.get(sceneId) ?? null;
    openMenu(`scene:${sceneId}`, (c) => sceneMenu(c, sceneId, hands), card, card, pointer);
  };
  const openChapterMenu = (chapterId: string, pointer?: MenuPointer) => {
    const head = heads.current.get(chapterId) ?? null;
    // On a chapter's name, no key of the list but the menu's own acts.
    const bare = { ...hands, keys: HEAD_KEYS };
    openMenu(`chapter:${chapterId}`, (c) => chapterMenu(c, chapterId, bare), head, head, pointer);
  };
  // The menu reads the documents of the strip's scene as they are when it shows.
  const stripDocs = useRef(history);
  useEffect(() => {
    stripDocs.current = history;
  });
  const openChipMenu = (chip: HTMLElement | null, pointer?: MenuPointer) => {
    const id = chip?.dataset['chip'];
    const line = chip?.parentElement;
    if (!chip || !id || !line || !selected) return;
    const sceneId = selected.scene.id;
    const at = checkpoints.findIndex((c) => c.id === id);
    const checkpoint = checkpoints[at];
    if (checkpoint)
      openMenu(
        `checkpoint:${id}`,
        (c) =>
          checkpointMenu(c, `${shownDate(at)} · ${reasonOf(checkpoint)}`, {
            preview: () => setPreviewId(id),
            restore: () => restore(checkpoint),
            toVariant: () => toVariant(checkpoint),
          }),
        chip,
        line,
        pointer,
      );
    else if (selected.scene.variants.some((v) => v.id === id))
      openMenu(
        `variant:${id}`,
        (c) =>
          variantMenu(
            c,
            id,
            hands,
            sceneId === c.sceneId ? c : { sceneId, sceneDocs: stripDocs.current },
          ),
        chip,
        line,
        pointer,
      );
  };

  const onStripKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const chip = target.closest<HTMLElement>('[data-chip]');
    if (chip && isMenuKey(event)) {
      event.preventDefault();
      event.stopPropagation();
      openChipMenu(chip);
      return;
    }
    const checkpoint = checkpoints.find((c) => c.id === chip?.dataset['chip']);
    if (checkpoint && event.key === 'Enter' && event.shiftKey) {
      // ⇧⏎ on a restore point, as in its preview: a variant of it.
      event.preventDefault();
      if (!event.repeat) toVariant(checkpoint);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      stepChip(target, event.key === 'ArrowRight' ? 1 : -1);
    } else if (event.key === 'Escape') {
      // Up to the cards.
      event.preventDefault();
      if (selected) cards.current.get(selected.scene.id)?.focus();
    }
    // ↵ on a chip is the button's own click.
  };

  /** On a chapter's name, reached by ↑ from its first card: ↓ back, ←→, M. */
  const onHeadKeyDown = (event: KeyboardEvent<HTMLElement>, ci: number) => {
    // (Échap goes back to the text, as from a card.)
    if (event.key === 'Escape') return;
    event.stopPropagation();
    const chapter = outline[ci];
    if (!chapter || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isMenuKey(event)) {
      event.preventDefault();
      openChapterMenu(chapter.id);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusThing(chapter.scenes[0]?.id);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      focusThing(outline[ci + (event.key === 'ArrowRight' ? 1 : -1)]?.id);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('.ch-overview-strip, input')) return;
    if (
      event.key.toLowerCase() === 'r' &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !renaming
    ) {
      event.preventDefault();
      event.stopPropagation();
      setRenaming(true);
      return;
    }
    if (!selected) return;
    const { ci, si, scene } = selected;
    const handled = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    const column = (i: number) => outline[i]?.scenes ?? [];
    const key = event.key.toLowerCase();
    if (event.key === 'Escape') {
      handled();
      onClose();
    } else if (isMenuKey(event)) {
      handled();
      openCardMenu(scene.id);
    } else if ((key === 'v' || key === 'h') && !event.metaKey && !event.ctrlKey && !event.altKey) {
      // V, H: into the variants or the restore points of the strip.
      handled();
      strip.current?.querySelector<HTMLElement>(`[data-strip-group="${key}"] [data-chip]`)?.focus();
    } else if (event.key === 'Enter') {
      handled();
      onOpen(scene.id);
    } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      handled();
      moveSceneStep(ctx.root, scene.id, event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      handled();
      // Like ⌥↑↓ across a chapter boundary: end of the previous one, start of the next.
      const right = event.key === 'ArrowRight';
      const target = outline[ci + (right ? 1 : -1)];
      if (target)
        moveScene(ctx.root, scene.id, {
          chapterId: target.id,
          index: right ? 0 : target.scenes.length,
        });
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      handled();
      const next = column(ci)[si + (event.key === 'ArrowDown' ? 1 : -1)];
      if (next) setSelectedId(next.id);
      // From the first card, up to the chapter's name (its menu).
      else if (event.key === 'ArrowUp') focusThing(outline[ci]?.id);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      handled();
      const step = event.key === 'ArrowRight' ? 1 : -1;
      // Next chapter that has scenes, same rank or its last scene.
      for (let i = ci + step; i >= 0 && i < outline.length; i += step) {
        const scenes = column(i);
        const next = scenes[Math.min(si, scenes.length - 1)];
        if (next) {
          setSelectedId(next.id);
          break;
        }
      }
    }
  };

  return (
    <section className="ch-overview" aria-label={t('overview.label')} onKeyDown={onKeyDown}>
      <CloseButton purpose="toText" onClose={onClose} corner />
      <h2 className="ch-overview-title">
        {renaming ? (
          <TitleField title={title} onDone={doneRenaming} />
        ) : (
          <>
            {title}
            <span className="ch-overview-tools">
              <button type="button" className="ch-btn" onClick={() => setRenaming(true)}>
                {t('novel.rename')}
                <kbd>{t('novel.renameKey')}</kbd>
              </button>
              <button type="button" className="ch-btn" onClick={() => ctx.openLibrary()}>
                {t('novel.all')}
                {ctx.shortcutLabel('openLibrary') && <kbd>{ctx.shortcutLabel('openLibrary')}</kbd>}
              </button>
            </span>
          </>
        )}
      </h2>
      <p className="ch-overview-sub">
        {/* The active version as in the title button: Literata italic, the author's ink (1.20). */}
        {versionName && (
          <>
            <span className="ch-overview-version">{versionName}</span>
            {' · '}
          </>
        )}
        {[
          t('overview.chapters', { count: outline.length }),
          t('overview.scenes', { count: all.length }),
          t('overview.words', { count: total, formatted: number.format(total) }),
        ].join(' · ')}
      </p>
      <div className="ch-overview-cols">
        {outline.map((chapter, ci) => (
          <div key={chapter.id} className="ch-overview-col" role="group" aria-label={chapter.title}>
            <h3
              ref={(el) => {
                if (el) heads.current.set(chapter.id, el);
                else heads.current.delete(chapter.id);
              }}
              tabIndex={-1}
              onKeyDown={(event) => onHeadKeyDown(event, ci)}
              onContextMenu={(event) =>
                menuGesture(event, (pointer) => openChapterMenu(chapter.id, pointer))
              }
            >
              <span className="ch-overview-col-name">{chapter.title}</span>
              <span className="ch-overview-col-words">
                {number.format(chapter.scenes.reduce((a, s) => a + (words.get(s.id) ?? 0), 0))}
              </span>
              <MoreButton
                label={t('thingMenu.actionsOf.chapter', { name: chapter.title })}
                shortcut={menuKey}
                open={ctx.menuOf === `chapter:${chapter.id}`}
                onOpen={() => openChapterMenu(chapter.id)}
              />
            </h3>
            {chapter.scenes.map((scene) => (
              <article
                key={scene.id}
                ref={(el) => {
                  if (el) cards.current.set(scene.id, el);
                  else cards.current.delete(scene.id);
                }}
                tabIndex={scene.id === selected?.scene.id ? 0 : -1}
                aria-current={scene.id === ctx.sceneId ? 'true' : undefined}
                aria-label={`${numbers.get(scene.id) ?? ''} ${scene.title}`}
                className={[
                  'ch-card',
                  scene.id === ctx.sceneId && 'is-current',
                  scene.id === selected?.scene.id && 'is-selected',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onFocus={() => setSelectedId(scene.id)}
                onClick={() => setSelectedId(scene.id)}
                onDoubleClick={() => onOpen(scene.id)}
                onContextMenu={(event) =>
                  menuGesture(event, (pointer) => openCardMenu(scene.id, pointer))
                }
              >
                <MoreButton
                  label={t('thingMenu.actionsOf.scene', { name: scene.title })}
                  shortcut={menuKey}
                  open={ctx.menuOf === `scene:${scene.id}`}
                  onOpen={() => openCardMenu(scene.id)}
                />
                <div className="ch-card-n">{numbers.get(scene.id)}</div>
                <div className="ch-card-t">
                  {scene.title}
                  {versionName &&
                    activeVersion !== MAIN_VERSION &&
                    !sceneIsCommon(ctx.root, scene.id, activeVersion) && (
                      <span className="ch-card-version">{versionName}</span>
                    )}
                </div>
                <div className="ch-card-m">
                  <span>
                    {words.has(scene.id)
                      ? t('footer.words', { count: words.get(scene.id) ?? 0 })
                      : ''}
                  </span>
                  {scene.variants.length > 1 && (
                    <span>{t('overview.variants', { count: scene.variants.length })}</span>
                  )}
                </div>
              </article>
            ))}
          </div>
        ))}
      </div>
      {selected && (
        <footer
          ref={strip}
          className="ch-overview-strip ch-raised ch-tool"
          aria-label={t('overview.stripOf', { title: selected.scene.title })}
          onKeyDown={onStripKeyDown}
        >
          {preview && history && (
            <CheckpointPreview
              ref={previewRef}
              ctx={ctx}
              checkpoint={preview}
              text={checkpointText(history.historyDoc, preview.id)}
              current={fragmentPlainText(
                variantFragment(history.sceneDoc, selected.scene.activeVariantId),
              )}
              variant={variantLabel(t, selected.scene, selected.scene.activeVariantId)}
              onRestore={() => restore(preview)}
              onVariant={() => toVariant(preview)}
              onClose={closePreview}
            />
          )}
          <div
            className="ch-strip-group"
            data-strip-group="v"
            role="group"
            aria-label={t('overview.variantsGroup')}
          >
            <span className="ch-label">
              {t('overview.variantsGroup')} <kbd>{t('overview.variantsKey')}</kbd>
            </span>
            <ul className="ch-strip-things" role="none">
              {selected.scene.variants.map((v) => (
                <StripThing
                  key={v.id}
                  label={t('thingMenu.actionsOf.variant', {
                    name: variantLabel(t, selected.scene, v.id),
                  })}
                  menuKey={menuKey}
                  open={ctx.menuOf === `variant:${v.id}`}
                  onMenu={openChipMenu}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    data-chip={v.id}
                    className={`ch-chip ch-strip-chip${v.id === selected.scene.activeVariantId ? ' is-chosen' : ''}`}
                    onClick={() => setActiveVariant(ctx.root, selected.scene.id, v.id)}
                  >
                    {variantLabel(t, selected.scene, v.id)}
                  </button>
                </StripThing>
              ))}
            </ul>
          </div>
          <div
            className="ch-strip-group"
            data-strip-group="h"
            role="group"
            aria-label={t('overview.restoreGroup')}
          >
            <span className="ch-label">
              {t('overview.restoreGroup')} <kbd>{t('overview.restoreKey')}</kbd>
            </span>
            {checkpoints.length === 0 && (
              <span className="ch-strip-none">{t('overview.noCheckpoint')}</span>
            )}
            <ul className="ch-strip-things" role="none">
              {checkpoints.slice(0, SHOWN_CHECKPOINTS).map((c, i) => (
                <StripThing
                  key={c.id}
                  label={t('thingMenu.actionsOf.checkpoint', {
                    name: `${shownDate(i)} · ${reasonOf(c)}`,
                  })}
                  menuKey={menuKey}
                  open={ctx.menuOf === `checkpoint:${c.id}`}
                  onMenu={openChipMenu}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    data-chip={c.id}
                    className={`ch-chip ch-strip-chip${c.id === previewId ? ' is-lit' : ''}`}
                    onClick={() => setPreviewId(c.id)}
                  >
                    {shownDate(i)}{' '}
                    <span className="ch-strip-reason">
                      {'· '}
                      {reasonOf(c)}
                    </span>
                  </button>
                </StripThing>
              ))}
            </ul>
            {checkpoints.length > SHOWN_CHECKPOINTS && (
              <button
                type="button"
                tabIndex={-1}
                data-chip="all"
                className="ch-strip-more"
                onClick={allPoints}
              >
                {t('overview.allCheckpoints', { count: checkpoints.length })}
              </button>
            )}
          </div>
          {compagnon}
          <span className="ch-overview-hint">{t('overview.hint', { alt: host.alt })}</span>
        </footer>
      )}
    </section>
  );
}

/** A variant or a restore point in the strip: its chip, and its « ⋯ » at the right end. */
function StripThing({
  label,
  menuKey,
  open,
  onMenu,
  children,
}: {
  readonly label: string;
  readonly menuKey: string;
  readonly open: boolean;
  readonly onMenu: (chip: HTMLElement | null, pointer?: MenuPointer) => void;
  readonly children: ReactNode;
}) {
  const line = useRef<HTMLLIElement>(null);
  const chip = () => line.current?.querySelector<HTMLElement>('[data-chip]') ?? null;
  return (
    <li
      ref={line}
      role="none"
      className="ch-strip-thing"
      onContextMenu={(event) => menuGesture(event, (pointer) => onMenu(chip(), pointer))}
    >
      {children}
      <MoreButton label={label} shortcut={menuKey} open={open} onOpen={() => onMenu(chip())} />
    </li>
  );
}

/** An empty document, while the selected scene's history opens. */
let emptyHistory: Y.Doc | undefined;
function noHistoryDoc(): Y.Doc {
  emptyHistory ??= new YDoc();
  return emptyHistory;
}

/**
 * The preview of a restore point, above the strip (docs/DESIGN.md §4.4): its
 * date and reason, the opening lines of that version, the difference in words,
 * and what can be done with it. ↵ restores, ⇧↵ makes it a variant, Échap closes.
 */
function CheckpointPreview({
  ref,
  ctx,
  checkpoint,
  text,
  current,
  variant,
  onRestore,
  onVariant,
  onClose,
}: {
  readonly ref: Ref<HTMLDivElement>;
  readonly ctx: WorkspaceContext;
  readonly checkpoint: CheckpointInfo;
  readonly text: string;
  readonly current: string;
  readonly variant: string;
  readonly onRestore: () => void;
  readonly onVariant: () => void;
  readonly onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const host = useHostWords();
  const number = new Intl.NumberFormat(i18n.language);
  const words = countWords(text);
  const delta = words - countWords(current);
  const opening = text.replace(/\s+/g, ' ').trim();
  const reason = checkpoint.label
    ? `« ${checkpoint.label} »`
    : t(`history.reason.${checkpoint.reason}`);
  return (
    <div
      ref={ref}
      className="ch-checkpoint-preview ch-raised ch-tool"
      role="dialog"
      aria-label={formatCheckpointDate(ctx, checkpoint.createdAt)}
      tabIndex={-1}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          if (event.shiftKey) onVariant();
          else onRestore();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <p className="ch-checkpoint-head">
        {formatCheckpointDate(ctx, checkpoint.createdAt)} · {reason}
      </p>
      <p className="ch-checkpoint-text">
        {opening
          ? opening.length > PREVIEW_LENGTH
            ? `${opening.slice(0, PREVIEW_LENGTH)}…`
            : opening
          : t('history.emptyText')}
      </p>
      <p className="ch-checkpoint-words">
        {t(
          delta < 0
            ? 'overview.previewWordsLess'
            : delta > 0
              ? 'overview.previewWordsMore'
              : 'overview.previewWordsSame',
          {
            count: words,
            words: number.format(words),
            delta: number.format(Math.abs(delta)),
            variant,
          },
        )}
      </p>
      <p className="ch-note-actions">
        <button type="button" tabIndex={-1} className="ch-btn is-author" onClick={onRestore}>
          {t('overview.restore')} <kbd>{t('overview.restoreActionKey')}</kbd>
        </button>
        <button type="button" tabIndex={-1} className="ch-btn" onClick={onVariant}>
          {t('overview.toVariant')} <kbd>{host.key('Shift-Enter')}</kbd>
        </button>
        <button type="button" tabIndex={-1} className="ch-btn" onClick={onClose}>
          {t('overview.close')} <kbd>{t('overview.closeKey')}</kbd>
        </button>
      </p>
    </div>
  );
}

/** The overview's title as a field: ⏎ renames, Échap cancels; an empty title is not saved. */
function TitleField({
  title,
  onDone,
}: {
  readonly title: string;
  readonly onDone: (title: string | null) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <input
      ref={input}
      className="ch-overview-title-field"
      value={value}
      aria-label={t('novel.titleField')}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => onDone(null)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          const next = value.trim();
          onDone(next && next !== title ? next : null);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onDone(null);
        }
      }}
    />
  );
}
