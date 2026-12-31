import {describe,it,expect} from 'vitest';
import {beginnerUI} from '@/components/i18n/locales/beginnerUI';
describe('beginner guide navigation localization',()=>{
 it('ships controls and all module guide titles for English and the nine non-English languages',()=>{
  expect(Object.keys(beginnerUI).sort()).toEqual(['en','de','es','fr','it','ja','nl','pl','pt-BR','zh-Hans'].sort());
  const required=Object.keys(beginnerUI.es.beginner);
  for(const [lang,{beginner}] of Object.entries(beginnerUI)){
   expect(Object.keys(beginner)).toEqual(required);
   for(const [key,value] of Object.entries(beginner))if(typeof value==='object')expect(value.title).toBeTruthy();else expect(value,key).toBeTruthy();
   if(lang==='en')expect(beginner.synced).toBe('Saved to your account.');else expect(beginner.synced).not.toBe('Saved to your account.');
   expect(beginner.englishNotice).toBeTruthy();
  }
 });
});
