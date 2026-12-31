import React from 'react';
import {describe,it,expect,vi,beforeEach} from 'vitest';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import OnboardingRouter from '../OnboardingRouter';
const account={id:'test',email:'test@example.test'};
let enabled,remote;
vi.mock('@/components/hooks/useCurrentUser',()=>({useCurrentUser:()=>({user:{...account,id:'profile-test'},authAccount:{...account,beginnerLegacyProfileId:'profile-test'},isLoading:false})}));
vi.mock('@/components/hooks/useEnabledModules',()=>({useEnabledModules:()=>({enabled,isLoading:false})}));
vi.mock('@/components/i18n/safeTranslation',()=>({useTranslation:()=>({t:(_k,f)=>f,lang:'en'})}));
vi.mock('@/api/base44Client',()=>({base44:{auth:{me:async()=>({...remote}),updateMe:async patch=>{remote={...remote,...patch};return remote;}}}}));
vi.mock('../OnboardingFlow',()=>({default:()=> <div>Pipe onboarding</div>}));
vi.mock('../WhiskeyKeeperOnboarding',()=>({default:()=> <div>Whiskey onboarding</div>}));
vi.mock('../CigarKeeperOnboarding',()=>({default:()=> <div>Cigar onboarding</div>}));
beforeEach(()=>{sessionStorage.clear();localStorage.clear();remote={...account};enabled={pipekeeper:false,whiskeykeeper:false,cigarkeeper:false,winekeeper:false};});
describe('optional guide onboarding route',()=>{
 it('does not interrupt an existing account that has no launch flag',()=>{
  enabled.pipekeeper=true;render(<OnboardingRouter/>);expect(screen.queryByRole('dialog')).toBeNull();
 });
 it('offers wine-only guide, saves opt-in, and ends onboarding without a disabled module flow',async()=>{
  enabled.winekeeper=true;sessionStorage.setItem('pk_auto_launch_onboarding','true');
  render(<OnboardingRouter/>);
  const choice=await screen.findByRole('checkbox',{name:/Wine Tasting/});await waitFor(()=>expect(choice.disabled).toBe(false));
  expect(screen.queryByText('For New Pipe Smokers')).toBeNull();fireEvent.click(choice);
  fireEvent.click(screen.getByRole('button',{name:'Continue'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(JSON.parse(remote.beginner_winekeeper_progress).selected).toBe(true);
  expect(sessionStorage.getItem('pk_auto_launch_onboarding')).toBeNull();
 });
 it('skips beginner content without skipping the enabled cigar module’s normal setup',async()=>{
  enabled.cigarkeeper=true;sessionStorage.setItem('pk_auto_launch_onboarding','true');
  render(<OnboardingRouter/>);const button=await screen.findByRole('button',{name:'Skip beginner guides'});
  await waitFor(()=>expect(button.disabled).toBe(false));fireEvent.click(button);
  expect(await screen.findByText('Cigar onboarding')).toBeTruthy();
  expect(JSON.parse(remote.beginner_cigarkeeper_progress).selected).toBe(false);
 });
});
