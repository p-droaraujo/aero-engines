import { expect, it, vi } from 'vitest';

vi.stubGlobal('document', { documentElement: { style: { setProperty: () => {} } } });
const { clampPanel, PANEL_MAX, PANEL_MIN, panelMax, STAGE_MIN } = await import('./PanelGrip');

it('keeps the panel between its natural width and the fixed maximum', () => {
  expect(clampPanel(100, 1440)).toBe(PANEL_MIN);
  expect(clampPanel(450, 1440)).toBe(450);
  expect(clampPanel(900, 1440)).toBe(PANEL_MAX);
});

it('leaves the stage its room on a small window, and never goes below the natural width', () => {
  expect(panelMax(1100)).toBe(1100 - STAGE_MIN);
  expect(panelMax(920)).toBe(PANEL_MIN);
});
