import {BEGINNER_GUIDES} from './beginnerGuides';
import {beginnerUI} from '@/components/i18n/locales/beginnerUI';
import es from './beginnerTranslations/es';
import fr from './beginnerTranslations/fr';
import de from './beginnerTranslations/de';
import it from './beginnerTranslations/it';
import ptBR from './beginnerTranslations/pt-BR';
import nl from './beginnerTranslations/nl';
import pl from './beginnerTranslations/pl';
import ja from './beginnerTranslations/ja';
import zhHans from './beginnerTranslations/zh-Hans';

export const beginnerContentLanguages=['en','es','fr','de','it','pt-BR','nl','pl','ja','zh-Hans'];
const packs={es,fr,de,it,'pt-BR':ptBR,nl,pl,ja,'zh-Hans':zhHans};
const parse=(text)=>String(text||'').split('\n').map(line=>line.split('|'));
const sharedIds=['preferences','curator','report'];
export function localizedBeginnerGuide(module,language='en'){
  const original=BEGINNER_GUIDES[module];
  if(!original)return null;
  const lang=beginnerContentLanguages.includes(language)?language:'en';
  if(lang==='en')return original;
  const pack=packs[lang],local=pack[module],shared=parse(pack.shared),tasks=parse(local.tasks),topics=parse(local.topics);
  let individual=0;
  return {...original,title:beginnerUI[lang].beginner[module].title,summary:local.summary,
    tasks:original.tasks.map(task=>{
      const index=sharedIds.indexOf(task.id);
      const [title,description,linkLabel]=index>=0?shared[index]:tasks[individual++];
      return {...task,title,description,linkLabel};
    }),
    topics:original.topics.map((topic,i)=>({...topic,title:topics[i][0],text:topics[i][1]}))
  };
}
export function localizeBeginnerArticle(article,language='en'){
  if(!article||!article.id?.startsWith('beginner-')||language==='en'||!packs[language])return article;
  const g=localizedBeginnerGuide(article.module,language);if(!g)return article;
  const checklist=beginnerUI[language].beginner.checklist;
  return {...article,title:g.title,summary:g.summary,body:[...g.topics.map(t=>t.title+'\n'+t.text),checklist+'\n'+g.tasks.map((t,i)=>(i+1)+'. '+t.title+': '+t.description).join('\n')].join('\n\n'),keywords:[...article.keywords,g.title,...g.topics.map(t=>t.title),...g.tasks.map(t=>t.title)]};
}
