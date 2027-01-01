import {describe,it,expect,vi} from 'vitest';
vi.mock('@/lib/images/imageUploadService',()=>({uploadUserPhoto:vi.fn()}));
import {bulkAttachmentLimit,initialBulkPhotoSelection,uploadBulkPhotoAttachments,photosWithPrimary} from './bulkPhotoAttachments';
const files=['front','back','detail','stamp'].map(name=>new File(['test'],name+'.jpg',{type:'image/jpeg'}));
const url=name=>'https://storage.example.test/'+name;
describe('reviewed original bulk photo attachments',()=>{
  it.each(['blend','bottle','pipe','cigar','wine'])('selects only valid schema capacity for %s',kind=>{
    expect(initialBulkPhotoSelection(files,kind)).toEqual(files.slice(0,bulkAttachmentLimit(kind)));
  });
  it.each(['pipe','cigar','wine','blend','bottle'])('attaches original selected views plus canonical primary fields for %s',async kind=>{
    const chosen=files.slice(0,2),upload=vi.fn(async(file)=>({ok:true,fileUrl:url(file.name)})),verifyOwner=vi.fn();
    const patch=await uploadBulkPhotoAttachments(kind,chosen,{name:'Test',upload,verifyOwner});
    expect(patch.photos).toEqual(chosen.map(f=>url(f.name)));
    expect(upload.mock.calls.map(c=>c[0])).toEqual(chosen);
    expect(verifyOwner).toHaveBeenCalledTimes(3);
    if(kind==='blend')expect(patch).toMatchObject({logo:url('front.jpg'),photo:url('front.jpg')});
    if(kind==='bottle')expect(patch.photo).toBe(url('front.jpg'));
  });
  it('does not upload an unchecked group or save excessive views',async()=>{
    const upload=vi.fn();
    expect(await uploadBulkPhotoAttachments('pipe',[],{upload})).toEqual({});
    await expect(uploadBulkPhotoAttachments('bottle',files,{upload})).rejects.toThrow('Invalid photo selection');
    expect(upload).not.toHaveBeenCalled();
  });
  it('fails closed on partial upload and reuses successful original on retry',async()=>{
    const cache=new Map(),upload=vi.fn().mockResolvedValueOnce({ok:true,fileUrl:url('one')}).mockResolvedValueOnce({ok:false,error:'offline'}).mockResolvedValueOnce({ok:true,fileUrl:url('two')});
    await expect(uploadBulkPhotoAttachments('pipe',files.slice(0,2),{upload,cache})).rejects.toThrow('offline');
    expect(await uploadBulkPhotoAttachments('pipe',files.slice(0,2),{upload,cache})).toEqual({photos:[url('one'),url('two')]});
    expect(upload).toHaveBeenCalledTimes(3);
  });
  it('does not continue if owner changes or a returned URL is not secure',async()=>{
    const upload=vi.fn().mockResolvedValue({ok:true,fileUrl:url('valid')});
    const verifyOwner=vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(Error('Account changed'));
    await expect(uploadBulkPhotoAttachments('pipe',files.slice(0,2),{upload,verifyOwner})).rejects.toThrow('Account changed');
    expect(upload).toHaveBeenCalledTimes(1);
    await expect(uploadBulkPhotoAttachments('pipe',[files[0]],{upload:async()=>({ok:true,fileUrl:'blob:temporary'})})).rejects.toThrow('Invalid record photo URL');
  });
  it('keeps stored views when a primary changes within schema limits',()=>{
    expect(photosWithPrimary([url('a'),url('b')],url('a'),'bottle')).toEqual([url('a'),url('b')]);
    expect(photosWithPrimary([url('a'),url('b')],url('new'),'pipe')).toEqual([url('new'),url('a'),url('b')]);
    expect(photosWithPrimary(Array.from({length:7},(_,i)=>url(String(i))),url('new'),'wine')).toHaveLength(8);
  });
});
