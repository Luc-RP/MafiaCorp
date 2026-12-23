/* ORG 4 Corp — catálogo visual central, protegido pela sessão. */
import {randomUUID} from 'node:crypto';
import {database,configured,respond,verifyOrigin,userFromRequest,rateLimit,audit,serverError} from '../server/auth-core.js';
import {ADMINS} from '../server/org-roles.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const kinds=new Set(['traje','veiculo']);
const MAX_IMAGE=300000,MAX_BODY=900000;
let ready;
function canEdit(actor){return Boolean(actor?.is_system_admin||ADMINS.has(actor?.org_role));}
function bad(code,status=400){throw Object.assign(new Error(code),{status});}
function ensure(db){
 if(!ready){
  ready=(async()=>{
   const client=await db.connect();
   try{
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('org4corp-identity-schema-v1'))");
    await client.query("CREATE TABLE IF NOT EXISTS public.mc_org_identity (id uuid PRIMARY KEY,kind varchar(12) NOT NULL CHECK (kind IN ('traje','veiculo')),name varchar(120) NOT NULL,description varchar(1000) NOT NULL DEFAULT '',code text NOT NULL DEFAULT '',colors text NOT NULL DEFAULT '',image1 bytea,image2 bytea,archived boolean NOT NULL DEFAULT false,created_by uuid REFERENCES public.mc_accounts(id) ON DELETE SET NULL,updated_by uuid REFERENCES public.mc_accounts(id) ON DELETE SET NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),CHECK (length(code)<=5000),CHECK (length(colors)<=1000),CHECK (image1 IS NULL OR octet_length(image1)<=300000),CHECK (image2 IS NULL OR octet_length(image2)<=300000))");
    await client.query('COMMIT');
   }catch(err){try{await client.query('ROLLBACK')}catch{};throw err;}
   finally{await client.release();}
  })().catch(err=>{ready=null;throw err;});
 }
 return ready;
}
function body(req){
 if(Number(req.headers['content-length']||0)>MAX_BODY)bad('IMAGE_TOO_LARGE',413);
 let obj;try{obj=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{bad('INVALID_BODY');}
 if(!obj||typeof obj!=='object'||Array.isArray(obj))bad('INVALID_BODY');
 if(JSON.stringify(obj).length>MAX_BODY)bad('IMAGE_TOO_LARGE',413);
 return obj;
}
function field(value,max,required=false){
 if(typeof value!=='string')bad('INVALID_FIELDS');
 const v=value.trim();if(v.length>max||(required&&!v))bad('INVALID_FIELDS');return v;
}
function image(value){
 if(value===undefined)return undefined;if(value===null)return null;
 if(typeof value!=='string'||value.length>MAX_IMAGE*4/3+40||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value))bad('INVALID_IMAGE');
 const b=Buffer.from(value.slice('data:image/jpeg;base64,'.length),'base64');
 if(b.length<4||b.length>MAX_IMAGE||b[0]!==255||b[1]!==216||b[2]!==255||b[b.length-2]!==255||b[b.length-1]!==217)bad('INVALID_IMAGE');
 return b;
}
function fields(b){
 if(!kinds.has(b.kind))bad('INVALID_FIELDS');
 return {kind:b.kind,name:field(b.name,120,true),description:field(b.description||'',1000),code:field(b.code||'',5000),colors:field(b.colors||'',1000),image1:image(b.image1),image2:image(b.image2)};
}
function item(r){return {id:r.id,kind:r.kind,name:r.name,description:r.description,code:r.code,colors:r.colors,hasImage1:r.has_image1,hasImage2:r.has_image2,updatedAt:r.updated_at};}
const projection='id,kind,name,description,code,colors,(image1 IS NOT NULL) AS has_image1,(image2 IS NOT NULL) AS has_image2,updated_at';

export default async function handler(req,res){
 if(!configured())return respond(res,503,{error:'AUTH_NOT_CONFIGURED'});
 if(!['GET','POST','PATCH'].includes(req.method))return respond(res,405,{error:'METHOD_NOT_ALLOWED'});
 if(!verifyOrigin(req))return respond(res,403,{error:'INVALID_ORIGIN'});
 try{
  const actor=await userFromRequest(req);
  if(!actor)return respond(res,401,{error:'UNAUTHENTICATED'});
  if(req.method!=='GET'&&!canEdit(actor))return respond(res,403,{error:'FORBIDDEN'});
  const db=database();await ensure(db);
  if(req.method==='GET'){
   if(req.query?.image!==undefined){
    const id=String(req.query?.id||''),slot=String(req.query.image);
    if(!UUID.test(id)||!['1','2'].includes(slot))return respond(res,400,{error:'INVALID_ID'});
    const result=await db.query('SELECT '+(slot==='1'?'image1':'image2')+' AS bytes FROM public.mc_org_identity WHERE id=$1 AND archived=false',[id]);
    const bytes=result.rows[0]?.bytes;
    if(!bytes)return respond(res,404,{error:'IMAGE_NOT_FOUND'});
    res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','image/jpeg');res.setHeader('X-Content-Type-Options','nosniff');
    return res.status(200).send(bytes);
   }
   const result=await db.query('SELECT '+projection+' FROM public.mc_org_identity WHERE archived=false ORDER BY kind,created_at DESC LIMIT 250');
   return respond(res,200,{items:result.rows.map(item),canEdit:canEdit(actor)});
  }
  await rateLimit(req,'identity_write',60);
  const b=body(req);
  if(req.method==='PATCH'&&!UUID.test(String(b.id||'')))return respond(res,400,{error:'INVALID_ID'});
  const client=await db.connect();
  try{
   await client.query('BEGIN');
   let result,event;
   if(req.method==='POST'){
    const f=fields(b);
    result=await client.query('INSERT INTO public.mc_org_identity (id,kind,name,description,code,colors,image1,image2,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) RETURNING '+projection,[randomUUID(),f.kind,f.name,f.description,f.code,f.colors,f.image1??null,f.image2??null,actor.id]);event='IDENTITY_CREATED';
   }else if(b.action==='archive'){
    result=await client.query('UPDATE public.mc_org_identity SET archived=true,updated_by=$2,updated_at=now() WHERE id=$1 AND archived=false RETURNING '+projection,[b.id,actor.id]);event='IDENTITY_ARCHIVED';
   }else{
    const f=fields(b);
    result=await client.query('UPDATE public.mc_org_identity SET kind=$2,name=$3,description=$4,code=$5,colors=$6,image1=CASE WHEN $7::boolean THEN $8::bytea ELSE image1 END,image2=CASE WHEN $9::boolean THEN $10::bytea ELSE image2 END,updated_by=$11,updated_at=now() WHERE id=$1 AND archived=false RETURNING '+projection,[b.id,f.kind,f.name,f.description,f.code,f.colors,f.image1!==undefined,f.image1??null,f.image2!==undefined,f.image2??null,actor.id]);event='IDENTITY_UPDATED';
   }
   if(!result.rows.length){await client.query('ROLLBACK');return respond(res,404,{error:'NOT_FOUND'});}
   await audit(actor,null,event,client);
   await client.query('COMMIT');return respond(res,req.method==='POST'?201:200,{item:item(result.rows[0])});
  }catch(err){try{await client.query('ROLLBACK')}catch{};throw err;}
  finally{await client.release();}
 }catch(err){if(err.status&&err.status>=400&&err.status<500)return respond(res,err.status,{error:err.message});serverError(res,err);}
}
