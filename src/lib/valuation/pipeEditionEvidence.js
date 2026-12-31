/** Recorded production scarcity is distinct from the maker's ongoing activity. */
export function pipeEditionEvidence(pipe={}) {
  const raw=pipe.edition_size;
  const numeric=Number(raw);
  const explicit=raw!=null&&raw!==''&&Number.isSafeInteger(numeric)&&numeric>0?numeric:null;
  const text=[pipe.notes,pipe.provenance_notes,pipe.stamping].filter(v=>typeof v==='string').join(' ');
  // Require an explicit production-count statement; never extract an arbitrary serial number.
  const match=text.match(/\b(?:limited(?: edition)? (?:to|of)|production run of|edition of|only)\s+([\d,]+)\s+(?:(?:individually\s+)?numbered\s+)?(?:pieces|pipes|examples|units)\b/i);
  const parsed=match?Number(match[1].replaceAll(',','')):null;
  const count=explicit||(Number.isSafeInteger(parsed)&&parsed>0?parsed:null);
  const status=String(pipe.production_status||'').toLowerCase();
  const type=String(pipe.production_type||'').toLowerCase();
  const limited=Boolean(count||pipe.limited_run===true||pipe.is_limited_run===true||pipe.is_limited===true||/limited/.test(status)||/limited/.test(type)||/\blimited[- ]edition\b/i.test(text));
  const reason=count?'Documented production run: '+count+' pieces':limited?'Recorded limited edition; total production not documented':'';
  // Fixed production != verified market availability; conservative ordinal floors.
  return {limited,count,reason,rarityFloor:count<=0||!count? (limited?65:0):count<=50?85:count<=250?78:count<=1000?70:65,difficulty:!limited?null:count&&count<=50?'very_hard':'hard'};
}
