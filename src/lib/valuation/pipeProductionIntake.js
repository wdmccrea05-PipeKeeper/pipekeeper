import { validatePipeEdition } from './pipeEditionEvidence';

// Only a deliberately selected classification or verified catalog count is
// eligible. Never derive scarcity from an AI estimate, product name, or photo.
export function initialPipeProductionDraft(data={}, {verifiedReferenceOnly=false}={}){
  const recorded = !verifiedReferenceOnly && ['standard','limited','unique'].includes(data.production_classification);
  if(recorded)return {classification:data.production_classification,number:String(data.edition_number??''),size:String(data.edition_size??'')};
  const count=data._reference?.id&&Number.isSafeInteger(data.production_count)&&data.production_count>0&&data.production_count<=10000000?data.production_count:null;
  return {classification:count===1?'unique':count?'limited':'',number:'',size:count?String(count):''};
}
export function pipeProductionPayload(draft){
  const {classification,number='',size=''}=draft||{};
  if(!classification)return {};
  if(!['standard','limited','unique'].includes(classification))throw Error('Invalid production classification');
  const edition=validatePipeEdition(classification==='limited'?number:'',classification==='limited'?size:'',classification==='unique');
  if(classification==='limited'&&edition.edition_size===1)throw Error('Select one-of-a-kind for a production run of one');
  return {...edition,production_classification:classification,limited_run:classification!=='standard',one_of_a_kind:classification==='unique'};
}
