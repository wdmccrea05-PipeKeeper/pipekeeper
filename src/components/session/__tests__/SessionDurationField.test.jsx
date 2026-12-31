import React, {useState} from 'react';
import {render,screen,fireEvent,cleanup,act} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import SessionDurationField from '../SessionDurationField';
import {durationMinutes} from '@/lib/sessionHistory/sessionDetails';
vi.mock('@/components/i18n/safeTranslation',()=>({useTranslation:()=>({t:(_,fallback)=>fallback})}));
function Harness(){
 const [form,setForm]=useState({});
 return <><SessionDurationField form={form} onChange={patch=>setForm(f=>({...f,...patch}))}/><output data-testid="result">{String(durationMinutes(form))}</output></>;
}
afterEach(()=>{cleanup();vi.useRealTimers();localStorage.clear()});
describe('shared recorder',()=>{
 it('starts, pauses, resumes and clears elapsed time without counting paused time',()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
  render(<Harness/>);
  fireEvent.click(screen.getByText('Start timer'));
  act(()=>vi.advanceTimersByTime(60000));
  fireEvent.click(screen.getByText('Pause'));
  expect(screen.getByTestId('result').textContent).toBe('1');
  act(()=>vi.advanceTimersByTime(120000));
  fireEvent.click(screen.getByText('Resume'));
  act(()=>vi.advanceTimersByTime(30000));
  fireEvent.click(screen.getByText('Pause'));
  expect(screen.getByTestId('result').textContent).toBe('1.5');
  fireEvent.click(screen.getByText('Reset'));
  expect(screen.getByTestId('result').textContent).toBe('null');
 });
 it('accepts manual duration and persists optional journal guidance preference',()=>{
  render(<Harness/>);
  fireEvent.change(screen.getByLabelText('Session duration (optional)'),{target:{value:'25'}});
  expect(screen.getByTestId('result').textContent).toBe('25');
  expect(screen.queryByText(/For a reliable record/)).toBeNull();
  fireEvent.click(screen.getByLabelText('Show journal tips'));
  expect(screen.getByText(/For a reliable record/)).toBeTruthy();
  expect(localStorage.getItem('ck-journal-guide')).toBe('1');
 });
});
it('opens a large dialog, allows minimizing and restores the same running timer',()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
 render(<Harness/>);
 fireEvent.click(screen.getByText('Start timer'));
 expect(screen.getByRole('dialog')).toBeTruthy();
 act(()=>vi.advanceTimersByTime(60000));
 fireEvent.click(screen.getByText('Minimize'));
 expect(screen.queryByRole('dialog')).toBeNull();
 act(()=>vi.advanceTimersByTime(30000));
 fireEvent.click(screen.getByText('Open stopwatch'));
 expect(screen.getByLabelText('Elapsed time').textContent).toBe('00:01:30');
 fireEvent.click(screen.getByText('Done'));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.getByTestId('result').textContent).toBe('1.5');
});
