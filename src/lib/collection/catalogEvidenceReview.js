/** Read-only record diagnostics. Flags evidence to verify; never corrects a record. */
import { expandPipesToVariants } from '@/components/utils/pipeVariants';
import { pipeCatalogProfile } from './pipeCatalogProfile';
import { isCatalogComparisonEligible, isStockedCatalogBlend } from './catalogPairingScope';
import { normalizeTobaccoForPairing } from '@/components/utils/pairingScoreCanonical';
const positive=v=>Number.isFinite(Number(v))&&Number(v)>0?Number(v):null;
const known=v=>v!=null&&!/^(?:|unknown|other|none|unclassified|not recorded|unspecified|n\/a)$/i.test(String(v).trim());
export function pipeMeasurementIssues(record={}) {
  const d=positive(record.bowl_diameter_mm), depth=positive(record.bowl_depth_mm), width=positive(record.bowl_width_mm)||positive(record.bowl_outer_diameter_mm), height=positive(record.bowl_height_mm);
  const issues=[];
  if(d&&width&&d>=width)issues.push('Internal diameter is at least the recorded external width; verify measurement type or units.');
  if(depth&&height&&depth>=height)issues.push('Internal depth is at least the recorded external height; verify measurement type or units.');
  return issues;
}
const entry=(id,name,module,detailPath,scope,issues,missing)=>({id,name,module,detailPath,scope,issues:issues.join(' ')||'None established',missing:missing.join('; ')||'None among checked fields',issueCount:issues.length,missingCount:missing.length});
export function reviewCatalogEvidence(pipes=[],blends=[]) {
  const records=[];
  for(const p of pipes){
    for(const v of expandPipesToVariants([p],{includeMainWhenBowls:false})){
      const profile=pipeCatalogProfile(v), missing=[];
      if(!profile.diameter)missing.push('Internal diameter');
      if(!profile.depth)missing.push('Internal depth');
      if(!known(v.shape))missing.push('Shape');
      if(!known(v.bowl_material))missing.push('Material');
      if(!profile.designations.length)missing.push('Saved designation');
      const issues=pipeMeasurementIssues(v);
      if(profile.designations.some(d=>d.aliases.length>1))issues.push('Equivalent saved labels are grouped in analysis; verify if aliases are intentional.');
      if(v.bowl_variant_id){const inherited=['bowl_diameter_mm','bowl_depth_mm','bowl_material','shape'].filter(k=>v.__bowl?.[k]==null&&v[k]!=null);if(inherited.length)issues.push('Bowl fields inherited from parent: '+inherited.map(k=>k.replaceAll('_',' ')).join(', ')+'. Verify bowl-specific evidence.');}
      records.push(entry(p.id,v.variant_name||p.name||'Unnamed pipe','pipe','/PipeDetail?id='+encodeURIComponent(p.id),isCatalogComparisonEligible(p)?'Eligible pipe or bowl':'Excluded or inactive',issues,missing));
    }
  }
  for(const b of blends){
    const normalized=normalizeTobaccoForPairing(b), missing=[], issues=[];
    if(!known(b.blend_type)&&!known(b.blend_family))missing.push('Recorded blend type or family');
    if(!normalized.confidenceDetails.cutKnown)missing.push('Recognized cut');
    if(!normalized.confidenceDetails.blendCompositionKnown)missing.push('Recorded components');
    if(!normalized.confidenceDetails.strengthKnown)missing.push('Recognized strength');
    if(!normalized.confidenceDetails.explicitAromaticStatus)missing.push('Explicit aromatic status');
    if(b.is_aromatic===false&&[b.blend_type,b.blend_family].some(v=>/^aromatic$/i.test(String(v??'').trim())))issues.push('Aromatic category and explicit non-aromatic flag differ; verify saved classification.');
    if(b.is_aromatic===true&&[b.blend_type,b.blend_family].some(v=>/^non[- ]aromatic$/i.test(String(v??'').trim())))issues.push('Non-aromatic category and explicit aromatic flag differ; verify saved classification.');
    records.push(entry(b.id,b.name||b.tobacco_name||'Unnamed blend','tobacco','/TobaccoDetail?id='+encodeURIComponent(b.id),isStockedCatalogBlend(b)?'Eligible stocked blend':isCatalogComparisonEligible(b)?'No positive recorded inventory':'Excluded or inactive',issues,missing));
  }
  return records.sort((a,b)=>b.issueCount-a.issueCount||b.missingCount-a.missingCount||a.name.localeCompare(b.name));
}
