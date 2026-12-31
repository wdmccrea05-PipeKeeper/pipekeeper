const key = v => String(v??'').trim().toLowerCase();
const valid = v => v!=null && !['','no preference','unknown','unspecified'].includes(key(v));
const array = v => Array.isArray(v) ? v.filter(valid) : [];
// Keep explicit empty arrays and "No Preference": a saved decision is not missing.
export function catalogPreferences(account={}, profile=null) {
  const source={...account,...profile};
  return Object.fromEntries(['preferred_blend_types','preferred_shapes','pipe_size_preference','strength_preference','smoke_duration_preference','clenching_preference','notes','experienceEvidence','specialization_goal'].filter(k=>source[k]!=null).map(k=>[k,source[k]]));
}
export function describeCatalogPreferences(profile={}) {
  const rows=[];
  if(array(profile.preferred_blend_types).length)rows.push('Recorded blend families: '+array(profile.preferred_blend_types).join(', '));
  if(array(profile.preferred_shapes).length)rows.push('Preferred shapes: '+array(profile.preferred_shapes).join(', '));
  for(const [k,label] of [['pipe_size_preference','Preferred size'],['strength_preference','Recorded strength preference'],['smoke_duration_preference','Recorded duration preference'],['clenching_preference','Recorded clenching preference'],['notes','Collector preference notes']]) if(valid(profile[k]))rows.push(label+': '+profile[k]);
  return rows;
}
export function pipePreferenceEvidence(pipe={}, profile={}) {
  const rows=[];
  if(array(profile.preferred_shapes).length && valid(pipe.shape))rows.push('Shape '+(array(profile.preferred_shapes).some(v=>key(v)===key(pipe.shape))?'is':'is not')+' among explicitly preferred shapes');
  if(valid(profile.pipe_size_preference)&&valid(pipe.chamber_volume))rows.push('Recorded chamber size '+(key(pipe.chamber_volume)===key(profile.pipe_size_preference)?'matches':'differs from')+' preferred size');
  return rows;
}
export function recordedBlendCharacteristics(blend={}) {
  const rows=[];
  for(const [k,label] of [['blend_type','Type'],['blend_family','Family'],['cut','Cut'],['strength','Strength'],['aromatic_intensity','Aromatic intensity'],['casing','Casing'],['topping','Topping'],['condition','Recorded condition'],['condition_notes','Condition notes'],['classification_confidence','Classification confidence']])if(valid(blend[k]))rows.push(label+': '+blend[k]);
  if(array(blend.tobacco_components).length)rows.push('Components: '+array(blend.tobacco_components).join(', '));
  if(typeof blend.is_aromatic==='boolean')rows.push('Aromatic treatment: '+(blend.is_aromatic?'recorded':'not recorded as aromatic'));
  return rows;
}
