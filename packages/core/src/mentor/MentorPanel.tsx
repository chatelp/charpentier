import {
  dismissSignal,
  rejectEntity,
  rejectProposal,
  resolveSignal,
  type EntityModule,
  type FieldRef,
  type OutlineChapter,
  type Signal,
} from '@charpentier/schema';
import { acceptAndKeep, validateSheet } from '../atelier/atelier-actions';
import { firstEvidenceScene } from '../atelier/atelier-data';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { playSound } from '../sound/sounds';
import type * as Y from 'yjs';
import { readAtelier, sceneNumbers, shownValue, type SheetTarget } from '../atelier/atelier-data';
import { moduleDefs, type AtelierModule } from '../atelier/module-defs';
import { useDocSnapshot } from '../hooks/use-doc-snapshot';
import { toRoman } from '../workspace/roman';
import { signalLevel } from './signal-decorations';
import { StyleCitation } from './StyleCitation';
import { PanelTitle } from '../icons/Pictogram';
import { PanelEntryContext, usePanelEntry } from '../workspace/panel-entry';
import { usePlatform } from '../app/platform-context';
import { useHostWords } from '../app/host-words';
import { isMenuKey, MENU_KEY, menuAnchor, menuGesture, type MenuPointer } from '../menu/gestures';
import { MoreButton } from '../menu/MoreButton';
import { OwnMenuHost, useOwnMenu } from '../menu/OwnMenu';
import type { ThingMenu } from '../menu/thing-menu';
import { pointMenu } from './point-menu';

export interface MentorPanelProps {
  readonly root: Y.Doc;
  readonly outline: readonly OutlineChapter[];
  readonly sceneId: string;
  readonly signals: readonly Signal[];
  /** Order of this scene's signals in its text. */
  readonly sceneOrder: readonly string[];
  readonly tab: 'points' | 'conversation';
  readonly onTab: (tab: 'points' | 'conversation') => void;
  /** Goes to the passage (opening its scene) and unfolds the note. */
  readonly onGoTo: (signal: Signal) => void;
  /** Opens a sheet in the Atelier. */
  readonly onOpenSheet: (rail: AtelierModule, target: SheetTarget) => void;
  /** The style choice a remark relies on, opened beside the text (phase 6.4). */
  readonly onOpenStyleChoice?: (entityId: string) => void;
  readonly onClose: () => void;
  readonly conversation?: ReactNode;
  readonly header?: ReactNode;
  /** When the Compagnon cannot answer: the block at the head of both tabs (DESIGN 1.32). */
  readonly blocked?: ReactNode;
  readonly active: boolean;
  /** The author's gestures to enter the panel so far: each one gives it the focus, nothing else does. */
  readonly entry: number;
  /** Nothing to deal with: what to do instead (ask for the Compagnon's opinion on the scene). */
  readonly onAnalyze?: () => void;
  readonly analyzeShortcut?: string | undefined;
  /**
   * A passing state, the panel title's only context (docs/DESIGN.md §4.5,
   * 1.24): « lit la scène… », « hors ligne », « sans clé ». Nothing at rest:
   * the tab and the slider below already say the points and the level.
   */
  readonly state?: string | undefined;
  /**
   * The remarks of each background work, grouped at the head of the panel
   * whatever the scene, until they are all dealt with (docs/DESIGN.md §4.5).
   */
  readonly workGroups?: readonly {
    readonly key: string;
    readonly label: string;
    readonly signalIds: readonly string[];
  }[];
}

/** A sheet proposal of the Compagnon waiting for the author (a whole entry, or one field). */
interface Proposal {
  readonly id: string;
  readonly module: EntityModule;
  readonly entityId: string;
  /** The field proposed, or undefined for a whole new entry. */
  readonly field?: string;
  readonly title: string;
  readonly detail: string;
  readonly sceneId?: string;
}

type Point =
  | { readonly kind: 'signal'; readonly id: string; readonly signal: Signal }
  | { readonly kind: 'proposal'; readonly id: string; readonly proposal: Proposal };

interface Group {
  readonly key: string;
  readonly label: string;
  readonly points: readonly Point[];
}

const railOf = (module: FieldRef['module']): AtelierModule =>
  module === 'acts' || module === 'arcs' ? 'structure' : module;

/**
 * The right panel (docs/DESIGN.md §4.3): points to deal with — this scene,
 * the other chapters, the sheets proposed — and the conversation.
 * J/K or ↑↓ to move, ↵ to the passage or the sheet, R resolved, I ignore,
 * V validate and X reject a proposal, Échap closes.
 */
export function MentorPanel(props: MentorPanelProps) {
  const { t } = useTranslation();
  const host = useHostWords();
  const primary = usePlatform().keybindings.primaryModifier;
  const { signals, sceneId, outline, sceneOrder, root } = props;
  const numbers = useMemo(() => sceneNumbers(outline), [outline]);
  const atelier = useDocSnapshot(root, readAtelier);
  const [selectedId, setSelectedId] = useState<string>();
  const list = useRef<HTMLUListElement>(null);
  const panel = useRef<HTMLElement>(null);

  const proposals = useMemo((): Proposal[] => {
    const found: Proposal[] = [];
    for (const module of ['characters', 'worldRules', 'clues', 'acts', 'arcs'] as const) {
      const def = moduleDefs[module];
      if (def.kind !== 'entity') continue;
      for (const entity of atelier.entities[module]) {
        const name = String(
          shownValue(entity.fields[def.titleField] ?? { status: undefined, rejected: [] }) ?? '',
        );
        const evidenceOf = (field: string) => firstEvidenceScene(entity.fields[field]);
        if (entity.status === 'proposed') {
          found.push({
            id: `entity:${entity.id}`,
            module,
            entityId: entity.id,
            title: name || t(`atelier.untitled.${module}`),
            detail: t(`mentor.proposal.new.${module}`),
            ...(evidenceOf(def.titleField) && { sceneId: evidenceOf(def.titleField) }),
          });
          continue;
        }
        for (const [field, state] of Object.entries(entity.fields)) {
          if (state.status !== 'proposed') continue;
          const label = t(`atelier.fields.${module}.${field}` as 'atelier.fields.meta.pitch', {
            defaultValue: field,
          });
          const value = state.proposal?.value;
          found.push({
            id: `field:${entity.id}:${field}`,
            module,
            entityId: entity.id,
            field,
            title: `${name} · ${label}`,
            detail: typeof value === 'string' ? value : t('mentor.proposal.value'),
            ...(evidenceOf(field) && { sceneId: evidenceOf(field) }),
          });
        }
      }
    }
    return found;
  }, [atelier, t]);

  const workGroups = props.workGroups;
  const groups: Group[] = useMemo(() => {
    const sig = (s: Signal): Point => ({ kind: 'signal', id: s.id, signal: s });
    const ofWork = new Set(workGroups?.flatMap((g) => g.signalIds));
    const byWork = (workGroups ?? []).map((g) => ({
      key: `work:${g.key}`,
      label: g.label,
      points: signals.filter((s) => g.signalIds.includes(s.id)).map(sig),
    }));
    const others = signals.filter((s) => !ofWork.has(s.id));
    const here = others
      .filter((s) => s.textAnchor?.sceneId === sceneId)
      .sort((a, b) => sceneOrder.indexOf(a.id) - sceneOrder.indexOf(b.id))
      .map(sig);
    const byChapter = outline.map((chapter, ci) => ({
      key: `chapter:${chapter.id}`,
      label: t('mentor.groups.chapter', { numeral: toRoman(ci + 1) }),
      points: others
        .filter(
          (s) =>
            s.textAnchor &&
            s.textAnchor.sceneId !== sceneId &&
            chapter.scenes.some((sc) => sc.id === s.textAnchor?.sceneId),
        )
        .map(sig),
    }));
    return [
      ...byWork,
      { key: 'scene', label: t('mentor.groups.scene'), points: here },
      ...byChapter,
      {
        key: 'sheets',
        label: t('mentor.groups.sheets'),
        points: others.filter((s) => !s.textAnchor && s.fieldRef).map(sig),
      },
      {
        key: 'proposals',
        label: t('mentor.groups.proposals'),
        points: proposals.map((p): Point => ({ kind: 'proposal', id: p.id, proposal: p })),
      },
      {
        key: 'project',
        label: t('mentor.groups.project'),
        points: others.filter((s) => !s.textAnchor && !s.fieldRef).map(sig),
      },
    ].filter((g) => g.points.length > 0);
  }, [signals, sceneId, sceneOrder, outline, proposals, workGroups, t]);

  const flat = groups.flatMap((g) => g.points);
  const selected = flat.find((p) => p.id === selectedId) ?? flat[0];

  const focusSelected = () => {
    const item = list.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    // Nothing to deal with: the panel itself takes the focus (Échap still closes it).
    (item ?? panel.current)?.focus();
  };
  // The points take the focus when the author enters the panel, and never by
  // themselves: R, I, V and X act here, and must not catch a sentence meant for the text.
  usePanelEntry(props.entry, props.active && props.tab === 'points', focusSelected);
  // The focus follows the selection the author moves with the keys of the list.
  const follow = useRef(false);
  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    focusSelected();
  }, [selected?.id]);

  const decide = (proposal: Proposal, accept: boolean) => {
    playSound(accept ? 'click' : 'toc');
    if (proposal.field) {
      const ref: FieldRef = {
        module: proposal.module,
        entityId: proposal.entityId,
        field: proposal.field,
      };
      if (accept) acceptAndKeep(root, ref);
      else rejectProposal(root, ref);
    } else if (accept) {
      // A new entry is taken with its name; its other fields wait for the author, one by one.
      validateSheet(root, proposal.module, proposal.entityId);
    } else rejectEntity(root, proposal.module, proposal.entityId);
  };

  const open = (point: Point) => {
    if (point.kind === 'signal') props.onGoTo(point.signal);
    else
      props.onOpenSheet(railOf(point.proposal.module), {
        module: point.proposal.module,
        entityId: point.proposal.entityId,
      });
  };

  const deal = (signal: Signal, how: 'resolve' | 'dismiss') => {
    playSound(how === 'resolve' ? 'click' : 'toc');
    if (how === 'resolve') resolveSignal(root, signal.id);
    else dismissSignal(root, signal.id);
  };
  /** The point leaves the list: the next one, else the one before, has the focus. */
  const leave = (point: Point) => {
    const index = flat.indexOf(point);
    setSelectedId((flat[index + 1] ?? flat[index - 1])?.id);
    follow.current = true;
  };

  // ─── The menu of a point (docs/DESIGN.md §4.7) ──────────────────────────
  const menu = useOwnMenu();
  const menuId = (point: Point) => `point:${point.id}`;
  const nameOf = (point: Point) =>
    point.kind === 'proposal'
      ? point.proposal.title
      : (point.signal.title ?? t(`mentor.kind.${point.signal.kind}`));
  const openMenu = (point: Point, pointer?: MenuPointer) => {
    const line =
      list.current?.querySelector<HTMLElement>(`[data-point="${CSS.escape(point.id)}"]`) ?? null;
    const anchor = menuAnchor(line, pointer);
    if (!anchor) return;
    // The keys of the list act on the point that has the light: this one, menu closed too.
    setSelectedId(point.id);
    menu.openMenu({ id: menuId(point), anchor, surface: 'tool', line });
  };
  const menuOfPoint = (point: Point): ThingMenu =>
    pointMenu(
      t,
      primary,
      point.kind === 'signal'
        ? {
            kind: 'signal',
            name: nameOf(point),
            passage: point.signal.textAnchor !== undefined,
            open: () => open(point),
            resolve: () => {
              deal(point.signal, 'resolve');
              leave(point);
            },
            dismiss: () => {
              deal(point.signal, 'dismiss');
              leave(point);
            },
          }
        : {
            kind: 'proposal',
            name: nameOf(point),
            open: () => open(point),
            decide: (accept) => {
              decide(point.proposal, accept);
              leave(point);
            },
          },
    );
  const ids = useId();

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
    // Typing in the conversation, or moving the slider, is not for this list.
    const target = event.target as HTMLElement;
    if (props.tab !== 'points' || target.closest('textarea, input, [role="slider"]')) return;
    const key = event.key.toLowerCase();
    const index = selected ? flat.indexOf(selected) : -1;
    const move = (step: number) => {
      const target = flat[Math.max(0, Math.min(flat.length - 1, index + step))];
      if (target) setSelectedId(target.id);
      follow.current = true;
    };
    if (event.key === 'Escape') {
      event.preventDefault();
      props.onClose();
    } else if (isMenuKey(event) && selected) {
      event.preventDefault();
      openMenu(selected);
    } else if (event.key === 'ArrowDown' || key === 'j') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp' || key === 'k') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Enter' && selected) {
      event.preventDefault();
      open(selected);
    } else if ((key === 'r' || key === 'i') && selected?.kind === 'signal') {
      event.preventDefault();
      deal(selected.signal, key === 'r' ? 'resolve' : 'dismiss');
      leave(selected);
    } else if ((key === 'v' || key === 'x') && selected?.kind === 'proposal') {
      event.preventDefault();
      decide(selected.proposal, key === 'v');
      leave(selected);
    }
  };

  const sceneLabel = (s: Signal): string | undefined =>
    s.textAnchor
      ? numbers.get(s.textAnchor.sceneId)
      : s.fieldRef
        ? t(`atelier.modules.${railOf(s.fieldRef.module)}`)
        : undefined;

  return (
    <>
      <aside
        ref={panel}
        className="ch-mentor-panel ch-raised ch-tool"
        aria-label={t('mentor.panel')}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <PanelTitle
          picto="compagnon"
          variant="mentor"
          onClose={props.onClose}
          name={t('mentor.name')}
          context={props.state}
        />
        <div className="ch-seg" role="tablist" aria-label={t('mentor.panel')}>
          {(['points', 'conversation'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              tabIndex={-1}
              aria-selected={props.tab === tab}
              className={props.tab === tab ? 'is-on' : undefined}
              data-command={tab === 'conversation' ? 'talkToMentor' : undefined}
              onClick={() => props.onTab(tab)}
            >
              {t(`mentor.tabs.${tab}`)}
              {tab === 'points' && flat.length > 0 && (
                <span className="ch-seg-count">{flat.length}</span>
              )}
            </button>
          ))}
        </div>
        {props.header}
        {props.blocked}
        {props.tab === 'conversation' ? (
          <PanelEntryContext.Provider value={props.entry}>
            {props.conversation}
          </PanelEntryContext.Provider>
        ) : (
          <>
            <ul
              ref={list}
              hidden={flat.length === 0}
              className="ch-points"
              role="listbox"
              tabIndex={flat.length ? -1 : 0}
              aria-label={t('mentor.tabs.points')}
            >
              {groups.map((group) => (
                <li key={group.key} role="presentation">
                  <p className="ch-points-group ch-label ch-engraved">{group.label}</p>
                  <ul role="presentation" className="ch-points-items">
                    {group.points.map((point) => (
                      <li
                        key={point.id}
                        role="option"
                        data-point={point.id}
                        aria-selected={point.id === selected?.id}
                        // Its words, without the « ⋯ » and the buttons of its line.
                        aria-labelledby={['kind', 'title', 'message']
                          .map((part) => `${ids}-${part}-${point.id}`)
                          .join(' ')}
                        tabIndex={point.id === selected?.id ? 0 : -1}
                        className="ch-point"
                        onClick={() => setSelectedId(point.id)}
                        onFocus={() => setSelectedId(point.id)}
                        onDoubleClick={() => open(point)}
                        onContextMenu={(event) =>
                          menuGesture(event, (pointer) => openMenu(point, pointer))
                        }
                      >
                        <MoreButton
                          label={t(
                            point.kind === 'signal'
                              ? 'thingMenu.actionsOf.signal'
                              : 'thingMenu.actionsOf.sheet',
                            { name: nameOf(point) },
                          )}
                          shortcut={host.key(MENU_KEY)}
                          open={menu.menuOf === menuId(point)}
                          onOpen={() => openMenu(point)}
                        />
                        {point.kind === 'signal' ? (
                          <>
                            <span
                              className="ch-point-pastille"
                              data-level={signalLevel(point.signal.kind)}
                            />
                            <span id={`${ids}-kind-${point.id}`} className="ch-point-kind ch-label">
                              {t(`mentor.kind.${point.signal.kind}`)}
                              {sceneLabel(point.signal) && <em> · {sceneLabel(point.signal)}</em>}
                            </span>
                            {point.signal.title && (
                              <span id={`${ids}-title-${point.id}`} className="ch-point-title">
                                {point.signal.title}
                              </span>
                            )}
                            <span id={`${ids}-message-${point.id}`} className="ch-point-message">
                              {point.signal.message}
                            </span>
                            {props.onOpenStyleChoice && (
                              <StyleCitation
                                root={root}
                                choiceId={point.signal.styleChoiceId}
                                onOpen={props.onOpenStyleChoice}
                              />
                            )}
                          </>
                        ) : (
                          <>
                            <span className="ch-point-pastille" data-level={2} />
                            <span id={`${ids}-kind-${point.id}`} className="ch-point-kind ch-label">
                              {t(`atelier.kind.${point.proposal.module}`)}
                              {point.proposal.sceneId && numbers.get(point.proposal.sceneId) && (
                                <em> · {numbers.get(point.proposal.sceneId)}</em>
                              )}
                            </span>
                            <span id={`${ids}-title-${point.id}`} className="ch-point-title">
                              {point.proposal.title}
                            </span>
                            <span id={`${ids}-message-${point.id}`} className="ch-point-message">
                              {point.proposal.detail}
                            </span>
                            <span className="ch-point-actions">
                              <button
                                type="button"
                                tabIndex={-1}
                                className="ch-btn is-mentor"
                                onClick={() => decide(point.proposal, true)}
                              >
                                {t('atelier.accept')} <kbd>{t('atelier.acceptKey')}</kbd>
                              </button>
                              <button
                                type="button"
                                tabIndex={-1}
                                className="ch-btn"
                                onClick={() => decide(point.proposal, false)}
                              >
                                {t('atelier.reject')} <kbd>{t('atelier.rejectKey')}</kbd>
                              </button>
                            </span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            {flat.length === 0 && (
              <div className="ch-points-empty">
                <p>{t('mentor.noPoints')}</p>
                {props.onAnalyze && (
                  <button
                    type="button"
                    className="ch-btn is-mentor"
                    data-command="analyzeScene"
                    onClick={props.onAnalyze}
                  >
                    {t('mentor.askOpinion')}
                    {props.analyzeShortcut && <kbd>{props.analyzeShortcut}</kbd>}
                  </button>
                )}
              </div>
            )}
            <p className="ch-panel-hint">{t('mentor.pointsHint')}</p>
          </>
        )}
      </aside>
      <OwnMenuHost
        menu={menu}
        build={(id) => {
          const point = flat.find((p) => menuId(p) === id);
          return point ? menuOfPoint(point) : null;
        }}
      />
    </>
  );
}
