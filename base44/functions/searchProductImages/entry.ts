import { createClientFromRequest } from 'npm:@base44/sdk@0.8.21';
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.email) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const query = String(body.query || '').trim().slice(0, 300);
    if (!query) return Response.json({ error: 'Query required' }, { status: 400 });
    const recordType = String(body.recordType || 'bottle').trim().toLowerCase();
    const limit = Math.min(Math.max(Number(body.limit) || 12, 1), 24);
    const result = await base44.functions.invoke('searchRecordImages', { query, recordType });
    const images = [...new Set((result?.data?.results || []).map(r => r.url).filter(url => typeof url === 'string' && url.startsWith('https://')))].slice(0, limit);
    return Response.json({ images, count: images.length, source: 'record_image_search' });
  } catch (error) {
    return Response.json({ error: 'Product-specific image search unavailable', images: [], count: 0 }, { status: 503 });
  }
});
