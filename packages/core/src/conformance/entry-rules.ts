/**
 * Commands that may stay without a button (docs/DESIGN.md §5.0, rule 1): the short list the
 * author validated one by one on 23 November 2026 (D-46). Everything else has a visible,
 * clickable entry on the thing it acts on. A command joins this list by his decision only.
 */
export const WITHOUT_BUTTON: Readonly<Record<string, string>> = {
  newEmptyVariant: 'rare: « Nouvelle variante » (a copy) has the entry',
  createNamedCheckpoint: 'rare: « Créer un point de restauration » has the entry',
  nextRemark: 'a way to move: the pastilles and the list of points are the entries',
  nextScene: 'a way to move: with the mouse, the scene is clicked in the drawer',
  previousScene: 'a way to move: with the mouse, the scene is clicked in the drawer',
  undo: 'the universal key; « Annuler » is clicked in the message after something is erased',
  redo: 'the universal key',
  resetTextSize: 'rare: − and + are in the display sheet',
  fixAllTypography: 'rare and wide: one correction at a time has its button',
  fixAllSpelling: 'rare and wide: one correction at a time has its button',
  newVersion: 'working versions are in retreat (D-45)',
  switchVersion: 'working versions are in retreat (D-45)',
  renameVersion: 'working versions are in retreat (D-45)',
  removeSceneFromVersion: 'working versions are in retreat (D-45)',
  addSceneToVersion: 'working versions are in retreat (D-45)',
};

/**
 * Commands whose entry is still to be made: the works of phase 7.6 (« tout corriger
 * d'abord »). This list only shrinks; the phase is done when it is empty and removed.
 */
export const ENTRY_TO_MAKE: readonly string[] = [
  // The « Texte » group of the scene's menu and the menu of the text (DESIGN 1.39), not built.
  'toggleItalic',
  'toggleBlockquote',
  'insertSceneBreak',
  // Only in the Mac's menu bar (Aide), which does not count: a visible entry to draw.
  'replayTour',
  // The passage under the cursor: its remark, its correction, a name's sheet are clicked on the
  // text itself; no screen of the check shows one yet, so it is not marked.
  'passageAction',
];
