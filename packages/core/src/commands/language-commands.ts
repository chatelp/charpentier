import {
  addToDictionary,
  listEntities,
  removeFromDictionary,
  setMentorLevel,
} from '@charpentier/schema';
import { workName } from '../work/use-background-work';
import type { Editor } from '@tiptap/core';
import {
  applyCorrection,
  correctIssueWith,
  issueAtCursor,
  placedIssues,
  type PlacedIssue,
} from '../editor/language-check';
import { nameAtCursor } from '../mentor/character-names';
import { placedSignals, signalAtCursor } from '../mentor/signal-decorations';
import type { WorkspaceContext } from '../workspace/workspace-context';
import type { CommandId } from './command-id';
import type { Command } from './registry';

type LanguageCommand = Command<WorkspaceContext> & { readonly id: CommandId };

const signalHere = (ctx: WorkspaceContext) =>
  ctx.editor && !ctx.editor.isDestroyed ? signalAtCursor(ctx.editor.state) : undefined;

const nameHere = (ctx: WorkspaceContext) =>
  ctx.editor && !ctx.editor.isDestroyed ? nameAtCursor(ctx.editor.state) : undefined;

const issueHere = (ctx: WorkspaceContext) =>
  ctx.editor && !ctx.editor.isDestroyed ? issueAtCursor(ctx.editor.state) : undefined;

/** A word the project knows from now on: the scene checked again, and said (D-11). */
export function addWordToDictionary(ctx: WorkspaceContext, editor: Editor, word: string): void {
  addToDictionary(ctx.root, word);
  editor.commands.refreshLanguageCheck();
  // On every device of the project: it says so, with its way back (DESIGN 1.47, rule 4).
  ctx.offerUndo({
    message: ctx.t('language.added', { word }),
    name: word,
    label: ctx.t('language.undoAdd', { word }),
    undo: () => {
      removeFromDictionary(ctx.root, word);
      if (!editor.isDestroyed) editor.commands.refreshLanguageCheck();
    },
  });
  editor.view.focus();
}

/** The suggestions for a misspelled word, at most `limit`. */
export async function suggestionsFor(
  ctx: WorkspaceContext,
  word: string,
  limit = Infinity,
): Promise<readonly string[]> {
  return ((await ctx.platform.spellcheck?.suggest(word, ctx.language)) ?? []).slice(0, limit);
}

async function fix(ctx: WorkspaceContext, issue: PlacedIssue) {
  const editor = ctx.editor;
  if (!editor) return;
  if (issue.kind === 'typography') {
    applyCorrection(editor.view, issue, issue.replacement ?? '');
    return;
  }
  const word = issue.rule;
  const suggestions = await suggestionsFor(ctx, word);
  ctx.openPalette({
    kind: 'pick',
    placeholder: ctx.t('language.fixWord', { word }),
    items: [
      ...suggestions.map((s) => ({ id: `use:${s}`, label: s })),
      { id: 'dictionary', label: ctx.t('language.addToDictionary', { word }) },
    ],
    onPick: (id) => {
      if (id === 'dictionary') addWordToDictionary(ctx, editor, word);
      else correctIssueWith(editor.view, issue, id.slice('use:'.length));
    },
  });
}

/** Spelling and typography (docs/SPEC.md §8): every correction is the author's choice. */
export const languageCommands: readonly LanguageCommand[] = [
  {
    // ⌥⏎ (docs/DESIGN.md §5.3): the correction under the cursor, else the remark's note.
    id: 'passageAction',
    scope: 'global',
    keybinding: 'Alt-Enter',
    isEnabled: (ctx) =>
      issueHere(ctx) !== undefined || signalHere(ctx) !== undefined || nameHere(ctx) !== undefined,
    run: async (ctx) => {
      const issue = issueHere(ctx);
      if (issue) {
        await fix(ctx, issue);
        return;
      }
      const signal = signalHere(ctx);
      if (signal) {
        ctx.openSignalNote(signal.signal.id);
        return;
      }
      const name = nameHere(ctx);
      if (name) ctx.openSheet({ module: 'characters', entityId: name.entityId });
    },
  },
  {
    id: 'nextRemark',
    scope: 'global',
    keybinding: ["Mod-'"],
    isEnabled: (ctx) => ctx.editor !== null,
    run: (ctx) => {
      const editor = ctx.editor;
      if (!editor) return;
      const starts = [
        ...placedIssues(editor.state).map((i) => i.pos.from),
        ...placedSignals(editor.state).map((p) => p.from),
      ].sort((a, b) => a - b);
      const after = starts.find((p) => p > editor.state.selection.from) ?? starts[0];
      if (after === undefined) {
        ctx.notify(ctx.t('language.noIssue'));
        return;
      }
      editor.chain().setTextSelection(after).scrollIntoView().run();
      editor.view.focus();
    },
  },
  {
    id: 'setApiKey',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled',
    run: (ctx) =>
      ctx.openPalette({
        kind: 'input',
        placeholder: ctx.t(
          ctx.platform.agents.keyOnServer
            ? 'mentor.apiKeyPlaceholderServer'
            : 'mentor.apiKeyPlaceholder',
        ),
        initial: '',
        secret: true,
        onSubmit: (key) => {
          if (!key.trim()) return;
          ctx.notify(ctx.t('mentor.apiKeyChecking'));
          void ctx.platform.agents
            .setApiKey(key)
            .then((result) => ctx.notify(ctx.t(`mentor.apiKey.${result}`)));
        },
      }),
  },
  {
    id: 'forgetApiKey',
    scope: 'global',
    isEnabled: (ctx) => {
      const status = ctx.platform.agents.status();
      return status === 'available' || status === 'offline';
    },
    // No way back: at the second press (docs/DESIGN.md §4.7 « Les deux appuis »), on the
    // settings' button, or in the status line from the command line.
    confirms: () => 'forgetApiKey',
    run: (ctx) =>
      void ctx.confirmTwice({
        id: 'forgetApiKey',
        what: ctx.t('confirm.what.forgetKey'),
        run: () =>
          void ctx.platform.agents
            .forgetApiKey()
            .then(() => ctx.notify(ctx.t('mentor.apiKeyForgotten'))),
      }),
  },
  {
    // The key on the server, sealed by the password: after a restart of the server (phase 4.7 b).
    id: 'unlockCompagnon',
    scope: 'global',
    isEnabled: (ctx) =>
      ctx.platform.agents.status() === 'locked' && ctx.platform.agents.unlock !== undefined,
    run: (ctx) =>
      ctx.openPalette({
        kind: 'input',
        placeholder: ctx.t('mentor.unlockPrompt'),
        initial: '',
        secret: true,
        onSubmit: (password) => {
          if (!password) return;
          void ctx.platform.agents
            .unlock?.(password)
            .then((result) => ctx.notify(ctx.t(`mentor.unlock.${result}`)));
        },
      }),
  },
  {
    id: 'toggleMentorPanel',
    scope: 'global',
    // ⌘L where the host allows it; a browser keeps ⌘L for its address bar.
    keybinding: ['Mod-l', 'Mod-Alt-l'],
    run: (ctx) => ctx.toggleMentorPanel('points'),
  },
  {
    id: 'moreHelp',
    scope: 'global',
    isEnabled: (ctx) => ctx.mentorLevel < 4,
    run: (ctx) => {
      const level = (ctx.mentorLevel + 1) as 1 | 2 | 3 | 4;
      setMentorLevel(ctx.root, level);
      ctx.notify(ctx.t('mentor.level.changed', { name: ctx.t(`mentor.level.name.${level}`) }));
    },
  },
  {
    id: 'lessHelp',
    scope: 'global',
    isEnabled: (ctx) => ctx.mentorLevel > 1,
    run: (ctx) => {
      const level = (ctx.mentorLevel - 1) as 1 | 2 | 3 | 4;
      setMentorLevel(ctx.root, level);
      ctx.notify(ctx.t('mentor.level.changed', { name: ctx.t(`mentor.level.name.${level}`) }));
    },
  },
  {
    id: 'analyzeScene',
    scope: 'global',
    // ⌘⇧A (docs/DESIGN.md §5.3); a browser may keep it for searching its tabs.
    keybinding: ['Mod-Shift-a', 'Mod-Alt-Shift-a'],
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled',
    run: (ctx) => {
      ctx.notify(ctx.t('mentor.analysing'));
      ctx.analyze([ctx.sceneId], false);
    },
  },
  {
    id: 'analyzeChapter',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled',
    run: (ctx) => {
      const chapter = ctx.outline.find((c) => c.scenes.some((s) => s.id === ctx.sceneId));
      ctx.notify(ctx.t('mentor.analysing'));
      ctx.analyze(chapter?.scenes.map((s) => s.id) ?? [], false);
    },
  },
  {
    id: 'reviewChapter',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled',
    run: (ctx) => {
      const chapter = ctx.outline.find((c) => c.scenes.some((s) => s.id === ctx.sceneId));
      if (!chapter) return;
      ctx.notify(ctx.t('mentor.reviewing'));
      ctx.reviewChapter(chapter.id, false);
    },
  },
  {
    id: 'analyzeManuscript',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled',
    run: (ctx) => {
      ctx.notify(ctx.t('mentor.analysing'));
      ctx.analyze(
        ctx.outline.flatMap((c) => c.scenes.map((s) => s.id)),
        false,
      );
    },
  },
  // The Compagnon's background work (D-27): no shortcut, a paid work does not
  // start from a key (docs/DESIGN.md §4.5); confirmed in its block of the Atelier.
  {
    id: 'checkStructure',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled' && !ctx.work.running,
    run: (ctx) => ctx.askWork({ task: 'structure' }),
  },
  {
    // « Importer un texte de référence… » (phase 6.4): no shortcut, a paid work starts from no key.
    id: 'importReference',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled' && !ctx.work.running,
    run: (ctx) => ctx.askWork({ task: 'style' }),
  },
  {
    id: 'trackClues',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled' && !ctx.work.running,
    run: (ctx) => ctx.askWork({ task: 'clues' }),
  },
  {
    id: 'characterReport',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled' && !ctx.work.running,
    run: (ctx) => {
      // The character open in the Atelier, otherwise a choice among them.
      const open = ctx.atelierLocation.target;
      if (ctx.view === 'atelier' && open?.module === 'characters' && open.entityId) {
        ctx.askWork({ task: 'character', characterId: open.entityId });
        return;
      }
      const characters = listEntities(ctx.root, 'characters').filter(
        (c) => c.status !== 'rejected',
      );
      ctx.openPalette({
        kind: 'pick',
        placeholder: ctx.t('work.pickCharacter'),
        empty: ctx.t('work.noCharacter'),
        items: characters.map((c) => ({
          id: c.id,
          label: workName(ctx.root, { task: 'character', characterId: c.id }),
        })),
        onPick: (id) => ctx.askWork({ task: 'character', characterId: id }),
      });
    },
  },
  {
    id: 'toggleLightModel',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled',
    run: async (ctx) => {
      const next = (await ctx.platform.agents.lightModel()) === 'haiku' ? 'opus' : 'haiku';
      await ctx.platform.agents.setLightModel(next);
      ctx.notify(ctx.t(`mentor.lightModel.${next}`));
    },
  },
  {
    id: 'talkToMentor',
    scope: 'global',
    isEnabled: (ctx) => ctx.platform.agents.status() !== 'disabled',
    run: (ctx) => ctx.toggleMentorPanel('conversation'),
  },
  {
    id: 'fixAllTypography',
    scope: 'global',
    isEnabled: (ctx) => ctx.editor !== null,
    run: (ctx) => {
      const editor = ctx.editor;
      if (!editor) return;
      const issues = placedIssues(editor.state).filter((i) => i.kind === 'typography');
      const tr = editor.state.tr;
      for (const issue of [...issues].reverse())
        tr.insertText(issue.replacement ?? '', issue.pos.from, issue.pos.to);
      if (issues.length) editor.view.dispatch(tr);
      ctx.notify(ctx.t('language.fixedTypography', { count: issues.length }));
    },
  },
  {
    id: 'fixAllSpelling',
    scope: 'global',
    isEnabled: (ctx) => ctx.editor !== null && ctx.platform.spellcheck !== null,
    run: async (ctx) => {
      const editor = ctx.editor;
      const spellcheck = ctx.platform.spellcheck;
      if (!editor || !spellcheck) return;
      const doc = editor.state.doc;
      const issues = placedIssues(editor.state).filter((i) => i.kind === 'spelling');
      const firsts = await Promise.all(
        issues.map(async (i) => (await spellcheck.suggest(i.rule, ctx.language))[0]),
      );
      if (editor.state.doc !== doc) return; // Typed meanwhile: nothing applied.
      const tr = editor.state.tr;
      let count = 0;
      for (let i = issues.length - 1; i >= 0; i--) {
        const issue = issues[i];
        const first = firsts[i];
        if (!issue || !first) continue;
        tr.insertText(first, issue.pos.from, issue.pos.to);
        count++;
      }
      if (count) editor.view.dispatch(tr);
      ctx.notify(ctx.t('language.fixedSpelling', { count }));
    },
  },
];
