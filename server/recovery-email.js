import nodemailer from 'nodemailer';

function options(){
  if(process.env.MC_RECOVERY_ENABLED!=='true')return null;
  const user=process.env.MC_SMTP_USER?.trim();
  const pass=process.env.MC_SMTP_APP_PASSWORD?.replace(/\s/g,'');
  const secret=process.env.MC_RECOVERY_CODE_SECRET?.trim();
  return user && pass && secret && /^[a-f0-9]{64}$/i.test(secret) ? {user,pass,secret} : null;
}
export function mailConfig(){return options();}
export async function deliverCode({email,code,purpose},config=options()){
  if(!config)throw Error('RECOVERY_DISABLED');
  const transport=nodemailer.createTransport({
    host:'smtp.gmail.com',port:465,secure:true,
    auth:{user:config.user,pass:config.pass},
    connectionTimeout:5000,greetingTimeout:5000,socketTimeout:7000
  });
  const action=purpose==='enroll'?'confirmar seu e-mail':'redefinir sua senha';
  const result=await transport.sendMail({
    from:{name:'MafiaCorp',address:config.user},
    to:{address:email,name:''},
    subject:purpose==='enroll'?'MafiaCorp: confirme seu e-mail':'MafiaCorp: código de recuperação',
    text:`Use o código ${code} para ${action} no MafiaCorp. Ele vence em 10 minutos e só funciona uma vez.\n\nSe você não fez esse pedido, ignore esta mensagem. Não compartilhe o código com ninguém.`
  });
  if(!result.accepted?.length)throw Error('MAIL_NOT_ACCEPTED');
}
