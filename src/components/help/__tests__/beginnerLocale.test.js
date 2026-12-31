import {describe,it,expect} from 'vitest';
import {beginnerUI} from '@/components/i18n/locales/beginnerUI';
describe('beginner guide navigation localization',()=>{
 it('ships controls and all module guide titles for the nine non-English languages',()=>{
  expect(Object.keys(beginnerUI).sort()).toEqual(['de','es','fr','it','ja','nl','pl','pt-BR','zh-Hans'].sort());
  const required=Object.keys(beginnerUI.es.beginner);
  for(const {beginner} of Object.values(beginnerUI)){
   expect(Object.keys(beginner)).toEqual(required);
   for(const [key,value] of Object.entries(beginner))if(typeof value==='object')expect(value.title).toBeTruthy();else expect(value,key).toBeTruthy();
   expect(beginner.synced).not.toBe('Saved to your account.');
   expect(beginner.englishNotice).toBeTruthy();
  }
 });
});
