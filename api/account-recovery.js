import {waitUntil} from '@vercel/functions';
import {createHmac,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import { audit,checkPassword,clearCookie,configured,database,hashPassword,jsonBody,passwordPolicy,rateLimit,respond,serverError,userFromRequest,verifyOrigin } from '../server/auth-core.js';
import {deliverCode,mailConfig} from '../server/recovery-email.js';

const EMAIL=/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/;
const CODE=/^[0-9]{8}$/;
const GENERIC={ok:true};
const INVALID={error:'INVALID_OR_EXPIRED_CODE'};
function normalizeEmail(value){
  if(typeof value!=='string')return '';
  const email=value.trim().toLowerCase();
  return email.length<=254 && EMAIL.test(email) && !email.includes('..') ? email : '';
}
function mac(secret,accountId,purpose,nonce,code){
  return createHmac('sha256',Buffer.from(secret,'hex')).update([accountId,purpose,nonce,code].join(':')).digest('hex');
}
async function transaction(db,fn){
  const client=await db.connect();
  try{
    await client.query('BEGIN');
    const result=await fn(client);
    await client.query('COMMIT');
    return result;
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    throw error;
  }finally{await client.release().catch(()=>{});}
}
async function forEmail(client,email){
  const r=await client.query(`SELECT a.id,a.codename,a.password_revision FROM public.mc_recovery_emails e
    JOIN public.mc_accounts a ON a.id=e.account_id WHERE e.email=$1 AND a.is_active FOR UPDATE OF a`,[email]);
  return r.rows[0];
}
async function bySession(client,user){
  if(!user)return null;
  const r=await client.query(`SELECT id,codename,password_hash,password_revision FROM public.mc_accounts
    WHERE id=$1 AND is_active AND password_revision=$2 FOR UPDATE`,[user.id,user.password_revision]);
  return r.rows[0];
}
async function issue(client,account,purpose,email,secret){
  if(!account)return null;
  const code=String(randomInt(0,100000000)).padStart(8,'0'),nonce=randomUUID();
  const row=await client.query(`INSERT INTO public.mc_email_challenges
    (account_id,purpose,email,nonce,code_mac,password_revision,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,now()+interval '10 minutes')
    ON CONFLICT(account_id,purpose) DO UPDATE SET email=EXCLUDED.email,nonce=EXCLUDED.nonce,
      code_mac=EXCLUDED.code_mac,password_revision=EXCLUDED.password_revision,created_at=now(),
      expires_at=EXCLUDED.expires_at,attempts=0,consumed_at=NULL
    WHERE mc_email_challenges.created_at <= now()-interval '60 seconds'
    RETURNING nonce`,[account.id,purpose,email,nonce,mac(secret,account.id,purpose,nonce,code),account.password_revision]);
  return row.rowCount ? {email,code,purpose} : null;
}
async function consume(client,account,purpose,email,code,secret,canConsume){
  if(!account)return false;
  const r=await client.query(`SELECT nonce,code_mac FROM public.mc_email_challenges WHERE account_id=$1 AND purpose=$2
    AND email=$3 AND password_revision=$4 AND consumed_at IS NULL AND expires_at>now() AND attempts<5 FOR UPDATE`,
    [account.id,purpose,email,account.password_revision]);
  const row=r.rows[0];
  if(!row)return false;
  const match=timingSafeEqual(Buffer.from(row.code_mac,'hex'),Buffer.from(mac(secret,account.id,purpose,row.nonce,code),'hex'));
  if(match&&!canConsume)return true;
  await client.query(`UPDATE public.mc_email_challenges SET attempts=attempts+1,
    consumed_at=CASE WHEN $3 THEN now() ELSE consumed_at END WHERE account_id=$1 AND purpose=$2`,[account.id,purpose,match]);
  return match;
}

export function makeRecoveryHandler(deps={}){
 const getDb=deps.database||database, getConfig=deps.mailConfig||mailConfig, mail=deps.deliverCode||deliverCode;
 const isConfigured=deps.configured||configured, limit=deps.rateLimit||rateLimit;
 const session=deps.userFromRequest||userFromRequest;
 const defer=deps.defer||waitUntil;
 return async function handler(req,res){
  const action=String(req.query?.action||'');
  if(action==='status'&&req.method==='GET')return respond(res,200,{enabled:Boolean(getConfig()&&isConfigured())});
  if(req.method!=='POST'){res.setHeader('Allow','POST');return respond(res,405,{error:'METHOD_NOT_ALLOWED'});}
  if(!verifyOrigin(req))return respond(res,403,{error:'INVALID_ORIGIN'});
  const config=getConfig();
  if(!config||!isConfigured())return respond(res,503,{error:'RECOVERY_DISABLED'});
  if(!['request','reset','enroll','verify'].includes(action))return respond(res,404,{error:'ACTION_NOT_FOUND'});
  try{
    const body=jsonBody(req),email=normalizeEmail(body.email);
    if(!email)return respond(res,400,{error:'INVALID_EMAIL'});
    await limit(req,'email_'+action,action==='reset'?16:8);
    const db=getDb(),enroll=action==='enroll'||action==='verify';
    const user=enroll?await session(req,db):null;
    if(enroll&&!user)return respond(res,401,{error:'UNAUTHENTICATED'});
    if(action==='request'||action==='enroll'){
      if(enroll&&(typeof body.password!=='string'||!body.password||body.password.length>128))
        return respond(res,403,{error:'INVALID_CREDENTIALS'});
      const message=await transaction(db,async client=>{
        const account=enroll?await bySession(client,user):await forEmail(client,email);
        if(enroll&&(!account||!await checkPassword(body.password,account.password_hash)))
          throw Object.assign(Error('INVALID_CREDENTIALS'),{status:403});
        return issue(client,account,enroll?'enroll':'reset',email,config.secret);
      });
      if(!enroll){
        // Same response regardless of account presence. SMTP latency is not visible to callers.
        if(message)defer(Promise.resolve().then(()=>mail(message,config)).catch(error=>{
          console.error('MafiaCorp recovery mail failed',error?.code||error?.name||'unknown');
        }));
        return respond(res,200,GENERIC);
      }
      if(message){
        try{await mail(message,config);}
        catch(error){
          // Do not log links, recipient, code or provider response text.
          console.error('MafiaCorp recovery mail failed',error?.code||error?.name||'unknown');
          return respond(res,503,{error:'MAIL_UNAVAILABLE'});
        }
      }
      return respond(res,200,GENERIC);
    }
    if(typeof body.code!=='string'||!CODE.test(body.code))return respond(res,400,INVALID);
    if(action==='reset'&&!passwordPolicy(body.password))return respond(res,400,{error:'WEAK_PASSWORD'});
    const result=await transaction(db,async client=>{
      const account=enroll?await bySession(client,user):await forEmail(client,email);
      const purpose=enroll?'enroll':'reset';
      const allowed=enroll||(account&&passwordPolicy(body.password,account.codename));
      if(!await consume(client,account,purpose,email,body.code,config.secret,allowed))return 'invalid';
      if(!allowed)return 'weak';
      if(enroll){
        await client.query(`INSERT INTO public.mc_recovery_emails(account_id,email) VALUES($1,$2)
          ON CONFLICT(account_id) DO UPDATE SET email=EXCLUDED.email,verified_at=now()`,[account.id,email]);
        await client.query("DELETE FROM public.mc_email_challenges WHERE account_id=$1 AND purpose='reset'",[account.id]);
        await audit(account,account,'RECOVERY_EMAIL_VERIFIED',client);
      }else{
        const hash=await hashPassword(body.password);
        await client.query(`UPDATE public.mc_accounts SET password_hash=$2,password_revision=password_revision+1,
          failed_signins=0,locked_until=NULL,updated_at=now() WHERE id=$1`,[account.id,hash]);
        await client.query('UPDATE public.mc_sessions SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL',[account.id]);
        await audit(account,account,'PASSWORD_RESET_EMAIL',client);
      }
      return 'ok';
    });
    if(result==='invalid')return respond(res,400,INVALID);
    if(result==='weak')return respond(res,400,{error:'WEAK_PASSWORD'});
    if(!enroll)clearCookie(res);
    return respond(res,200,GENERIC);
  }catch(error){
    if(error?.code==='23505')return respond(res,409,{error:'EMAIL_UNAVAILABLE'});
    return serverError(res,error);
  }
 };
}
export default makeRecoveryHandler();
