/* Recuperação emergencial e de uso único do proprietário MafiaCorp.
 * Sem segredo no repositório e sem alterar cargo/histórico de contas.
 */
import {createHash,timingSafeEqual} from 'node:crypto';
import {configured,database,respond,verifyOrigin,jsonBody,passwordPolicy,
  hashPassword,rateLimit,audit,serverError} from '../server/auth-core.js';
import {inTransaction} from '../server/event-outbox.js';
const TOKEN=/^[A-Za-z0-9_-]{43}$/;

export default async function handler(req,res){
  if(req.method!=='POST')return respond(res,405,{error:'METHOD_NOT_ALLOWED'});
  if(!verifyOrigin(req))return respond(res,403,{error:'INVALID_ORIGIN'});
  if(!configured())return respond(res,503,{error:'SERVICE_UNAVAILABLE'});
  const expected=String(process.env.MC_OWNER_RECOVERY_SHA256||'');
  const expires=Date.parse(String(process.env.MC_OWNER_RECOVERY_EXPIRES_AT||''));
  if(!/^[a-f0-9]{64}$/.test(expected)||!Number.isFinite(expires)||Date.now()>expires)
    return respond(res,410,{error:'RECOVERY_UNAVAILABLE'});
  try{
    const body=jsonBody(req);
    const token=String(body.token||''),password=body.password;
    if(!TOKEN.test(token))return respond(res,403,{error:'INVALID_RECOVERY_CODE'});
    const got=createHash('sha256').update(token,'utf8').digest();
    if(!timingSafeEqual(got,Buffer.from(expected,'hex')))return respond(res,403,{error:'INVALID_RECOVERY_CODE'});
    if(!passwordPolicy(password,'Luc'))return respond(res,400,{error:'WEAK_PASSWORD'});

    // Token válido: limitar tentativas de operação no PostgreSQL.
    await rateLimit(req,'owner_recovery',5);
    const passwordHash=await hashPassword(password);
    const db=database();
    await db.query(`CREATE TABLE IF NOT EXISTS public.mc_owner_recovery_used(
      token_sha256 char(64) PRIMARY KEY,
      used_at timestamptz NOT NULL DEFAULT now()
    )`);
    const changed=await inTransaction(db,async client=>{
      const marker=await client.query(
        'INSERT INTO public.mc_owner_recovery_used(token_sha256) VALUES($1) ON CONFLICT DO NOTHING RETURNING token_sha256',
        [expected]
      );
      if(!marker.rows.length)return false;
      const update=await client.query(
        `UPDATE public.mc_accounts
         SET password_hash=$1,password_revision=password_revision+1,
             failed_signins=0,locked_until=NULL,updated_at=now()
         WHERE codename_normalized='luc' AND is_system_admin=true AND is_active=true
         RETURNING id,codename`,[passwordHash]
      );
      if(update.rows.length!==1)throw Object.assign(new Error('OWNER_ACCOUNT_NOT_FOUND'),{status:404});
      const account=update.rows[0];
      await client.query('UPDATE public.mc_sessions SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL',[account.id]);
      await audit(account,account,'OWNER_PASSWORD_RECOVERED',client);
      return true;
    });
    if(!changed)return respond(res,409,{error:'RECOVERY_ALREADY_USED'});
    return respond(res,200,{ok:true,message:'Senha alterada. Entre novamente com seu codinome Luc.'});
  }catch(error){serverError(res,error);}
}
