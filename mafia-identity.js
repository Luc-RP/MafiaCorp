/* ORG 4 Corp — identidade visual compartilhada. */
(function(){
'use strict';
const API='/api/identity';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let ctx=null,kind='traje',items=[],canEdit=false,serial=0;
const valid=()=>ctx&&(!ctx.isActive||ctx.isActive());
const root=()=>document.getElementById('org-identity-content');
const label=k=>k==='veiculo'?'Veículos':'Trajes';
async function api(method='GET',body){
 const opts={method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
 if(body!==undefined){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body);}
 const response=await fetch(API,opts);const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error({UNAUTHENTICATED:'Sessão expirada. Entre novamente.',FORBIDDEN:'Você não tem autorização para editar.',INVALID_FIELDS:'Confira os campos do cadastro.',INVALID_IMAGE:'Imagem inválida. Escolha uma foto JPEG, PNG ou WEBP.',IMAGE_TOO_LARGE:'Imagem acima do limite. Tente uma foto menor.',RATE_LIMITED:'Aguarde antes de tentar novamente.',NOT_FOUND:'Registro não encontrado.'}[data.error]||'Não foi possível concluir a operação.');
 return data;
}
function url(item,slot){return API+'?id='+encodeURIComponent(item.id)+'&image='+slot+'&v='+encodeURIComponent(item.updatedAt||'');}
function photo(item,slot){
 const has=slot===1?item.hasImage1:item.hasImage2;
 if(!has)return '<div class="id-photo id-placeholder"><span>Imagem '+slot+'</span><small>Sem referência visual</small></div>';
 return '<button type="button" class="id-photo id-photo-open" data-image="'+e(item.id)+'" data-slot="'+slot+'" aria-label="Ampliar imagem '+slot+' de '+e(item.name)+'"><img loading="lazy" alt="'+e(item.name)+' — imagem '+slot+'" src="'+e(url(item,slot))+'"><span>Ampliar</span></button>';
}
function copyField(item,key,caption){
 const value=item[key];
 if(!value)return '';
 return '<div class="id-data"><div class="id-field-top"><small>'+e(caption)+'</small><button class="org-btn small" type="button" data-copy="'+e(item.id)+'" data-key="'+key+'">Copiar</button></div><div class="id-value '+(key==='code'?'id-code':'')+'">'+e(value)+'</div></div>';
}
function card(item){
 return '<article class="id-card"><div class="id-card-top"><div><small>'+e(label(item.kind))+'</small><h2>'+e(item.name)+'</h2></div>'+
 (canEdit?'<button class="org-btn" type="button" data-edit="'+e(item.id)+'">Editar</button>':'')+'</div>'+
 '<div class="id-pictures">'+photo(item,1)+photo(item,2)+'</div>'+
 copyField(item,'name','Nome')+copyField(item,'code',item.kind==='traje'?'Código do traje':'Código / modelo do veículo')+
 copyField(item,'colors','Especificações de cor')+copyField(item,'description','Descrição')+'</article>';
}
function draw(){
 if(!root()||!valid())return;
 const listed=items.filter(x=>x.kind===kind);
 root().innerHTML='<div class="id-tools"><div role="group" aria-label="Categoria" class="id-tabs">'+
 ['traje','veiculo'].map(k=>'<button type="button" class="org-btn '+(k===kind?'primary':'')+'" data-kind="'+k+'" aria-pressed="'+(k===kind)+'">'+label(k)+'</button>').join('')+'</div>'+
 (canEdit?'<button class="org-btn primary" type="button" id="id-new">+ Adicionar '+(kind==='traje'?'traje':'veículo')+'</button>':'<span class="id-readonly">Somente consulta e cópia</span>')+'</div>'+
 '<div class="id-grid">'+(listed.length?listed.map(card).join(''):'<div class="id-empty"><h2>Nenhuma referência cadastrada</h2><p>'+(canEdit?'Adicione uma referência de '+(kind==='traje'?'traje':'veículo')+' para a organização.':'As referências publicadas pela liderança aparecerão aqui.')+'</p></div>')+'</div>';
 wire();
}
async function refresh(){
 const token=++serial;
 try{const data=await api();if(token!==serial||!valid())return;items=data.items||[];canEdit=data.canEdit===true;draw();}
 catch(error){if(token===serial&&valid()&&root())root().innerHTML='<p class="org-error">'+e(error.message)+'</p><button type="button" class="org-btn" id="id-retry">Tentar novamente</button>';document.getElementById('id-retry')?.addEventListener('click',refresh);}
}
async function copy(value){
 try{await navigator.clipboard.writeText(value);ctx.toast('Copiado.');}
 catch{const t=document.createElement('textarea');t.value=value;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();let ok=false;try{ok=document.execCommand('copy');}finally{t.remove();}ctx.toast(ok?'Copiado.':'Não foi possível copiar automaticamente.',!ok);}
}
function enlarge(item,slot){
 ctx.openModal('<div class="modal-head"><h3>'+e(item.name)+' · Imagem '+slot+'</h3><button class="modal-close" type="button" data-id-close>×</button></div><div class="id-enlarged"><img src="'+e(url(item,slot))+'" alt="'+e(item.name)+'"></div>');
 document.querySelectorAll('[data-id-close]').forEach(b=>b.addEventListener('click',ctx.closeModal));
}
function wire(){
 document.querySelectorAll('[data-kind]').forEach(b=>b.addEventListener('click',()=>{kind=b.dataset.kind;draw();}));
 document.getElementById('id-new')?.addEventListener('click',()=>editor());
 document.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>{const item=items.find(x=>x.id===b.dataset.edit);if(item&&canEdit)editor(item);}));
 document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',()=>{const item=items.find(x=>x.id===b.dataset.copy);if(item&&['name','description','code','colors'].includes(b.dataset.key))copy(item[b.dataset.key]||'');}));
 document.querySelectorAll('[data-image]').forEach(b=>b.addEventListener('click',()=>{const item=items.find(x=>x.id===b.dataset.image);if(item)enlarge(item,Number(b.dataset.slot));}));
}
async function compress(file){
 if(!file.type.startsWith('image/')||file.size>15*1024*1024)throw Error('Escolha uma imagem de até 15 MB.');
 const objectUrl=URL.createObjectURL(file);
 try{
  const picture=new Image();
  await new Promise((resolve,reject)=>{picture.onload=resolve;picture.onerror=()=>reject(Error('Não foi possível abrir esta imagem.'));picture.src=objectUrl;});
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');if(!c)throw Error('Seu navegador não suporta o processamento de imagens.');
  for(const max of [1600,1280,1000,800]){
   const ratio=Math.min(1,max/Math.max(picture.width,picture.height));canvas.width=Math.max(1,Math.round(picture.width*ratio));canvas.height=Math.max(1,Math.round(picture.height*ratio));
   c.fillStyle='#0e1115';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(picture,0,0,canvas.width,canvas.height);
   for(const quality of [.9,.78,.65,.5]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=390000)return data;}
  }
  throw Error('Imagem grande demais. Reduza a resolução e tente novamente.');
 }finally{URL.revokeObjectURL(objectUrl);}
}
function editor(item){
 if(!canEdit||!valid())return;
 const context=ctx,editing=Boolean(item),current=item?.kind||kind;
 function imageInput(slot){
  const has=slot===1?item?.hasImage1:item?.hasImage2;
  return '<div class="id-upload"><div class="id-upload-preview" id="id-preview-'+slot+'">'+(has?'<img src="'+e(url(item,slot))+'" alt="Imagem atual '+slot+'">':'<span>Imagem '+slot+'<small>9:16 ou 16:9</small></span>')+'</div><label>Imagem '+slot+'<input type="file" name="image'+slot+'" accept="image/jpeg,image/png,image/webp"></label>'+
  (has?'<label class="id-remove"><input type="checkbox" name="remove'+slot+'"> Remover esta imagem</label>':'')+'</div>';
 }
 context.openModal('<div class="modal-head"><h3>'+(editing?'Editar referência':'Adicionar referência')+'</h3><button class="modal-close" type="button" data-id-close>×</button></div>'+
 '<form id="id-form"><div class="modal-body id-form-fields"><label>Categoria<select name="kind"><option value="traje" '+(current==='traje'?'selected':'')+'>Traje</option><option value="veiculo" '+(current==='veiculo'?'selected':'')+'>Veículo</option></select></label>'+
 '<label>Nome<input name="name" required maxlength="120" value="'+e(item?.name)+'" placeholder="Nome do traje ou veículo"></label>'+
 '<div class="id-upload-grid">'+imageInput(1)+imageInput(2)+'</div>'+
 '<label>Código do traje ou veículo<textarea name="code" rows="3" maxlength="5000" placeholder="Cole o código completo aqui">'+e(item?.code)+'</textarea></label>'+
 '<label>Especificações de cor<textarea name="colors" rows="3" maxlength="1000" placeholder="Ex.: primária, secundária, RGB, HEX, acabamento">'+e(item?.colors)+'</textarea></label>'+
 '<label>Descrição<textarea name="description" rows="3" maxlength="1000" placeholder="Descrição breve">'+e(item?.description)+'</textarea></label>'+
 '<small>Até duas imagens por referência, sem recortar a proporção original.</small><p id="id-error" role="status" aria-live="polite"></p></div>'+
 '<div class="am-modal-actions">'+(editing?'<button class="org-btn" type="button" id="id-archive">Arquivar</button>':'')+'<button class="org-btn" type="button" data-id-close>Cancelar</button><button class="org-btn primary" type="submit">Salvar referência</button></div></form>');
 document.querySelectorAll('[data-id-close]').forEach(b=>b.addEventListener('click',context.closeModal));
 const form=document.getElementById('id-form'),submit=form.querySelector('[type="submit"]'),error=document.getElementById('id-error');
 for(const slot of [1,2]){
  const input=form.elements.namedItem('image'+slot),remove=form.elements.namedItem('remove'+slot);
  input.addEventListener('change',()=>{
   if(!input.files?.[0])return;if(remove)remove.checked=false;
   const preview=document.getElementById('id-preview-'+slot),img=document.createElement('img'),objectUrl=URL.createObjectURL(input.files[0]);
   img.alt='Prévia da imagem '+slot;img.onload=img.onerror=()=>URL.revokeObjectURL(objectUrl);img.src=objectUrl;preview.replaceChildren(img);
  });
  remove?.addEventListener('change',()=>{if(remove.checked){input.value='';document.getElementById('id-preview-'+slot).textContent='Imagem marcada para remover';}else document.getElementById('id-preview-'+slot).innerHTML='<img src="'+e(url(item,slot))+'" alt="Imagem atual">';});
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(submit.disabled||!form.reportValidity())return;submit.disabled=true;error.textContent='Processando imagens…';
  try{
   const data=new FormData(form),body={kind:String(data.get('kind')),name:String(data.get('name')),code:String(data.get('code')||''),colors:String(data.get('colors')||''),description:String(data.get('description')||'')};
   if(editing)body.id=item.id;
   for(const slot of [1,2]){const file=data.get('image'+slot);if(file?.size)body['image'+slot]=await compress(file);else if(data.has('remove'+slot))body['image'+slot]=null;}
   error.textContent='Salvando no catálogo…';await api(editing?'PATCH':'POST',body);
   kind=body.kind;if(document.getElementById('id-form')===form)context.closeModal();context.toast('Referência salva.');if(ctx===context&&valid())await refresh();
  }catch(err){error.textContent=err.message||'Falha ao salvar.';}finally{submit.disabled=false;}
 });
 document.getElementById('id-archive')?.addEventListener('click',async()=>{if(!window.confirm('Arquivar esta referência? Ela deixará de aparecer para os membros.'))return;try{await api('PATCH',{id:item.id,action:'archive'});if(document.getElementById('id-form')===form)context.closeModal();context.toast('Referência arquivada.');if(ctx===context&&valid())await refresh();}catch(err){error.textContent=err.message;}});
}
function render(context){
 ctx=context;kind='traje';items=[];canEdit=false;
 const v=document.getElementById('view');if(!v)return;
 v.innerHTML='<section class="org-shell id-shell"><header class="org-head"><div><div class="org-kicker">ORG 4 CORP / PADRÃO DA ORGANIZAÇÃO</div><h1>Identidade Visual</h1><p>Trajes oficiais e padrões de cores dos veículos. Copie os códigos e consulte as imagens de referência.</p></div><span class="org-seal" aria-hidden="true"></span></header><div id="org-identity-content"><p class="org-loading">Carregando identidade visual…</p></div></section>';refresh();
}
window.MafiaIdentity={render};
})();
