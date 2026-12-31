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

import {BEGINNER_GUIDES} from '../beginnerGuides';
import {localizedBeginnerGuide,beginnerContentLanguages} from '../localizedBeginnerGuide';
import {getArticleById,searchHelpArticles} from '../documentationRegistry';
it('localizes every guide topic and checklist task, keeping identifiers, links and source URLs intact',()=>{
 for(const lang of beginnerContentLanguages.filter(l=>l!=='en'))for(const [module,original] of Object.entries(BEGINNER_GUIDES)){
   const guide=localizedBeginnerGuide(module,lang);
   expect(guide.summary).not.toBe(original.summary);
   expect(guide.tasks.length).toBe(original.tasks.length);
   expect(guide.topics.length).toBe(original.topics.length);
   guide.tasks.forEach((task,i)=>{
     expect(task.id).toBe(original.tasks[i].id);expect(task.route).toBe(original.tasks[i].route);
     for(const key of ['title','description','linkLabel'])expect(task[key]?.length,lang+':'+module+':'+key).toBeGreaterThan(0);
     expect(task.description).not.toBe(original.tasks[i].description);
   });
   guide.topics.forEach((topic,i)=>{expect(topic.title?.length).toBeGreaterThan(0);expect(topic.text?.length).toBeGreaterThan(20);expect(topic.text).not.toBe(original.topics[i].text);});
   expect(guide.sources).toEqual(original.sources);
   expect(getArticleById('beginner-'+module,lang).body).toContain(guide.topics[0].text);
 }
 expect(searchHelpArticles('烟斗部件和尺寸','zh-Hans')[0].id).toBe('beginner-pipekeeper');
 expect(searchHelpArticles('パイプの部位と寸法','ja')[0].id).toBe('beginner-pipekeeper');
});
