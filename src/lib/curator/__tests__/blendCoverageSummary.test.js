import {describe,it,expect} from 'vitest';
import {summarizeBlendCoverage} from '../blendCoverageSummary';
describe('plain-language collection summaries',()=>{
 it('explains current and proposed state without dumping technical notes or treating proposals as saved',()=>{
   const tables=[{id:'every-blend',rows:[{name:'A',score:9,topFive:2},{name:'B',score:7,topFive:0,bestPipe:'Pipe B'}]},{id:'underrepresented-blends',rows:[{name:'B',score:7,bestPipe:'Pipe B'}]},{id:'coverage-scenarios',rows:[{name:'Pipe B',from:'A',to:'B',gain:1,gained:'B',verificationEligible:true,evidence:'LONG TECHNICAL NOTES'}]}];
   const text=summarizeBlendCoverage({tables},'coverage');
   expect(text).toContain('1 of 2 evaluated blend records');expect(text).toContain('change A to B');expect(text).toContain('verify them before approving');expect(text).toContain('Nothing has been changed');expect(text).not.toContain('LONG TECHNICAL NOTES');expect(text).not.toContain('| Blend');
   expect(summarizeBlendCoverage({tables},'coverage',{showEveryBlend:true})).toContain('| Blend');
 });
});
