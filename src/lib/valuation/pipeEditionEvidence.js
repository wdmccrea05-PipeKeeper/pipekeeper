export function validatePipeEdition(number,size,unique=false) {
  const parse=value=>{
    if(value==null||value==='')return null;
    if((typeof value!=='number'&&typeof value!=='string')||!/^\d+$/.test(String(value).trim())||!Number.isSafeInteger(Number(value))||Number(value)<1)throw new Error('Production numbers must be positive whole numbers');
    return Number(value);
  };
  const n=parse(number), count=parse(size);
  if(unique&&(count!==null&&count!==1||n!==null&&n!==1))throw new Error('A unique pipe must be 1 of 1');
  if(n!==null&&!count&&!unique)throw new Error('Enter the total edition size');
  if(n!==null&&count!==null&&n>count)throw new Error('Individual number cannot exceed edition size');
  return {edition_number:unique?1:n,edition_size:unique?1:count};
}
/** Recorded production scarcity is distinct from the maker's ongoing activity. */
export function pipeEditionEvidence(pipe={}) {
  const classification=pipe.production_classification;
  if(classification==='standard')return {explicitStandard:true,limited:false,count:null,number:null,designation:null,reason:'',rarityFloor:0,difficulty:null};
  if(classification==='unique')return {limited:true,count:1,number:1,designation:'1 of 1',reason:'Documented unique production (1 of 1)',rarityFloor:100,difficulty:'very_hard'};
  const raw=pipe.edition_size;
  const numeric=Number(raw);
  const explicit=(typeof raw==='number'||typeof raw==='string'&&/^\d+$/.test(raw.trim()))&&Number.isSafeInteger(numeric)&&numeric>0?numeric:null;
  const text=[pipe.notes,pipe.provenance_notes,pipe.stamping].filter(v=>typeof v==='string').join(' ');
  // Require an explicit production-count statement; never extract an arbitrary serial number.
  const match=text.match(/\b(?:limited(?: edition)? (?:to|of)|production run of|edition of|only)\s+([\d,]+)\s+(?:(?:individually\s+)?numbered\s+)?(?:pieces|pipes|examples|units)\b/i);
  const parsed=match?Number(match[1].replaceAll(',','')):null;
  const unique=classification!=='limited'&&(pipe.one_of_a_kind===true||pipe.is_one_of_a_kind===true||pipe.unique===true||pipe.commissioned===true||['one_off','one-off'].includes(pipe.production_type));
  const count=(unique?1:null)||explicit||(Number.isSafeInteger(parsed)&&parsed>0?parsed:null);
  const status=String(pipe.production_status||'').toLowerCase();
  const type=String(pipe.production_type||'').toLowerCase();
  const limited=Boolean(classification==='limited'||count||pipe.limited_run===true||pipe.is_limited_run===true||pipe.is_limited===true||/limited/.test(status)||/limited/.test(type)||/\blimited[- ]edition\b/i.test(text));
  const rawNumber=pipe.edition_number;
  const number=Number.isSafeInteger(Number(rawNumber))&&Number(rawNumber)>0&&count&&Number(rawNumber)<=count?Number(rawNumber):unique&&count===1?1:null;
  const designation=number&&count?number+' of '+count:null;
  const reason=count?'Documented production run: '+count+' pieces'+(designation?' ('+designation+')':''):limited?'Recorded limited edition; total production not documented':'';
  // Fixed production != verified market availability; conservative ordinal floors.
  return {limited,count,number,designation,reason,rarityFloor:count===1?100:count<=0||!count? (limited?65:0):count<=50?85:count<=250?78:count<=1000?70:65,difficulty:!limited?null:count&&count<=50?'very_hard':'hard'};
}

// Present recorded scarcity consistently across insurance, estate and collection reports.
export function formatProductionScarcity(evidence) {
 if(!evidence)return '—';
 if(evidence.count===1)return 'Unique (1 of 1)';
 if(evidence.limited)return 'Limited: '+(evidence.designation|| (evidence.count ? evidence.count+' pieces' : 'run unknown'));
 return evidence.explicitStandard?'Standard production':'No documented limited run';
}

export function formatReplacementDifficulty(evidence,difficulty) {
 return evidence?.count===1?'Irreplaceable':difficulty?.label||'—';
}

export function pipeProductionCategory(pipe) {
 const evidence=pipeEditionEvidence(pipe);
 return evidence.count===1?'unique':evidence.limited?'limited':'standard';
}
