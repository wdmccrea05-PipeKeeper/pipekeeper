import {describe,it,expect} from 'vitest';
import {initialPipeProductionDraft,pipeProductionPayload} from './pipeProductionIntake';
describe('production classification during intake',()=>{
  it('preserves the user-approved numbered run, without inferring an individual number',()=>{
    const draft=initialPipeProductionDraft({_reference:{id:'reference'},production_count:125},{verifiedReferenceOnly:true});
    expect(draft).toEqual({classification:'limited',number:'',size:'125'});
    expect(pipeProductionPayload({...draft,number:'16'})).toEqual({production_classification:'limited',limited_run:true,one_of_a_kind:false,edition_number:16,edition_size:125});
    expect(pipeProductionPayload(draft).edition_number).toBeNull();
  });
  it('normalizes unique and explicitly standard production',()=>{
    expect(pipeProductionPayload({classification:'unique'})).toMatchObject({edition_number:1,edition_size:1,limited_run:true,one_of_a_kind:true});
    expect(pipeProductionPayload({classification:'standard',number:'16',size:'125'})).toMatchObject({production_classification:'standard',edition_number:null,edition_size:null,limited_run:false,one_of_a_kind:false});
  });
  it('does not assign a production type from AI fields, names or a missing reference',()=>{
    expect(pipeProductionPayload(initialPipeProductionDraft({name:'Limited Edition',production_classification:'limited',edition_size:125,production_count:125},{verifiedReferenceOnly:true}))).toEqual({});
    expect(pipeProductionPayload({classification:''})).toEqual({});
  });
  it('rejects invalid numbering and ambiguous production of one',()=>{
    for(const draft of [{classification:'limited',number:'126',size:'125'},{classification:'limited',number:'4',size:''},{classification:'limited',number:'1',size:'1'},{classification:'limited',number:'1.5',size:'9'}]){
      expect(()=>pipeProductionPayload(draft)).toThrow();
    }
  });
});
