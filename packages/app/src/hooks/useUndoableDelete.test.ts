import { getStorage } from '@cuewise/shared';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as pendingDeletes from '../stores/quote-store/pending-deletes';
import { PENDING_QUOTE_DELETES_KEY } from '../stores/quote-store/pending-deletes';
import { useToastStore } from '../stores/toast-store';
import {
  ownParkedDeleteKeys,
  UNDO_WINDOW_MS,
  usePendingDeletes,
  useUndoableDelete,
} from './useUndoableDelete';

async function undoFromToast(): Promise<void> {
  const action = useToastStore.getState().toasts.at(-1)?.action;
  expect(action?.label).toBe('Undo');
  await act(async () => action?.onClick());
}

function lastToastMessage(): string | undefined {
  return useToastStore.getState().toasts.at(-1)?.message;
}

async function parkedKeys(): Promise<string[]> {
  return Object.keys(
    (await getStorage().get<Record<string, unknown>>(PENDING_QUOTE_DELETES_KEY, 'local')) ?? {}
  );
}

describe('useUndoableDelete', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useToastStore.setState({ toasts: [] });
    usePendingDeletes.setState({ ids: new Set() });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hides the quotes at once and deletes them when the undo window ends', async () => {
    const commit = vi.fn(async () => true);
    const { result } = renderHook(() => useUndoableDelete(commit));

    act(() => result.current.remove(['a', 'b'], 'Deleting 2 quotes'));
    expect(result.current.pendingIds).toEqual(new Set(['a', 'b']));
    expect(commit).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));
    expect(commit).toHaveBeenCalledWith(['a', 'b']);
    expect(result.current.pendingIds.size).toBe(0);
  });

  it('keeps the quotes hidden until the delete has been written', async () => {
    let landWrite: (landed: boolean) => void = () => undefined;
    const write = new Promise<boolean>((resolve) => {
      landWrite = resolve;
    });
    const { result } = renderHook(() => useUndoableDelete(() => write));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));
    expect(result.current.pendingIds).toEqual(new Set(['a']));

    await act(async () => landWrite(true));
    expect(result.current.pendingIds.size).toBe(0);
  });

  it('hides a pending quote in every view, not just the one that deleted it', () => {
    const commit = vi.fn(async () => true);
    const deleter = renderHook(() => useUndoableDelete(commit));
    const otherView = renderHook(() => useUndoableDelete(commit));

    act(() => deleter.result.current.remove(['a'], 'Deleting quote'));

    expect(otherView.result.current.pendingIds).toEqual(new Set(['a']));
  });

  it('says so when Undo comes after the delete was written', () => {
    const commit = vi.fn(async () => true);
    const { result } = renderHook(() => useUndoableDelete(commit));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    const undo = useToastStore.getState().toasts.at(-1)?.action;
    act(() => vi.advanceTimersByTime(UNDO_WINDOW_MS));
    act(() => undo?.onClick());

    expect(lastToastMessage()).toBe('Too late to undo, already deleted');
  });

  it('never deletes once the user undoes', async () => {
    const commit = vi.fn(async () => true);
    const { result } = renderHook(() => useUndoableDelete(commit));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    await undoFromToast();
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));

    expect(commit).not.toHaveBeenCalled();
    expect(result.current.pendingIds.size).toBe(0);
  });

  it('keeps Undo working after the page that started the delete is gone', async () => {
    const commit = vi.fn(async () => true);
    const { result, unmount } = renderHook(() => useUndoableDelete(commit));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    unmount();
    await undoFromToast();
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));

    expect(commit).not.toHaveBeenCalled();
  });

  it('still deletes after the page is gone when nobody undoes', async () => {
    const commit = vi.fn(async () => true);
    const { result, unmount } = renderHook(() => useUndoableDelete(commit));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));

    expect(commit).toHaveBeenCalledWith(['a']);
  });

  it('parks the delete in storage so a closed page does not lose it', async () => {
    const { result } = renderHook(() => useUndoableDelete(vi.fn(async () => true)));

    act(() => result.current.remove(['a'], 'Deleting quote'));

    await vi.waitFor(async () => expect(await parkedKeys()).toHaveLength(1));
  });

  it('clears the parked delete once it has run', async () => {
    const { result } = renderHook(() => useUndoableDelete(vi.fn(async () => true)));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));

    expect(await parkedKeys()).toEqual([]);
  });

  it('clears the parked delete on Undo', async () => {
    const { result } = renderHook(() => useUndoableDelete(vi.fn(async () => true)));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    await undoFromToast();

    expect(await parkedKeys()).toEqual([]);
  });

  it('says it is too late when another page already ran the parked delete', async () => {
    const { result } = renderHook(() => useUndoableDelete(vi.fn(async () => true)));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    await vi.waitFor(async () => expect(await parkedKeys()).toHaveLength(1));
    await getStorage().remove(PENDING_QUOTE_DELETES_KEY, 'local');
    await undoFromToast();

    expect(lastToastMessage()).toBe('Too late to undo, already deleted');
    expect(result.current.pendingIds.size).toBe(0);
  });

  it('keeps the delete parked for the next start when writing it fails', async () => {
    const { result } = renderHook(() => useUndoableDelete(vi.fn(async () => false)));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    await act(() => vi.advanceTimersByTimeAsync(UNDO_WINDOW_MS));

    expect(await parkedKeys()).toHaveLength(1);
    expect(result.current.pendingIds.size).toBe(0);
  });

  it('goes ahead with the delete when Undo cannot clear the parked record', async () => {
    const commit = vi.fn(async () => true);
    const { result } = renderHook(() => useUndoableDelete(commit));
    act(() => result.current.remove(['a'], 'Deleting quote'));
    await vi.waitFor(async () => expect(await parkedKeys()).toHaveLength(1));
    vi.spyOn(pendingDeletes, 'unparkQuoteDelete').mockRejectedValueOnce(new Error('locked'));

    await undoFromToast();

    expect(commit).toHaveBeenCalledWith(['a']);
    expect(lastToastMessage()).toBe('Could not undo, the delete went ahead');
  });

  it('undoes quietly when the delete was never parked', async () => {
    vi.spyOn(pendingDeletes, 'parkQuoteDelete').mockRejectedValueOnce(new Error('quota'));
    const commit = vi.fn(async () => true);
    const { result } = renderHook(() => useUndoableDelete(commit));

    act(() => result.current.remove(['a'], 'Deleting quote'));
    await undoFromToast();

    expect(lastToastMessage()).toBe('Deleting quote');
    expect(commit).not.toHaveBeenCalled();
  });

  it('keeps Undo working after another view reloads the quotes', async () => {
    const commit = vi.fn(async () => true);
    const { result } = renderHook(() => useUndoableDelete(commit));
    act(() => result.current.remove(['a'], 'Deleting quote'));
    await vi.waitFor(async () => expect(await parkedKeys()).toHaveLength(1));

    await pendingDeletes.finishParkedQuoteDeletes(ownParkedDeleteKeys());
    await undoFromToast();

    expect(lastToastMessage()).toBe('Deleting quote');
    expect(commit).not.toHaveBeenCalled();
  });

  it('keeps an undone delete from other views until the Undo has settled', async () => {
    let landPark: () => void = () => undefined;
    vi.spyOn(pendingDeletes, 'parkQuoteDelete').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          landPark = () => resolve();
        })
    );
    const { result } = renderHook(() => useUndoableDelete(vi.fn(async () => true)));
    const before = ownParkedDeleteKeys();
    act(() => result.current.remove(['a'], 'Deleting quote'));
    const [key] = [...ownParkedDeleteKeys()].filter((k) => !before.has(k));
    const undo = useToastStore.getState().toasts.at(-1)?.action;

    act(() => undo?.onClick());

    expect(ownParkedDeleteKeys().has(key)).toBe(true);
    await act(async () => landPark());
    expect(ownParkedDeleteKeys().has(key)).toBe(false);
  });
});
