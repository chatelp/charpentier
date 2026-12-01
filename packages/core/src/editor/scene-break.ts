import { Node, nodeInputRule } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    sceneBreak: {
      /** Inserts a break inside the scene (rendered as a centred ornament). */
      insertSceneBreak: () => ReturnType;
    };
  }
}

/** Scene-internal break (docs/SPEC.md §15.6). Written `* * *` in Markdown. */
export const SceneBreak = Node.create({
  name: 'sceneBreak',
  group: 'block',

  parseHTML() {
    return [{ tag: 'hr' }];
  },

  renderHTML() {
    return ['hr', { class: 'ch-scene-break' }];
  },

  addCommands() {
    return {
      insertSceneBreak:
        () =>
        ({ tr, dispatch }) => {
          if (!dispatch) return true;
          // After the paragraph where the cursor (or the selection) ends: nothing is cut, nothing
          // replaced (DESIGN 1.47, rule 3).
          const $end = tr.selection.$to;
          if (!$end.parent.isTextblock) return false;
          const paragraph = tr.doc.type.schema.nodes['paragraph'];
          if (!paragraph) return false;
          const sceneBreak = this.type.create();
          const depth = $end.depth; // 1 in a paragraph, 2 in a quote's paragraph
          if (depth === 1 && $end.parent.content.size === 0) {
            // An empty paragraph: the break takes its place, and writing goes on after it.
            const at = $end.before(1);
            tr.insert(at, sceneBreak);
            tr.setSelection(TextSelection.create(tr.doc, at + sceneBreak.nodeSize + 1));
            tr.scrollIntoView();
            return true;
          }
          let at = $end.after(1);
          if (depth > 1) {
            // In a quote: after this paragraph, the quote split there, if more of it follows.
            const after = $end.after(depth);
            if (after < $end.end(depth - 1)) {
              tr.split(after, depth - 1);
              at = after + depth - 1;
            }
          }
          tr.insert(at, [sceneBreak, paragraph.create()]);
          tr.setSelection(TextSelection.create(tr.doc, at + sceneBreak.nodeSize + 1));
          tr.scrollIntoView();
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return { 'Mod-Shift-Enter': () => this.editor.commands.insertSceneBreak() };
  },

  addInputRules() {
    // "***", "* * *" or "⁂" followed by a space at the start of a paragraph.
    return [nodeInputRule({ find: /^(?:\*\s?\*\s?\*|⁂)\s$/, type: this.type })];
  },
});
