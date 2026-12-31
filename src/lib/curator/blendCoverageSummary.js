import {specializationGoalLabel} from '../collection/specializationGoals.js';
const table=(report,id)=>report.tables?.find(t=>t.id===id)?.rows||[];
const clean=v=>String(v??'—').replace(/[|\r\n]/g,' ');
const plural=(n,word)=>n+' '+word+(n===1?'':'s');
export function summarizeBlendCoverage(report,goal,{showEveryBlend=false}={}){
  if(report.empty)return report.empty;
  const all=table(report,'every-blend'),gaps=table(report,'underrepresented-blends'),groups=table(report,'identical-top-three'),scenarios=table(report,'coverage-scenarios'),ranks=table(report,'ranking-concentration');
  const evaluated=all.filter(r=>r.score!=null),represented=evaluated.filter(r=>r.topFive>0);
  const top=ranks.slice(0,6),slots=ranks.reduce((n,r)=>n+r.topThree,0),share=slots?Math.round(top.reduce((n,r)=>n+r.topThree,0)*100/slots):null;
  const partial=all.some(r=>r.category==='Partial matrix');
  const proposed=scenarios.slice(0,3).map(s=>{
    const change=s.gain?('This would bring '+s.gained+' into at least one top-five list without removing any currently represented blend.'):('It would retain existing top-five coverage and reduce repeated rankings.');
    const caution=s.approvalEligible?'The linked history provides supporting evidence.':s.verificationEligible?'The recorded physical and blend details support a comparison, but you must verify them before approving.':'This option needs more evidence before it can be approved.';
    return '- **'+clean(s.name)+'**: change '+clean(s.from||'unassigned')+' to '+clean(s.to)+'. '+change+' '+caution;
  });
  const output=['### Blend Coverage & Specialization Review\nReview goal: '+specializationGoalLabel(goal)+'.\n'+(partial?'The evaluation is incomplete, so the following numbers are provisional. ':'')+represented.length+' of '+evaluated.length+' evaluated blend records appear in at least one pipe’s top five. '+plural(gaps.length,'blend record')+(gaps.length===1?' appears':' appear')+' outside every top five.'+(share!=null?' The six most frequently listed records occupy '+share+'% of the top-three positions.':'')+' '+plural(groups.length,'group')+(groups.length===1?' has':' have')+' identical top-three sets. Repeated results are not necessarily duplicate pipes.',
    '### What could change',
    proposed.length?proposed.join('\n'):'No classification change passed the current goal and coverage safeguards. Keep the existing designations pending better evidence.',
    'Each option is a separate comparison. The balancing workflow checks the selected changes together, explains which other pipes keep their labels and why, and lets you approve changes individually or as a group.',
    gaps.length?'### Blend records outside every top five\n'+gaps.map(r=>'- **'+clean(r.name)+'**: highest recorded model association — '+clean(r.bestPipe)+(r.score!=null?' ('+Number(r.score).toFixed(1)+'/10)':'')+'.').join('\n'):'',
    all.length>evaluated.length?plural(all.length-evaluated.length,'record')+' could not be evaluated or are outside the eligible catalog scope.':'',
    '### What to check before making changes',
    'Scores use recorded preferences, saved designations, dimensions, material and blend characteristics. Missing or conflicting information reduces certainty; journal entries are historical evidence, not targets. The report contains the full blend register, measurements, score components, alternative goals and condition notes. Nothing has been changed.'];
  if(showEveryBlend)output.push('### Every blend record\n| Blend | Highest modeled pipe record | Score | Coverage |\n|---|---|---|---|\n'+all.map(r=>'| '+[r.name,r.bestPipe,r.score==null?'Not evaluated':Number(r.score).toFixed(1),r.category].map(clean).join(' | ')+' |').join('\n'));
  return output.filter(Boolean).join('\n\n');
}
