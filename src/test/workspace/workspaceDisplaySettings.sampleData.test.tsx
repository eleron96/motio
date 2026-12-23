import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Settings → Display has the second "Remove examples" button. It asks the same
 * question as the banner, and reloads the page only after the examples are gone.
 */

vi.mock('@lingui/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((acc, str, index) => acc + str + (values[index] ?? ''), ''),
}));
vi.mock('@/shared/lib/supabaseClient', () => ({
  supabase: { from: () => { throw new Error('not used'); } },
}));
const toastError = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/sonner', () => ({ toast: { error: toastError } }));

import { useAuthStore } from '@/features/auth/store/authStore';
import { usePlannerStore } from '@/features/planner/store/plannerStore';
import { WorkspaceDisplaySettings } from '@/features/workspace/components/WorkspaceDisplaySettings';

const clearSampleData = vi.fn(async (): Promise<{ error?: string }> => ({}));
const reload = vi.fn();
const originalLocation = window.location;

const press = async (name: string) => {
  await act(async () => { screen.getByRole('button', { name }).click(); });
};

const renderSettings = (isAdmin = true) => render(
  <WorkspaceDisplaySettings
    isAdmin={isAdmin}
    isMobile={false}
    heatmapCapacityInput=""
    setHeatmapCapacityInput={vi.fn()}
  />,
);

describe('Settings → Display: remove examples', () => {
  beforeEach(() => {
    clearSampleData.mockReset().mockResolvedValue({});
    reload.mockClear();
    toastError.mockClear();
    Object.defineProperty(window, 'location', {
      configurable: true, writable: true, value: { ...originalLocation, reload },
    });
    useAuthStore.setState({ currentWorkspaceId: 'ws-1', workspaces: [] });
    usePlannerStore.setState({ hasSampleData: true, clearSampleData });
  });
  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, writable: true, value: originalLocation });
  });

  it('asks first and leaves everything in place on "Cancel"', async () => {
    renderSettings();
    await press('Remove examples');
    expect(screen.getByRole('alertdialog', { name: 'Delete the examples?' })).toBeInTheDocument();
    await press('Cancel');
    expect(clearSampleData).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('removes the examples once confirmed and reloads the page', async () => {
    renderSettings();
    await press('Remove examples');
    await press('Delete');
    expect(clearSampleData).toHaveBeenCalledWith('ws-1');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reports a failed removal and does not reload', async () => {
    clearSampleData.mockResolvedValue({ error: 'Unavailable' });
    renderSettings();
    await press('Remove examples');
    await press('Delete');
    expect(toastError).toHaveBeenCalledWith("Couldn't remove the examples. Try again.");
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not carry an open question over to another workspace', async () => {
    renderSettings();
    await press('Remove examples');
    await act(async () => { useAuthStore.setState({ currentWorkspaceId: 'ws-2' }); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(clearSampleData).not.toHaveBeenCalled();
  });

  it('keeps the button off for everyone but admins', () => {
    renderSettings(false);
    expect(screen.getByRole('button', { name: 'Remove examples' })).toBeDisabled();
  });
});
