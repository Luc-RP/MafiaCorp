import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {makeRecoveryHandler} from '../api/account-recovery.js';
import {hashPassword,checkPassword} from '../server/auth-core.js';

const fixture=async (t)=>{
 const pg=new PGlite();
 t.after(()=>pg.close());
 for(const path of ['001_accounts','007_email_recovery'])
   await pg.exec(await readFile(new URL('../database/'+path+'.sql',import.meta.url),'utf8'));
 const user=(await pg.query("INSERT INTO mc_accounts(name,codename,password_hash) VALUES('Teste','Hawkeye',$1) RETURNING *",[await hashPassword('Antiga-Forte-193!')])).rows[0];
 const mail=[],pending=[];
 const handler=makeRecoveryHandler({
   database:()=>({connect:async()=>({query:pg.query.bind(pg),release:async()=>{}})}),
   configured:()=>true,mailConfig:()=>({secret:'A1'.repeat(32)}),rateLimit:async()=>{},
   userFromRequest:async req=>req.headers.cookie==='test'?user:null,
   deliverCode:async msg=>{mail.push(msg);},defer:p=>pending.push(p)
 });
 async function call(action,body={},opt={}){
   const req={method:opt.method||'POST',query:{action},body,headers:{origin:opt.origin||'https://mafia.test',host:'mafia.test',cookie:opt.session?'test':''}};
   const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;}};
   await handler(req,res);await Promise.all(pending.splice(0));
   return res;
 }
 const email='ficticio@example.test';
 const latest=()=>mail.at(-1)?.code;
 const enroll=async()=>{
   assert.equal((await call('enroll',{email,password:'Antiga-Forte-193!'},{session:true})).code,200);
   assert.equal((await call('verify',{email,code:latest()},{session:true})).code,200);
 };
 return {pg,user,call,mail,email,latest,enroll};
};

test('e-mail é confirmado só com sessão, senha atual e código válido',async t=>{
 const {pg,call,mail,email,latest}=await fixture(t);
 assert.equal((await call('enroll',{email,password:'Antiga-Forte-193!'})).code,401);
 assert.equal((await call('enroll',{email,password:'Errada!'},{session:true})).code,403);
 assert.equal(mail.length,0);
 assert.equal((await call('enroll',{email,password:'Antiga-Forte-193!'},{session:true,origin:'https://other.test'})).code,403);
 assert.equal((await call('enroll',{email,password:'Antiga-Forte-193!'},{session:true})).code,200);
 assert.match(latest(),/^\d{8}$/);
 const stored=(await pg.query('SELECT code_mac FROM mc_email_challenges')).rows[0].code_mac;
 assert.equal(stored.length,64);
 assert.notEqual(stored,latest());
 assert.equal((await pg.query('SELECT * FROM mc_recovery_emails')).rows.length,0);
 assert.equal((await call('verify',{email,code:latest()},{session:true})).code,200);
 assert.equal((await call('verify',{email,code:latest()},{session:true})).code,400);
 assert.equal((await pg.query('SELECT email FROM mc_recovery_emails')).rows[0].email,email);
});
test('pedido é genérico, reenvio limita, senha troca e sessões são revogadas',async t=>{
 const {pg,user,call,mail,email,latest,enroll}=await fixture(t);
 await enroll();
 await pg.query("INSERT INTO mc_sessions (account_id,token_hash,password_revision,expires_at) VALUES($1,$2,1,now()+interval '1 day')",[user.id,'f'.repeat(64)]);
 const unknown=await call('request',{email:'outra@example.test'});
 assert.equal(mail.length,1);
 const known=await call('request',{email});
 assert.equal(known.code,unknown.code);
 assert.deepEqual(known.body,unknown.body);
 assert.equal(mail.length,2);
 await call('request',{email});
 assert.equal(mail.length,2);
 const code=latest();
 assert.equal((await call('reset',{email,code,password:'Hawkeye-Forte-195!'})).body.error,'WEAK_PASSWORD');
 assert.equal((await call('reset',{email,code,password:'Nova-Forte-195!'})).code,200);
 const a=(await pg.query('SELECT * FROM mc_accounts')).rows[0];
 assert.equal(a.password_revision,2);
 assert.equal(a.role,user.role);
 assert(await checkPassword('Nova-Forte-195!',a.password_hash));
 assert(!await checkPassword('Antiga-Forte-193!',a.password_hash));
 assert((await pg.query('SELECT revoked_at FROM mc_sessions')).rows[0].revoked_at);
 assert.equal((await call('reset',{email,code,password:'Outra-Forte-199!'})).code,400);
});
test('5 erros bloqueiam o código, e código vencido não funciona',async t=>{
 const {pg,call,email,latest,enroll}=await fixture(t);
 await enroll();
 await call('request',{email});
 const old=latest(),wrong=old==='00000000'?'00000001':'00000000';
 for(let i=0;i<5;i++)assert.equal((await call('reset',{email,code:wrong,password:'Nova-Forte-195!'})).code,400);
 assert.equal((await call('reset',{email,code:old,password:'Nova-Forte-195!'})).code,400);
 await pg.query("UPDATE mc_email_challenges SET created_at=now()-interval '65 seconds' WHERE purpose='reset'");
 await call('request',{email});
 await pg.query("UPDATE mc_email_challenges SET expires_at=now()-interval '1 second' WHERE purpose='reset'");
 assert.equal((await call('reset',{email,code:latest(),password:'Nova-Forte-195!'})).code,400);
});
test('sem configuração do remetente, a função fica desativada',async()=>{
 const handler=makeRecoveryHandler({mailConfig:()=>null,configured:()=>true});
 const res={setHeader(){},status(value){this.code=value;return this;},json(value){this.body=value;}};
 await handler({method:'GET',query:{action:'status'}},res);
 assert.deepEqual(res.body,{enabled:false});
});
