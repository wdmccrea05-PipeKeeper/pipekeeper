// Retired automatic enrichment endpoint. Old clients fail closed instead of
// spending credits or writing inferred product/personal data without review.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.email || !user?.id) return Response.json({error:'Unauthorized'}, {status:401});
    return Response.json({error:'Catalog review required. Refresh CollectionKeeper and use Catalog data check or Enrich.',code:'CATALOG_REVIEW_REQUIRED',review_required:true}, {status:409});
  } catch {
    return Response.json({error:'Unable to authenticate'}, {status:401});
  }
});
