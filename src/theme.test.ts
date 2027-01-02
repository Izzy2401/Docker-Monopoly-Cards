import { describe, expect, it } from 'vitest';
import { resolveDark } from './theme';

describe('theme resolution', () => {
  it('follows the operating system while the setting is System', () => {
    expect(resolveDark('system', true)).toBe(true);
    expect(resolveDark('system', false)).toBe(false);
  });

  it('forces dark even when the OS is light', () => {
    expect(resolveDark('dark', false)).toBe(true);
  });

  it('forces light even when the OS is dark', () => {
    expect(resolveDark('light', true)).toBe(false);
  });
});
