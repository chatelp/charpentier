import { Editor } from '@tiptap/core';
import { afterEach, describe, expect, it } from 'vitest';
import { sceneSchemaExtensions } from './extensions';

let editor: Editor | undefined;
afterEach(() => editor?.destroy());

/** Runs insertSceneBreak at `position` ('end' or an offset in the text), then types `typed`. */
function breakAt(html: string, place: (e: Editor) => void, typed = 'Suite.') {
  editor = new Editor({ extensions: sceneSchemaExtensions, content: html });
  place(editor);
  expect(editor.commands.insertSceneBreak()).toBe(true);
  editor.commands.insertContent(typed);
  return editor.getHTML();
}

const HR = '<hr class="ch-scene-break">';

// DESIGN 1.47: after the paragraph of the cursor, the cursor after it; never a cut paragraph,
// never a selection replaced (rule 3). To cut a paragraph by a break: ⏎, then ⌘⇧⏎.
describe('insertSceneBreak', () => {
  it('at the end of a paragraph, opens a new paragraph after the break', () => {
    expect(breakAt('<p>Fin.</p>', (e) => e.commands.focus('end'))).toBe(
      `<p>Fin.</p>${HR}<p>Suite.</p>`,
    );
  });

  it('in the middle of a paragraph, goes after it: the paragraph stays whole', () => {
    expect(breakAt('<p>AvantAprès</p><p>Puis.</p>', (e) => e.commands.setTextSelection(6))).toBe(
      `<p>AvantAprès</p>${HR}<p>Suite.</p><p>Puis.</p>`,
    );
  });

  it('never replaces a selection: after the paragraph where it ends, the text whole', () => {
    expect(
      breakAt('<p>Un deux.</p><p>Trois.</p>', (e) =>
        e.commands.setTextSelection({ from: 2, to: 9 }),
      ),
    ).toBe(`<p>Un deux.</p>${HR}<p>Suite.</p><p>Trois.</p>`);
  });

  it('in an empty paragraph, takes its place, and writing goes on after it', () => {
    expect(breakAt('<p>Un.</p><p></p>', (e) => e.commands.focus('end'))).toBe(
      `<p>Un.</p>${HR}<p>Suite.</p>`,
    );
  });

  it('at the end of a quote, leaves the quote: a break never lives in a quote', () => {
    expect(breakAt('<blockquote><p>Lettre.</p></blockquote>', (e) => e.commands.focus('end'))).toBe(
      `<blockquote><p>Lettre.</p></blockquote>${HR}<p>Suite.</p>`,
    );
  });

  it('inside a quote, after its paragraph: the quote is split there, never a paragraph', () => {
    expect(
      breakAt('<blockquote><p>Un.</p><p>Deux.</p></blockquote>', (e) =>
        e.commands.setTextSelection(3),
      ),
    ).toBe(
      `<blockquote><p>Un.</p></blockquote>${HR}<p>Suite.</p><blockquote><p>Deux.</p></blockquote>`,
    );
  });
});
