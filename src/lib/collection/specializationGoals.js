export const SPECIALIZATION_GOALS = [
  {id:'balanced',label:'Balanced',description:'Balance documented fit, additional catalog coverage and differentiation.'},
  {id:'evidence',label:'Best Match (documented fit)',description:'Prioritize confidence in recorded physical and classification evidence.'},
  {id:'coverage',label:'Most blend coverage',description:'Prioritize additional represented blend records without losing existing coverage.'},
  {id:'differentiation',label:'Differentiation',description:'Prioritize reducing shared catalog rankings and designations.'},
];
export function resolveSpecializationGoal(value) {
  return SPECIALIZATION_GOALS.some(g=>g.id===value)?value:'balanced';
}
export function parseSpecializationGoal(text) {
  const match=String(text||'').match(/\b(?:goal\s*(?:[:=]|is|of)?\s*|prioriti[sz]e\s+|focus on\s+)(balanced|best match|documented fit|evidence(?: quality)?|most blend coverage|(?:maximum |broadest )?(?:blend |catalog )?coverage|(?:maximum )?differentiation)\b/i);
  if(!match)return null;
  const v=match[1].toLowerCase();
  return v.includes('coverage')?'coverage':v.includes('differentiation')?'differentiation':v==='balanced'?'balanced':'evidence';
}
export function withSpecializationGoal(profile={},text='') {
  return {...profile,specialization_goal:parseSpecializationGoal(text)||resolveSpecializationGoal(profile.specialization_goal)};
}
export function specializationGoalLabel(value) {
  return SPECIALIZATION_GOALS.find(g=>g.id===resolveSpecializationGoal(value)).label;
}
export function rankSpecializationScenarios(candidates,goal='balanced') {
  const gain=c=>c.gain||0;
  const maxGain=Math.max(1,...candidates.map(gain));
  const maxStrategyGain=Math.max(1,...candidates.map(c=>c.strategyGain||0));
  const diff=c=>(c.differentiation||0)+(c.topThreeReduction||0);
  const maxDiff=Math.max(1,...candidates.map(diff));
  const values=c=>[c.evidenceFit||0,gain(c)/maxGain,diff(c)/maxDiff];
  const weights={balanced:[1,1,1],evidence:[1,0,0],coverage:[0,1,0],differentiation:[0,0,1]}[resolveSpecializationGoal(goal)];
  const score=c=>values(c).reduce((sum,v,i)=>sum+v*weights[i],0);
  const balance=c=>values(c).reduce((sum,v)=>sum+v,0)+(c.strategyGain||0)/maxStrategyGain;
  return [...candidates].sort((a,b)=>(resolveSpecializationGoal(goal)==="balanced"?balance(b)-balance(a):score(b)-score(a))||balance(b)-balance(a)||Number(b.approvalEligible)-Number(a.approvalEligible)||String(a.name).localeCompare(String(b.name))||String(a.id).localeCompare(String(b.id))||String(a.to).localeCompare(String(b.to)));
}
