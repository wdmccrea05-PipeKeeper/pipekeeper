import { beforeEach, describe, expect, it, vi } from 'vitest';
import { identifyByImageUrls, identifyByImage, uploadIdentifyImages, validateIdentifyImages } from '@/components/identify/imageLookup';

const { upload, sign, invoke } = vi.hoisted(() => ({ upload: vi.fn(), sign: vi.fn(), invoke: vi.fn() }));
vi.mock('@/lib/integrationTelemetry', () => ({
  trackedUploadPrivateFile: upload, trackedCreateSignedUrl: sign, trackedInvokeLLM: invoke,
}));
const image = new File(['img'], 'item.jpg', { type:'image/jpeg' });
const url = 'https://images.example.com/signed-photo?secret=temporary';
beforeEach(() => {
  vi.resetAllMocks();
  upload.mockResolvedValue({ file_uri:'private://test' });
  sign.mockResolvedValue({ signed_url:url });
  invoke.mockResolvedValue({ confidence:'high', candidates: [{ producer:'Producer', name:'Wine Name', vintage:2020, varietal:'Merlot' }] });
});

describe('safe single-item photo identification', () => {
  it('uses the wine prompt, schema, visible vintage, and no second or internet request', async () => {
    const result = await identifyByImageUrls([url], 'wine');
    expect(invoke).toHaveBeenCalledTimes(1);
    const [call] = invoke.mock.calls[0];
    expect(call.prompt).toMatch(/wine bottle/);
    expect(call.response_json_schema.properties).toHaveProperty('producer');
    expect(call.response_json_schema.properties).toHaveProperty('vintage');
    expect(call.response_json_schema.properties).not.toHaveProperty('distillery');
    expect(call.add_context_from_internet).toBe(false);
    expect(result.selected).toBeNull();
    expect(result.candidates[0].photoReviewPayload).toMatchObject({name:'Wine Name',producer:'Producer',vintage:2020,varietal:'Merlot'});
    expect(result.candidates[0].photoReviewPayload.description).toContain('Photo-based draft');
    expect(JSON.stringify(result)).not.toContain(url);
  });
  it('uploads privately then signs for vision; does not put a URL in the review payload', async () => {
    const result = await identifyByImage([image], 'wine');
    expect(upload).toHaveBeenCalledWith({file:image}, expect.any(Object));
    expect(sign).toHaveBeenCalledWith({file_uri:'private://test',expires_in:600}, expect.any(Object));
    expect(invoke.mock.calls[0][0].file_urls).toEqual([url]);
    expect(JSON.stringify(result)).not.toContain('temporary');
  });
  it('blocks too many photos, total-size overflow, invalid type, unsupported kind and insecure URLs before integrations', async () => {
    const file = { type:'image/jpeg', size: 9*1024*1024 };
    expect(() => validateIdentifyImages([file,file,file])).toThrow(/24 MB/);
    await expect(uploadIdentifyImages(Array(5).fill(image))).rejects.toMatchObject({code:'TOO_MANY_IMAGES'});
    await expect(uploadIdentifyImages([{type:'application/pdf',size:100}])).rejects.toMatchObject({code:'UNSUPPORTED_FILE_TYPE'});
    await expect(identifyByImage([image],'unknown')).rejects.toMatchObject({code:'UNSUPPORTED_ITEM_TYPE'});
    await expect(identifyByImageUrls(['http://example.com/a'],'pipe')).rejects.toMatchObject({code:'INVALID_IMAGE_URL'});
    expect(upload).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('does not continue to vision when private upload fails or cancellation occurs', async () => {
    upload.mockRejectedValueOnce(new Error('upload error'));
    await expect(identifyByImage([image], 'wine')).rejects.toMatchObject({code:'UPLOAD_FAILED'});
    const controller = new AbortController();
    controller.abort();
    await expect(identifyByImage([image], 'wine', {signal:controller.signal})).rejects.toMatchObject({code:'CANCELLED'});
    expect(sign).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
  it('rejects multiple physical items instead of interpreting them as alternate matches', async () => {
    invoke.mockResolvedValueOnce({multiple_items:true,candidates:[{producer:'A',name:'A'}]});
    const result = await identifyByImageUrls([url],'wine');
    expect(result.multipleItems).toBe(true);
    expect(result.candidates).toEqual([]);
    expect(result.selected).toBeNull();
  });
  it('retains visible evidence and excludes unsafe classifications, prices, images, and arbitrary fields', async () => {
    invoke.mockResolvedValueOnce({confidence:'high',candidates:[{
      identified_maker:'Maker',model_or_series:'Model 320',shape:'Author',stem_material:'Methacrylate',bend:'Half Bent',
      condition:'Mint',estimated_value:300,purchase_price:250,photos:[url],evidence_used:['Stamped Maker 320'],
      uncertain_fields:['stem material'],fake:'bad',
    }]});
    const result = await identifyByImageUrls([url],'pipe');
    const draft=result.candidates[0].photoReviewPayload;
    expect(draft).toMatchObject({name:'Maker Model 320',maker:'Maker',shape:'Author'});
    expect(draft).not.toHaveProperty('stem_material');
    expect(draft).not.toHaveProperty('condition');
    expect(draft).not.toHaveProperty('purchase_price');
    expect(draft).not.toHaveProperty('estimated_value');
    expect(draft).not.toHaveProperty('photos');
    expect(draft.description).toContain('Methacrylate');
    expect(draft.description).toContain('Stamped Maker 320');
    expect(result.candidates[0].valuationSeed).toEqual({});
  });
  it.each([
    ['blend',{manufacturer:'Maker',name:'Blend',cut:'Flake'},'manufacturer'],
    ['bottle',{distillery:'Distillery',name:'Expression',abv:45},'distillery'],
    ['cigar',{brand:'Brand',name:'Line',vitola:'Robusto'},'brand'],
  ])('creates review-only %s payload without fabricated bottle size',async (kind,raw,key)=>{
    invoke.mockResolvedValueOnce({confidence:'high',candidates:[raw]});
    const result=await identifyByImageUrls([url],kind);
    expect(result.candidates[0].photoReviewPayload[key]).toBe(raw[key]);
    expect(result.candidates[0].photoReviewPayload).not.toHaveProperty('bottle_size');
    expect(result.selected).toBeNull();
  });
  it('keeps low-confidence suggestions to identity and evidence', async () => {
    invoke.mockResolvedValueOnce({confidence:'low',candidates:[{producer:'Producer',name:'Wine',vintage:2022,evidence_used:['Label partly visible']}]});
    const result=await identifyByImageUrls([url],'wine');
    expect(result.candidates[0].photoReviewPayload).not.toHaveProperty('vintage');
    expect(result.candidates[0].photoReviewPayload.description).toMatch(/uncertain/);
  });
});
