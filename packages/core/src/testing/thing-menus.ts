import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { expect } from 'vitest';
import { formatBinding } from '../commands/keybinding';
import { hostPrimary } from '../conformance/app-under-test';

/** What a browser test does with the menu of a thing (docs/DESIGN.md §4.7). */

/** A key as the host names it: never a Mac sign written in a test. */
export const key = (binding: string) => formatBinding(binding, hostPrimary);
export const more = (name: string) => screen.getByRole('button', { name });
export const menu = (name: string) => screen.findByRole('menu', { name });
export const entry = (sheet: HTMLElement, name: string | RegExp) =>
  within(sheet).getByRole('menuitem', { name });
export const labels = (sheet: HTMLElement) =>
  within(sheet)
    .getAllByRole('menuitem')
    .map((item) => item.querySelector('.ch-menu-label')?.textContent);
/** The labels, each with the key it shows (« Ouvrir ⏎ »). */
export const entries = (sheet: HTMLElement) =>
  within(sheet)
    .getAllByRole('menuitem')
    .map((item) =>
      [item.querySelector('.ch-menu-label'), item.querySelector('kbd')]
        .flatMap((el) => el?.textContent ?? [])
        .join(' '),
    );
export const noMenu = () => waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

/** A command of the registry, from the command line. */
export async function command(title: string) {
  await userEvent.keyboard('{ControlOrMeta>}k{/ControlOrMeta}');
  await screen.findByRole('dialog', { name: 'Ligne de commande' });
  await userEvent.keyboard(`${title}{Enter}`);
}

/** The command line asks for a name: the answer. */
export async function answer(text: string) {
  await screen.findByRole('dialog', { name: 'Ligne de commande' });
  await userEvent.keyboard(`{ControlOrMeta>}a{/ControlOrMeta}${text}{Enter}`);
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Ligne de commande' })).toBeNull(),
  );
}

/**
 * The « ⋯ » (a real click), the right click and `M` (from the line that has the focus) open the
 * same menu, and Échap gives the line the focus back.
 */
export async function opensThreeWays(options: {
  readonly button: string | (() => HTMLElement);
  readonly head: string;
  /** The line: where the right click lands, and what has the focus again. */
  readonly target: () => HTMLElement;
  /** Entries with their keys, in order. */
  readonly content: readonly string[];
}) {
  const closes = async () => {
    await userEvent.keyboard('{Escape}');
    await noMenu();
    await waitFor(() => expect(document.activeElement).toBe(options.target()));
  };
  const button = typeof options.button === 'string' ? more(options.button) : options.button();
  expect(button.getAttribute('aria-haspopup')).toBe('menu');
  expect(button.title).toBe(`Actions (${key('m')})`);
  await userEvent.click(button);
  let sheet = await menu(options.head);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(entries(sheet)).toEqual(options.content);
  await waitFor(() => expect(sheet.contains(document.activeElement)).toBe(true));
  await closes();
  expect(button.getAttribute('aria-expanded')).toBe('false');

  await userEvent.click(options.target(), { button: 'right' });
  sheet = await menu(options.head);
  expect(entries(sheet)).toEqual(options.content);
  await closes();

  for (const press of ['m', '{Shift>}{F10}{/Shift}']) {
    await userEvent.keyboard(press);
    sheet = await menu(options.head);
    expect(entries(sheet)).toEqual(options.content);
    await closes();
  }
}
