// Suggestions only: identical catalogue identity does not prove identical physical ownership.
const fields={pipe:['maker','shape_number','line_series'],blend:['manufacturer','blend_type'],cigar:['brand','line','vitola','ring_gauge','length_inches'],bottle:['distillery','age','abv','bottle_size','edition','batch'],wine:['producer','vintage','bottle_size']};
const norm=v=>typeof v==='string'?v.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '):typeof v==='number'&&Number.isFinite(v)?String(v):'';
export function reviewIntakeDuplicates(kind,draft,ownedRecords){
 if(!Object.hasOwn(fields,kind)||!norm(draft?.name))return [];
 return ownedRecords.filter(row=>norm(row.name)===norm(draft.name)).map(row=>{
  const compared=fields[kind].filter(key=>norm(row[key])&&norm(draft[key]));
  const conflicts=compared.filter(key=>norm(row[key])!==norm(draft[key]));
  return {id:row.id,name:row.name,status:conflicts.length?'differentVariant':compared.length?'possibleDuplicate':'insufficientEvidence',conflicts,matchingFields:compared.filter(key=>!conflicts.includes(key))};
 });
}
