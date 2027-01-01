// Suggestions only: identical catalogue identity does not prove identical physical ownership.
const fields={pipe:['maker','shape_number','line_series'],blend:['manufacturer','blend_type'],cigar:['brand','line','vitola','ring_gauge','length_inches'],bottle:['distillery','age','abv','bottle_size','edition','batch'],wine:['producer','vintage','bottle_size']};
const norm=v=>typeof v==='string'?v.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '):typeof v==='number'&&Number.isFinite(v)?String(v):'';
const numericFields=new Set(['ring_gauge','length_inches','age','abv','vintage']);
const value=(key,v)=>{
 if(!numericFields.has(key))return norm(v);
 const raw=norm(v);
 if(!raw||!/^\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(Number(raw)))return '';
 return String(Number(raw));
};
export function reviewIntakeDuplicates(kind,draft,ownedRecords){
 if(!Object.hasOwn(fields,kind)||!norm(draft?.name))return [];
 return ownedRecords.filter(row=>norm(row.name)===norm(draft.name)).map(row=>{
  const compared=fields[kind].filter(key=>value(key,row[key])&&value(key,draft[key]));
  const conflicts=compared.filter(key=>value(key,row[key])!==value(key,draft[key]));
  return {id:row.id,name:row.name,status:conflicts.length?'differentVariant':compared.length?'possibleDuplicate':'insufficientEvidence',conflicts,matchingFields:compared.filter(key=>!conflicts.includes(key))};
 });
}
