import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
describe('catalog-first legacy enrichment route migration',()=>{
 it('routes all prior bulk enrichment screens to the common reviewer',()=>{
   for(const page of ['AIUpdates','WhiskeyAIUpdates']){
     const source=readFileSync('src/pages/'+page+'.jsx','utf8');
     expect(source).toContain('CollectionCatalogReview');
     expect(source).not.toMatch(/trackedInvokeLLM|safeUpdate\(|\.update\(/);
   }
 });
 it('authenticates and fails closed on legacy request endpoints without paid research or writes',()=>{
  for(const name of ['autoEnrichBottleMetadata','reclassifyTobaccoBlends','enrichTobaccoBlend']){
   const source=readFileSync('base44/functions/'+name+'/entry.ts','utf8');
   expect(source).toContain('auth.me()');expect(source).toContain('CATALOG_REVIEW_REQUIRED');
   expect(source).not.toMatch(/InvokeLLM|\.update\(|\.create\(/);
  }
 });
});
