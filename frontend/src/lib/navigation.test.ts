import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  navigateApp,
  registerAppNavigator,
  resetAppNavigatorForTests,
} from './navigation';

describe('navigation registry', () => {
  beforeEach(() => {
    resetAppNavigatorForTests();
  });

  it('no-ops safely when no navigator is registered', () => {
    expect(() => navigateApp('/menu')).not.toThrow();
  });

  it('forwards navigation calls to the registered handler', () => {
    const fn = vi.fn();
    registerAppNavigator(fn);

    navigateApp('/account/arbiter-pass');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('/account/arbiter-pass');
  });
});
