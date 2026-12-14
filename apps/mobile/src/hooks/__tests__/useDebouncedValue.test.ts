import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { renderHook, act } from '@testing-library/react-native';
import { useDebouncedValue } from '../useDebouncedValue';

describe('useDebouncedValue', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the initial value immediately and debounces updates by 300ms by default', () => {
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value),
      { initialProps: { value: '' } }
    );

    expect(result.current).toBe('');

    rerender({ value: 'Jo' });
    expect(result.current).toBe('');

    act(() => {
      jest.advanceTimersByTime(299);
    });
    expect(result.current).toBe('');

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current).toBe('Jo');
  });

  it('coalesces rapid updates into a single emission after the pause', () => {
    const { result, rerender } = renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 300),
      { initialProps: { value: '' } }
    );

    for (const next of ['Jo', 'Jor', 'Jord', 'Jorda', 'Jordan']) {
      rerender({ value: next });
      act(() => {
        jest.advanceTimersByTime(50);
      });
    }

    expect(result.current).toBe('');

    act(() => {
      jest.advanceTimersByTime(250);
    });
    expect(result.current).toBe('Jordan');
  });

  it('clears any pending timer on unmount', () => {
    const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout');
    const { rerender, unmount } = renderHook(
      ({ value }: { value: string }) => useDebouncedValue(value, 300),
      { initialProps: { value: '' } }
    );

    rerender({ value: 'Jordan' });
    expect(jest.getTimerCount()).toBe(1);

    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
    clearTimeoutSpy.mockRestore();
  });

  it('updates immediately and cancels pending timers when delay is 0', () => {
    const { result, rerender } = renderHook(
      ({ value, delay }: { value: string; delay: number }) =>
        useDebouncedValue(value, delay),
      { initialProps: { value: '', delay: 0 } }
    );

    rerender({ value: 'Jordan', delay: 300 });
    expect(result.current).toBe('');
    expect(jest.getTimerCount()).toBe(1);

    rerender({ value: '', delay: 0 });
    expect(result.current).toBe('');
    expect(jest.getTimerCount()).toBe(0);
  });
});
