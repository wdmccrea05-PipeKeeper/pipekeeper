import React from "react";
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AddFlowQuickConfirm from '@/components/addflow/AddFlowQuickConfirm';

const { createMock, meMock, successMock, errorMock, filterMock, uploadMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  uploadMock: vi.fn(),
  filterMock: vi.fn(),
  meMock: vi.fn(),
  successMock: vi.fn(),
  errorMock: vi.fn(),
}));

vi.mock('@/api/base44Client', () => ({
  base44: {
    auth: { me: meMock },
    entities: {
      Pipe: { create: createMock, filter:filterMock },
      TobaccoBlend: { create: vi.fn() },
      Bottle: { create: vi.fn() },
      Cigar: { create: vi.fn() },
      Wine: { create: vi.fn() },
    },
  },
}));

vi.mock('@/components/hooks/useCurrentUser', () => ({ useCurrentUser: () => ({ user: { id:'u',email: 'user@example.com' }, authAccount:{id:'u',email:'user@example.com'}, isLoading: false }) }));

vi.mock('@/lib/images/imageUploadService',()=>({uploadUserPhoto:uploadMock}));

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

it('does not send an existing barcode match into the creation workflow and retains warning on failure',async()=>{
 meMock.mockResolvedValue({id:'u',email:'user@example.com'});
 filterMock.mockImplementation(async(q,s,l,skip)=>skip?[]:[{id:'existing',name:'Existing Pipe',barcode:'123456789012',created_by_id:'u',created_by:'user@example.com'}]);
 createMock.mockReset().mockRejectedValueOnce(new Error('Save failed')).mockResolvedValueOnce({id:'new'});
 const onCreated=vi.fn(),onBack=vi.fn();
 render(<QueryClientProvider client={new QueryClient()}><AddFlowQuickConfirm itemType="pipe" typeLabel="Pipe" result={{name:'Test Pipe',barcode:'123456789012'}} onCreated={onCreated} onBack={onBack}/></QueryClientProvider>);
 fireEvent.click(screen.getByRole('button',{name:/add to collection/i}));
 await screen.findByRole('button',{name:/add anyway/i});
 expect(screen.queryByRole('button',{name:/use existing/i})).toBeNull();
 expect(createMock).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:/review \/ go back/i}));
 expect(onBack).toHaveBeenCalled();
 expect(onCreated).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:/add anyway/i}));
 await waitFor(()=>expect(errorMock).toHaveBeenCalled());
 await waitFor(()=>expect(screen.getByRole('button',{name:/add anyway/i}).disabled).toBe(false));
 expect(onCreated).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:/add anyway/i}));
 await waitFor(()=>expect(onCreated).toHaveBeenCalledWith({id:'new'}));
});

it('uploads only reviewed and selected originals before the new record is created',async()=>{
 createMock.mockClear().mockResolvedValue({id:'qa-new'});
 meMock.mockResolvedValue({id:'u',email:'user@example.com'});
 const files=['front','back','stamp'].map(name=>new File(['qa'],name+'.jpg',{type:'image/jpeg'}));
 uploadMock.mockImplementation(async file=>({ok:true,fileUrl:'https://storage.example.test/'+file.name}));
 render(<QueryClientProvider client={new QueryClient()}><AddFlowQuickConfirm itemType="pipe" typeLabel="Pipe" result={{name:'Test Pipe'}} bulkPhotos={files} onCreated={vi.fn()}/></QueryClientProvider>);
 const stamp=screen.getByRole('checkbox',{name:'stamp.jpg'});
 fireEvent.click(stamp);
 fireEvent.click(screen.getByRole('button',{name:/add to collection/i}));
 await waitFor(()=>expect(createMock).toHaveBeenCalledTimes(1));
 expect(uploadMock.mock.calls.map(c=>c[0])).toEqual(files.slice(0,2));
 expect(createMock.mock.calls[0][0].photos).toEqual(['https://storage.example.test/front.jpg','https://storage.example.test/back.jpg']);
});
