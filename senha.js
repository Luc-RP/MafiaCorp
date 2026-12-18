(() => {
const enrollment=new URLSearchParams(location.search).get('modo')==='perfil';
const request=document.getElementById('request'),finish=document.getElementById('finish'),status=document.getElementById('status');
let address='';
const msg=(text,error=false)=>{status.textContent=text;status.dataset.error=error;};
const errors={
 INVALID_EMAIL:'Informe um endereço de e-mail válido.',MAIL_UNAVAILABLE:'Não conseguimos enviar agora. Tente novamente em alguns minutos.',
 RECOVERY_DISABLED:'A recuperação por e-mail não está disponível no momento.',
 INVALID_OR_EXPIRED_CODE:'Código inválido ou vencido. Confira os 8 dígitos ou peça outro código.',
 RATE_LIMITED:'Muitas tentativas. Aguarde alguns minutos.',UNAUTHENTICATED:'Entre no MafiaCorp antes de configurar o e-mail.',
 INVALID_CREDENTIALS:'A senha atual não confere.',EMAIL_UNAVAILABLE:'Não foi possível vincular esse endereço.',
 WEAK_PASSWORD:'Use no mínimo 8 caracteres e combine maiúsculas, minúsculas, números ou símbolos. Evite incluir seu codinome.'
};
async function api(action,body){
  const options={credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
  if(body){options.method='POST';options.headers['Content-Type']='application/json';options.body=JSON.stringify(body);}
  const res=await fetch('/api/account-recovery?action='+action,options);
  const data=await res.json();
  if(!res.ok)throw Error(errors[data.error]||'Não foi possível concluir agora. Tente novamente.');
  return data;
}
function bind(form,fn){
  form.addEventListener('submit',async ev=>{
    ev.preventDefault();
    const button=form.querySelector('button[type=submit]');
    if(button.disabled)return;
    button.disabled=true;msg('Aguarde…');
    try{await fn(Object.fromEntries(new FormData(form)));}
    catch(e){msg(e instanceof TypeError?'Sem conexão com o site. Tente novamente.':e.message,true);}
    finally{button.disabled=false;}
  });
}
if(enrollment){
  document.getElementById('title').textContent='Confirmar e-mail de recuperação';
  document.getElementById('intro').textContent='Informe seu e-mail e confirme com a senha atual. Só depois de validar o código ele poderá ser usado na recuperação.';
  document.getElementById('current-field').hidden=false;
  request.elements.password.disabled=false;request.elements.password.required=true;
  document.getElementById('new-fields').hidden=true;
  finish.elements.password.disabled=true;finish.elements.confirm.disabled=true;
  document.getElementById('finish-button').textContent='Confirmar e-mail';
}
bind(request,async data=>{
  await api(enrollment?'enroll':'request',data);
  address=data.email;
  request.elements.password.value='';
  request.hidden=true;finish.hidden=false;
  finish.elements.code.focus();
  msg(enrollment?'Confira a caixa de entrada e o spam.':'Se o e-mail estiver confirmado em uma conta ativa, você receberá o código. Confira também o spam.');
});
bind(finish,async data=>{
  if(!enrollment&&data.password!==data.confirm){msg('As senhas não coincidem.',true);return;}
  await api(enrollment?'verify':'reset',{email:address,code:data.code,...(!enrollment?{password:data.password}:{})});
  finish.reset();finish.hidden=true;address='';
  msg(enrollment?'E-mail confirmado.':'Senha redefinida. Entre de novo com a nova senha.');
});
document.getElementById('retry').addEventListener('click',()=>{
  finish.reset();finish.hidden=true;request.hidden=false;request.elements.email.focus();
  msg('Aguarde pelo menos 1 minuto entre pedidos de código.');
});
api('status').then(({enabled})=>{
  if(enabled)request.hidden=false;
  else msg(errors.RECOVERY_DISABLED,true);
}).catch(()=>msg(errors.RECOVERY_DISABLED,true));
})();
