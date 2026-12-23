import React, { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * Строки-примеры выглядят как настоящая работа, а вопрос «оставить или убрать»
 * доходит не до всех: тур закрывают крестиком, на телефоне он не запускается,
 * приглашённый участник его не проходит. Полоса — единственное место, где о
 * примерах сказано вслух, поэтому она обязана появляться на любом экране
 * пространства и исчезать ровно тогда, когда примеров больше нет.
 */

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), ''),
}));

vi.mock('@/shared/lib/supabaseClient', () => ({
  supabase: { from: () => { throw new Error('not used'); } },
  getSupabase: () => { throw new Error('not used'); },
}));

const toastError = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/sonner', () => ({ toast: { error: toastError } }));

import { usePlannerStore } from '@/features/planner/store/plannerStore';
import { useAuthStore } from '@/features/auth/store/authStore';
import { SampleDataBanner } from '@/features/onboarding/components/SampleDataBanner';

const BANNER_TEXT = /example data/i;
const REMOVE_LABEL = /remove examples/i;

const clearSampleData = vi.fn(async (): Promise<{ error?: string }> => ({}));
const refreshSampleDataFlag = vi.fn(async () => {});

const renderBanner = async () => {
  let result: ReturnType<typeof render> | null = null;
  await act(async () => {
    result = render(<SampleDataBanner />);
  });
  return result as unknown as ReturnType<typeof render>;
};

const setUp = (options: { hasSampleData: boolean; role: 'admin' | 'member' }) => {
  useAuthStore.setState({
    currentWorkspaceId: 'ws-1',
    currentWorkspaceRole: options.role,
  } as never);
  usePlannerStore.setState({
    hasSampleData: options.hasSampleData,
    clearSampleData,
    refreshSampleDataFlag,
  } as never);
};

/** Нажать кнопку и дождаться, пока экран обновится. */
const press = async (name: RegExp | string) => {
  await act(async () => {
    screen.getByRole('button', { name }).click();
  });
};

beforeEach(() => {
  clearSampleData.mockReset().mockResolvedValue({});
  refreshSampleDataFlag.mockClear();
  toastError.mockClear();
});

describe('SampleDataBanner', () => {
  it('молчит в пространстве без примеров', async () => {
    setUp({ hasSampleData: false, role: 'admin' });

    const { container } = await renderBanner();

    expect(container).toBeEmptyDOMElement();
  });

  it('называет примеры примерами и предлагает их убрать администратору', async () => {
    setUp({ hasSampleData: true, role: 'admin' });

    await renderBanner();

    expect(screen.getByText(BANNER_TEXT)).toBeTruthy();
    expect(screen.getByRole('button', { name: REMOVE_LABEL })).toBeTruthy();
  });

  it('объясняет примеры обычному участнику, но не даёт их удалить', async () => {
    setUp({ hasSampleData: true, role: 'member' });

    await renderBanner();

    expect(screen.getByText(BANNER_TEXT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: REMOVE_LABEL })).toBeNull();
  });

  it('сначала спрашивает и называет всё, что исчезнет, — без согласия ничего не удаляет', async () => {
    setUp({ hasSampleData: true, role: 'admin' });

    await renderBanner();
    await press(REMOVE_LABEL);

    const question = screen.getByRole('alertdialog', { name: 'Delete the examples?' });
    expect(question).toHaveAccessibleDescription(/projects, milestones, people and tasks .*even if you changed them/i);
    expect(question).toHaveAccessibleDescription(/milestones, notes and team lists you added/i);
    expect(question).toHaveAccessibleDescription(/time off/i);
    expect(question).toHaveAccessibleDescription(/your own tasks will stay/i);
    expect(question).toHaveAccessibleDescription(/cannot be undone/i);

    await press('Cancel');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(clearSampleData).not.toHaveBeenCalled();
  });

  it('удаляет примеры текущего пространства после согласия, один раз', async () => {
    let finish!: (result: { error?: string }) => void;
    clearSampleData.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    setUp({ hasSampleData: true, role: 'admin' });

    await renderBanner();
    await press(REMOVE_LABEL);
    await press('Delete');

    // Пока сервер отвечает, ни второй раз удалить, ни закрыть вопрос нельзя.
    expect(screen.getByRole('button', { name: 'Removing…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await act(async () => { finish({}); });

    expect(clearSampleData).toHaveBeenCalledTimes(1);
    expect(clearSampleData).toHaveBeenCalledWith('ws-1');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(toastError).not.toHaveBeenCalled();
  });

  it('исчезает вместе с вопросом, когда примеров не стало, и экран снова отвечает', async () => {
    clearSampleData.mockImplementation(async () => {
      usePlannerStore.setState({ hasSampleData: false });
      return {};
    });
    setUp({ hasSampleData: true, role: 'admin' });

    const { container } = await renderBanner();
    await press(REMOVE_LABEL);
    await press('Delete');

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.body.style.pointerEvents).not.toBe('none');
  });

  it('говорит, что удалить не вышло, и даёт повторить', async () => {
    clearSampleData.mockResolvedValue({ error: 'Unavailable' });
    setUp({ hasSampleData: true, role: 'admin' });

    await renderBanner();
    await press(REMOVE_LABEL);
    await press('Delete');

    expect(toastError).toHaveBeenCalledWith("Couldn't remove the examples. Try again.");
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });

  it('не переносит открытый вопрос в другое пространство', async () => {
    setUp({ hasSampleData: true, role: 'admin' });

    await renderBanner();
    await press(REMOVE_LABEL);
    await act(async () => { useAuthStore.setState({ currentWorkspaceId: 'ws-2' }); });

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(clearSampleData).not.toHaveBeenCalled();
  });

  it('спрашивает у сервера про примеры на любом экране пространства', async () => {
    setUp({ hasSampleData: false, role: 'admin' });

    await renderBanner();

    expect(refreshSampleDataFlag).toHaveBeenCalledWith('ws-1');
  });
});
