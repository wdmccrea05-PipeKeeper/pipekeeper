import React from "react";
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AddFlowQuickConfirm from '@/components/addflow/AddFlowQuickConfirm';

const { createMock, meMock, successMock, errorMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  meMock: vi.fn(),
  successMock: vi.fn(),
  errorMock: vi.fn(),
}));

vi.mock('@/api/base44Client', () => ({
  base44: {
    auth: { me: meMock },
    entities: {
      Pipe: { create: createMock },
      TobaccoBlend: { create: vi.fn() },
      Bottle: { create: vi.fn() },
      Cigar: { create: vi.fn() },
      Wine: { create: vi.fn() },
    },
  },
}));

vi.mock('@/components/hooks/useCurrentUser', () => ({ useCurrentUser: () => ({ user: { id:'u',email: 'user@example.com' }, authAccount:{id:'u',email:'user@example.com'}, isLoading: false }) }));

vi.mock('sonner', () => ({
  toast: {
    success: successMock,
    error: errorMock,
  },
}));

describe('AddFlowQuickConfirm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    meMock.mockResolvedValue({ id:'u',email: 'user@example.com' });
    createMock.mockResolvedValue({ id: 'pipe-1', name: 'Test Pipe' });
  });

  it('initializes empty pipe photo arrays when creating from quick confirm', async () => {
    const onCreated = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AddFlowQuickConfirm
        itemType="pipe"
        typeLabel="Pipe"
        result={{ name: 'Test Pipe', maker: 'Maker' }}
        onBack={vi.fn()}
        onSearchAgain={vi.fn()}
        onManual={vi.fn()}
        onCreated={onCreated}
      />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /add to collection/i }));

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        photos: [],
        stamping_photos: [],
      })
    );
  });
});

it('blocks creation when the authenticated account changes',async()=>{
 meMock.mockResolvedValue({id:'other',email:'other@example.com'});
 createMock.mockClear();errorMock.mockClear();
 render(<QueryClientProvider client={new QueryClient()}><AddFlowQuickConfirm itemType="pipe" typeLabel="Pipe" result={{name:'Test Pipe'}} onCreated={vi.fn()}/></QueryClientProvider>);
 fireEvent.click(screen.getByRole('button',{name:/add to collection/i}));
 await waitFor(()=>expect(errorMock).toHaveBeenCalled());
 expect(createMock).not.toHaveBeenCalled();
});
