import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CuratorRecommendationGroup from '../CuratorRecommendationGroup';
import { CATEGORY, ACTION_TYPE, MODULE_KEY } from '@/lib/curator/recommendationSchema';
import { trackedInvokeLLM } from '@/lib/integrationTelemetry';

vi.mock('@/lib/integrationTelemetry', () => ({ trackedInvokeLLM: vi.fn() }));
vi.mock('@/api/base44Client', () => ({ base44: { entities: { Bottle: { update: vi.fn() } } } }));

describe('Curator age lookup credit protection', () => {
  it('never starts AI lookups on mount or rerender and retains successful lookup without another call', async () => {
    trackedInvokeLLM.mockResolvedValue({ age: 10, is_nas: false, confidence: 'high' });
    const rec = { id: 'r', category: CATEGORY.RECORD_OPTIMIZATION, actionType: ACTION_TYPE.ADVISORY, moduleKey: MODULE_KEY.WHISKEY, title: 'Missing age', priority: 'medium', items: [
      { id: 'b1', itemName: 'Whiskey one', missingFields: ['age'] },
      { id: 'b2', itemName: 'Whiskey two', missingFields: ['age'] },
    ] };
    const action = vi.fn();
    const { rerender } = render(<CuratorRecommendationGroup rec={rec} onAction={action} />);
    expect(trackedInvokeLLM).not.toHaveBeenCalled();
    rerender(<CuratorRecommendationGroup rec={{ ...rec }} onAction={action} />);
    expect(trackedInvokeLLM).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Look up age' })[0]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm: 10 yr' })).toBeTruthy());
    expect(trackedInvokeLLM).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('button', { name: 'Look up age' })).toHaveLength(1);
    rerender(<CuratorRecommendationGroup rec={{ ...rec }} onAction={action} />);
    expect(trackedInvokeLLM).toHaveBeenCalledTimes(1);
  });
});
