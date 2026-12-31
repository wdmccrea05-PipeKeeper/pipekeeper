import React from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import ReferenceComparisonButton from './ReferenceComparisonButton';

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), me: vi.fn(), filter: vi.fn(), update: vi.fn() }));
vi.mock('@/api/base44Client', () => ({base44: {auth: {me: mocks.me}, entities: {TobaccoBlend: {filter: mocks.filter, update: mocks.update}}}}));
vi.mock('@/components/identify/referenceLookup', () => ({lookupCommercialReferenceName: mocks.lookup}));
vi.mock('@/components/i18n/safeTranslation', async () => {
  const {catalogComparisonTranslations} = await import('@/components/i18n/locales/catalogComparison.jsx');
  return {useTranslation: () => ({t: (key, vars) => {
    let text = key.split('.').reduce((value, part) => value?.[part], catalogComparisonTranslations.en) || key;
    Object.entries(vars || {}).forEach(([k, v]) => { text = text.replaceAll('{' + k + '}', v); });
    return text;
  }})};
});
vi.mock('@/components/ui/dialog', async () => {
  const React = await import('react');
  const context = React.createContext(null);
  return {
    Dialog: ({open, onOpenChange, children}) => <context.Provider value={{open, onOpenChange}}>{children}</context.Provider>,
    DialogTrigger: ({children}) => {
      const {onOpenChange} = React.useContext(context);
      return React.cloneElement(children, {onClick: () => onOpenChange(true)});
    },
    DialogContent: ({children}) => React.useContext(context).open ? <div role="dialog">{children}</div> : null,
    DialogHeader: ({children}) => <div>{children}</div>,
    DialogTitle: ({children}) => <h2>{children}</h2>,
    DialogDescription: ({children}) => <p>{children}</p>,
  };
});

const owner = 'collector@example.com';
const record = { id: 'blend', created_by: owner, updated_date: '2026-12-31', name: 'Haunted Bookshop',
  manufacturer: 'Cornell & Diehl', blend_type: 'Virginia', purchase_price: 99, notes: 'Private' };
const reference = {
  raw: { name: 'Haunted Bookshop', manufacturer: 'Cornell & Diehl', blend_type: 'Burley', cut: 'Ribbon' },
  reference: { id: 'haunted', sourceName: 'Manufacturer', sourceUrl: 'https://manufacturer.example/specs', verifiedAt: '2026-12-31' },
};

describe('read-only reference comparison dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.me.mockResolvedValue({email: owner});
    mocks.filter.mockResolvedValue([record]);
    mocks.lookup.mockResolvedValue([reference]);
  });
  afterEach(cleanup);
  async function openReview() {
    fireEvent.click(screen.getByRole('button', {name: 'Compare verified reference'}));
    expect(mocks.lookup).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Search verified catalog'}));
    fireEvent.click(await screen.findByRole('radio', {name: /Haunted Bookshop/}));
  }
  it('requires explicit model confirmation and field selection before a fresh manual edit handoff; never writes', async () => {
    const edit = vi.fn();
    render(<ReferenceComparisonButton itemType="blend" record={record} email={owner} onEdit={edit} />);
    await openReview();
    expect(mocks.lookup).toHaveBeenCalledWith('Cornell & Diehl Haunted Bookshop', 'blend');
    expect(screen.getByText('Virginia')).toBeTruthy();
    expect(screen.getByText('Burley')).toBeTruthy();
    const correction = screen.getByRole('checkbox', {name: 'Select Blend type for review'});
    expect(correction.disabled).toBe(true);
    expect(screen.queryByRole('button', {name: 'Open record editor'})).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', {name: /I checked that this is the exact model/}));
    fireEvent.click(correction);
    expect(screen.getByRole('textbox', {name: 'Selected catalog corrections'}).value).toContain('Blend type: Burley');
    expect(screen.getByRole('textbox', {name: 'Selected catalog corrections'}).value).not.toContain('Private');
    expect(mocks.update).not.toHaveBeenCalled();
    expect(edit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Open record editor'}));
    await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
    expect(mocks.filter).toHaveBeenCalledTimes(2);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('blocks the manual edit handoff if the record changes after comparison', async () => {
    const edit = vi.fn();
    render(<ReferenceComparisonButton itemType="blend" record={record} email={owner} onEdit={edit} />);
    await openReview();
    fireEvent.click(screen.getByRole('checkbox', {name: /I checked that this is the exact model/}));
    fireEvent.click(screen.getByRole('checkbox', {name: 'Select Blend type for review'}));
    mocks.filter.mockResolvedValue([{ ...record, blend_type: 'Burley' }]);
    fireEvent.click(screen.getByRole('button', {name: 'Open record editor'}));
    expect(await screen.findByText(/The record or account changed/)).toBeTruthy();
    expect(edit).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('hides the comparison for a record not owned by the signed-in user', () => {
    render(<ReferenceComparisonButton itemType="blend" record={record} email="other@example.com" />);
    expect(screen.queryByRole('button', {name: 'Compare verified reference'})).toBeNull();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });
});
