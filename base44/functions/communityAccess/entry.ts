import { createClientFromRequest } from "npm:@base44/sdk@0.8.6";
import { communityPostOwner, safeCommunityName, isCommunityPostVisible } from "../../shared/communityPostView.ts";
const sharedModules = (p:any) => Array.isArray(p.shared_modules) ? p.shared_modules : ["pipekeeper","tobacco","whiskeykeeper","cigarkeeper","winekeeper"];
const canView = (p:any, viewer:string, owner:string, links:any[]) => viewer===owner || (p.profile_visibility === "public" || (!["public","private"].includes(p.profile_visibility) && p.is_public===true)) || links.some(l=>l.status==="accepted" && ((norm(l.requester_email)===viewer && norm(l.recipient_email)===owner)||(norm(l.recipient_email)===viewer && norm(l.requester_email)===owner)));

const norm = (v: unknown) => String(v || "").trim().toLowerCase();
const rows = (v: any) => Array.isArray(v) ? v : v?.items || [];
const pick = (record: any, keys: string[]) => Object.fromEntries(keys.filter(k => record[k] !== undefined).map(k => [k, record[k]]));
const profileFields = ["id","user_email","display_name","avatar_url","profile_visibility","is_public","messaging_permission","enable_messaging","friend_requests_enabled","pipekeeper_enabled","last_seen","updated_date"];
const modules: Record<string, {entity:string; module:string; fields:string[]; sort?:string; limit?:number}> = {
  pipes: {entity:"Pipe",module:"pipekeeper",fields:["id","name","maker","shape","photos"]},
  blends: {entity:"TobaccoBlend",module:"tobacco",fields:["id","name","manufacturer","blend_type","strength","logo","photo"]},
  bottles: {entity:"Bottle",module:"whiskeykeeper",fields:["id","name","distillery","type","region","age_years","abv","photo","rating","tasting_notes"]},
  logs: {entity:"SmokingLog",module:"pipekeeper",fields:["id","pipe_name","blend_name","date","bowls_smoked","bowls_used"],sort:"-date",limit:20},
  tastingLogs: {entity:"TastingLog",module:"whiskeykeeper",fields:["id","bottle_name","tasting_date","rating"],sort:"-tasting_date",limit:20},
};
function json(status:number, data:unknown) { return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}}); }
Deno.serve(async (req:Request) => {
  try {
    const client = createClientFromRequest(req);
    const me = await client.auth.me().catch(()=>null);
    if (!me?.email) return json(401,{error:"unauthorized"});
    const viewer = norm(me.email), body = await req.json().catch(()=>({}));
    let owner = norm(body.email);
    const srv = client.asServiceRole.entities;
    const getProfile = async (email:string) => rows(await srv.UserProfile.filter({user_email:email},"-updated_date",1))[0];
    if (body.action === "respond") {
      if (typeof body.id !== "string" || !["accepted","declined"].includes(body.status)) return json(400,{error:"invalid_request"});
      const link = await srv.Friendship.get(body.id).catch(()=>null);
      if (!link || norm(link.recipient_email)!==viewer || link.status!=="pending") return json(403,{error:"forbidden"});
      const target = await getProfile(norm(link.requester_email));
      const self = await getProfile(viewer);
      if (!target || !self || (target.blocked_users||[]).map(norm).includes(viewer) || (self.blocked_users||[]).map(norm).includes(norm(link.requester_email))) return json(403,{error:"forbidden"});
      return json(200,{ok:true,record:await srv.Friendship.update(link.id,{status:body.status})});
    }
    let postRecord: any = null;
    if ((body.action === "comments" || body.action === "comment") && body.entityType === "post") {
      if (typeof body.entityId !== "string" || !body.entityId || body.entityId.length > 128) return json(400,{error:"invalid_request"});
      postRecord = await srv.CommunityPost.get(body.entityId).catch(()=>null);
      owner = communityPostOwner(postRecord);
      if (!postRecord || !owner) return json(404,{error:"not_found"});
    }
    if (!owner || owner.length>254 || !owner.includes("@")) return json(400,{error:"invalid_request"});
    const profile = await getProfile(owner), self = await getProfile(viewer);
    if (!profile) return json(404,{error:"not_found"});
    if ((profile.blocked_users||[]).map(norm).includes(viewer) || (self?.blocked_users||[]).map(norm).includes(owner)) return json(404,{error:"not_found"});
    const [sent,received] = await Promise.all([
      srv.Friendship.filter({requester_email:viewer,recipient_email:owner}),
      srv.Friendship.filter({requester_email:owner,recipient_email:viewer})
    ]);
    const links = [...rows(sent),...rows(received)];
    if (body.action==="request") {
      if (viewer===owner || profile.friend_requests_enabled===false) return json(403,{error:"forbidden"});
      const existing = links.find((l:any)=>["pending","accepted"].includes(l.status));
      if(existing) return json(200,{ok:true,record:existing});
      return json(200,{ok:true,record:await srv.Friendship.create({requester_email:viewer,recipient_email:owner,status:"pending"})});
    }
    const allowed = canView(profile,viewer,owner,links);
    if (body.action === "comments" || body.action === "comment") {
      const types:Record<string,{entity:string;module:string}> = {pipe:{entity:"Pipe",module:"pipekeeper"},blend:{entity:"TobaccoBlend",module:"tobacco"},log:{entity:"SmokingLog",module:"pipekeeper"},post:{entity:"CommunityPost",module:""}};
      const type=body.entityType;
      if(typeof type!=="string" || !Object.hasOwn(types,type) || typeof body.entityId!=="string") return json(400,{error:"invalid_request"});
      const spec=types[type];
      const record=type==="post" ? postRecord : await srv[spec.entity].get(body.entityId).catch(()=>null);
      if(!record || norm(record.created_by)!==owner) return json(404,{error:"not_found"});
      if(type==="post" ? !isCommunityPostVisible(record,me,self,profile) : (!allowed || !sharedModules(profile).includes(spec.module))) return json(403,{error:"forbidden"});
      if(body.action==="comments") {
        const comments=rows(await srv.Comment.filter({entity_type:type,entity_id:body.entityId,entity_owner_email:owner,is_hidden:false},"-created_date",200));
        return json(200,{records:comments.map((r:any)=>({...pick(r,["id","content","created_date"]),commenter_name:safeCommunityName(r.commenter_name),is_mine:norm(r.commenter_email)===viewer}))});
      }
      if(profile.allow_comments===false || viewer===owner || typeof body.content!=="string" || !body.content.trim() || body.content.length>5000) return json(403,{error:"forbidden"});
      const comment=await srv.Comment.create({entity_type:type,entity_id:body.entityId,entity_owner_email:owner,commenter_email:viewer,commenter_name:self?.display_name||"Collector",content:body.content.trim(),is_hidden:false});
      return json(200,{ok:true,id:comment.id});
    }
    if(body.action==="profile") {
      const publicProfile = pick(profile,profileFields);
      if(allowed) {
        Object.assign(publicProfile,pick(profile,["bio","shared_modules","allow_comments","privacy_hide_values","privacy_hide_inventory","privacy_hide_collection_counts","show_location"]));
        if(profile.show_location===true) Object.assign(publicProfile,pick(profile,["city","state_province","country"]));
      }
      return json(200,{profile:publicProfile,allowed});
    }
    if(body.action!=="collection" || typeof body.kind!=="string" || !Object.hasOwn(modules,body.kind)) return json(400,{error:"invalid_request"});
    const spec=modules[body.kind];
    if(!allowed || !sharedModules(profile).includes(spec.module)) return json(403,{error:"forbidden"});
    const result = rows(await srv[spec.entity].filter({created_by:owner},spec.sort||"-created_date",spec.limit||200));
    const fields=[...spec.fields];
    if(!profile.privacy_hide_values && body.kind==="pipes") fields.push("estimated_value");
    if(!profile.privacy_hide_values && body.kind==="bottles") fields.push("estimated_value");
    if(!profile.privacy_hide_inventory && body.kind==="blends") fields.push("tin_total_quantity_oz","bulk_total_quantity_oz");
    return json(200,{records:result.filter((r:any)=>norm(r.created_by)===owner).map((r:any)=>pick(r,fields))});
  } catch { return json(500,{error:"community_unavailable"}); }
});
