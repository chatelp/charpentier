import type { Editor } from '@tiptap/core';
import { addWordToDictionary, suggestionsFor } from '../commands/language-commands';
import { formatBinding, parseKeybinding, type PrimaryModifier } from '../commands/keybinding';
import {
  commandKey,
  NO_KEY,
  type MenuEntry,
  type MenuGroup,
  type ThingMenu,
} from '../menu/thing-menu';
import type { WorkspaceContext } from '../workspace/workspace-context';
import { correctIssueWith, placedIssues, type PlacedIssue } from './language-check';

/**
 * The text's formats (docs/DESIGN.md §4.1, 1.39): « Texte », in the menu of the scene's « ⋯ »
 * and in the menu of the text. A format that holds at the selection carries its check; without
 * a selection, « Italique » is for what is typed next, as ⌘I.
 */
export function textGroup(ctx: WorkspaceContext, editor: Editor): MenuGroup {
  const { t } = ctx;
  const command = (id: 'toggleItalic' | 'toggleBlockquote' | 'insertSceneBreak') => ({
    ...commandKey(ctx.shortcutLabel(id), ctx.shortcutChord(id)),
    command: id,
    run: () => void ctx.runCommand(id),
  });
  return {
    id: 'text',
    title: t('thingMenu.text'),
    entries: [
      {
        id: 'italic',
        label: t('thingMenu.entry.italic'),
        checked: editor.isActive('italic'),
        ...command('toggleItalic'),
      },
      {
        id: 'quote',
        label: t('thingMenu.entry.quote'),
        checked: editor.isActive('blockquote'),
        ...command('toggleBlockquote'),
      },
      { id: 'separator', label: t('thingMenu.entry.separator'), ...command('insertSceneBreak') },
    ],
  };
}

/** A key of the host's own (the clipboard's), as its keyboard names it. */
const hostKey = (primary: PrimaryModifier, binding: string) => ({
  shortcut: formatBinding(binding, primary),
  keys: [parseKeybinding(binding, primary)],
});

/** Suggestions for the word the pointer is on, when it is marked. */
export interface Corrections {
  readonly issue: PlacedIssue;
  readonly suggestions: readonly string[];
}

/** What the pointer is on, for the menu of the text: a marked word, and its suggestions. */
export async function correctionsAt(
  ctx: WorkspaceContext,
  editor: Editor,
  pos: number,
): Promise<Corrections | undefined> {
  const issue = placedIssues(editor.state).find((i) => i.pos.from <= pos && pos <= i.pos.to);
  if (!issue) return undefined;
  if (issue.kind === 'typography')
    return { issue, suggestions: issue.replacement === undefined ? [] : [issue.replacement] };
  return { issue, suggestions: await suggestionsFor(ctx, issue.rule, 5) };
}

/**
 * The menu of the text (docs/DESIGN.md §4.1, 1.39): the right click in it opens the app's menu,
 * never the browser's or Electron's. The corrections of the word under the pointer, when it is
 * marked; « Texte »; cut, copy, paste; « Scène… », which opens the scene's menu in its place.
 * It closes, the text has the focus again, the selection whole: one gesture.
 */
export function textMenu(
  ctx: WorkspaceContext,
  editor: Editor,
  corrections: Corrections | undefined,
  scene: ThingMenu | null,
  clipboard: {
    paste(): void;
    /** Why « Coller » does not apply: the browser says it refuses (DESIGN 1.47). */
    readonly blocked?: string | undefined;
  },
): ThingMenu {
  const { t } = ctx;
  const primary = ctx.platform.keybindings.primaryModifier;
  const empty = editor.state.selection.empty;
  const groups: MenuGroup[] = [];
  if (corrections) {
    const { issue } = corrections;
    const correct = (by: string) => correctIssueWith(editor.view, issue, by);
    const entries: MenuEntry[] = corrections.suggestions.map((s, i) => ({
      id: `use:${i}`,
      label: s,
      bookWords: true,
      ...NO_KEY,
      run: () => correct(s),
    }));
    if (issue.kind !== 'typography')
      entries.push({
        id: 'dictionary',
        label: t('language.addToDictionary', { word: issue.rule }),
        ...NO_KEY,
        run: () => addWordToDictionary(ctx, editor, issue.rule),
      });
    if (entries.length === 0)
      entries.push({
        id: 'noSuggestion',
        label: t('thingMenu.entry.noSuggestion'),
        ...NO_KEY,
        disabled: t('thingMenu.inert.noSuggestion'),
      });
    groups.push({ id: 'corrections', title: t('thingMenu.corrections'), entries });
  }
  groups.push(textGroup(ctx, editor));
  const copying = (what: 'cut' | 'copy') => () => {
    editor.view.focus();
    // The editor's own copy, the formats kept (italic, quotation).
    document.execCommand(what);
  };
  groups.push({
    id: 'clipboard',
    entries: [
      {
        id: 'cut',
        label: t('thingMenu.entry.cut'),
        ...hostKey(primary, 'Mod-x'),
        run: copying('cut'),
        ...(empty && { disabled: t('thingMenu.inert.noSelection') }),
      },
      {
        id: 'copy',
        label: t('thingMenu.entry.copy'),
        ...hostKey(primary, 'Mod-c'),
        run: copying('copy'),
        ...(empty && { disabled: t('thingMenu.inert.noSelection') }),
      },
      {
        id: 'paste',
        label: t('thingMenu.entry.paste'),
        ...hostKey(primary, 'Mod-v'),
        run: () => clipboard.paste(),
        ...(clipboard.blocked && { disabled: clipboard.blocked }),
      },
    ],
  });
  if (scene)
    groups.push({
      id: 'scene',
      entries: [{ id: 'scene', label: t('thingMenu.entry.sceneMenu'), ...NO_KEY, submenu: scene }],
    });
  return { head: { kind: t('thingMenu.kind.text'), name: scene?.head.name ?? '' }, groups };
}

/** Whether the browser says, before anything is asked, that it refuses to read the clipboard. */
export async function pasteBlocked(): Promise<boolean> {
  try {
    const status = await globalThis.navigator?.permissions?.query({
      name: 'clipboard-read' as PermissionName,
    });
    return status?.state === 'denied';
  } catch {
    // A browser that does not know the question: it will be asked at the paste.
    return false;
  }
}

/**
 * Pastes what the clipboard holds, as ⌘V does (the editor's own paste: sanitised, D-11). A host
 * that keeps its clipboard to itself (a browser that refuses) says how to paste instead.
 */
export async function pasteFromClipboard(editor: Editor, refused: () => void): Promise<void> {
  const clipboard = globalThis.navigator?.clipboard;
  try {
    if (clipboard?.read) {
      for (const item of await clipboard.read()) {
        if (item.types.includes('text/html')) {
          const html = await (await item.getType('text/html')).text();
          editor.view.focus();
          editor.view.pasteHTML(html);
          return;
        }
      }
    }
    const text = await clipboard?.readText();
    if (text === undefined) return refused();
    editor.view.focus();
    editor.view.pasteText(text);
  } catch {
    refused();
  }
}
