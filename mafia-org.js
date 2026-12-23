/* MafiaCorp | Organização, hierarquia e painel de contribuições do QG */
(function(){
'use strict';
const API='/api/organization';
const e=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TITLES={
 admin_sistema:'Administrador do Sistema',
 lider_01:'Líder 01',lider_02:'Líder 02',lider_03:'Líder 03',
 gerente_geral:'Gerente Geral',gerente_farm:'Gerente de Farm',gerente_acao:'Gerente de Ação',
 recrutamento:'Responsável Recrutamentos',estrategista:'Estrategista',inteligencia:'Inteligência',logistica:'Logística',elite:'Elite',membro:'Membro'
};
const ACCESS={admin_sistema:100,lider_01:100,lider_02:100,lider_03:100,gerente_geral:100,gerente_farm:65,gerente_acao:65,recrutamento:50,estrategista:50,inteligencia:50,logistica:50,elite:50,membro:25};
const DESCRIPTIONS={
 lider_01:['Definir objetivos e diretrizes','Tomar decisões importantes','Acompanhar Gerente Geral','Aprovar promoções e mudanças','Resolver situações internas'],
 lider_02:['Definir objetivos e diretrizes','Tomar decisões importantes','Acompanhar Gerente Geral','Aprovar promoções e mudanças','Resolver situações internas'],
 lider_03:['Definir objetivos e diretrizes','Tomar decisões importantes','Acompanhar Gerente Geral','Aprovar promoções e mudanças','Resolver situações internas'],
 gerente_geral:['Supervisionar todos os setores','Acompanhar metas','Cobrar resultados dos gerentes','Organizar reuniões e avaliações semanais','Manter comunicação entre os setores'],
 gerente_farm:['Acompanhar 20% por dia ativo','Organizar missões do QG','Incentivar missões do Noia','Acompanhar níveis','Controlar produção e estoque'],
 gerente_acao:['Responsável pela Elite','Organizar ações e dominações RP','Preparar integrantes','Organizar treinamentos e avaliações','Identificar talentos para Elite'],
 recrutamento:['Organizar o recrutamento','Acompanhar novos integrantes'],
 estrategista:['Planejar operações e estratégias RP','Identificar oportunidades'],
 inteligencia:['Levantar e analisar informações RP','Apoiar decisões e planejamento'],
 logistica:['Auxiliar recursos e preparação','Dar suporte a Farm e Ação','Organizar disponibilidade de equipamentos e materiais RP'],
 elite:['Grupo especializado aprovado','Participar de treinamentos e ações','Apoiar Gerente de Ação','Ser referência técnica'],
 membro:['Cumprir metas diárias quando ativo','Participar de atividades','Respeitar hierarquia','Evoluir dentro da organização','Contribuir para o RP']
};
const SLOTS={lider_01:1,lider_02:1,lider_03:1,gerente_geral:1,recrutamento:1,estrategista:1,inteligencia:1,logistica:1,elite:7,membro:14};
const LEGACY=['gerente_farm','gerente_acao'];
const MISSIONS={aeronave:['Aeronave',10],caminhao:['Caminhão',5],submarino:['Submarino',5],cargueiro:['Cargueiro',5]};
let ctx=null,mode=null,contextKey='',payload=null,selectedDate='',selectedMember='',selectedRole='',busy=false,renderSerial=0;
function label(role){return payload?.roles?.[role]?.label||TITLES[role]||TITLES.membro;}
async function api(path=API,method='GET',body){
 const opts={method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
 if(body!==undefined){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body);}
 const response=await fetch(path,opts);
 const data=await response.json().catch(()=>({error:'NETWORK'}));
 if(!response.ok){const code=data.error||'SERVER_ERROR';throw Error({
  UNAUTHENTICATED:'Sessão expirada. Entre novamente.',FORBIDDEN:'Seu cargo não autoriza esta operação.',
  UPLOAD_TOO_LARGE:'Print muito grande. Escolha uma imagem menor.',
  INVALID_EVIDENCE:'Imagem inválida. Use JPEG, PNG ou WEBP.',
  EVIDENCE_REQUIRED:'Escreva um log da missão ou anexe um print.',
  NOT_PENDING_OR_NOT_ALLOWED:'A entrega já foi analisada ou não está disponível para sua conferência.',
  PANEL_BELOW_100:'O painel precisa atingir 100% aprovado.',
  RATE_LIMITED:'Muitas solicitações. Aguarde um pouco.',
  INVALID_DATE:'Data inválida.',SERVICE_UNAVAILABLE:'Serviço indisponível.',
  INVALID_PROFILE_OR_PASSWORD:'Confira o nome, codinome e a política de senha.',CODENAME_IN_USE:'Este nome de usuário já está em uso.',
  ROLE_NOT_FOUND:'Cargo não encontrado.',ROLE_OCCUPIED:'Não há vagas disponíveis nesse cargo.',INVALID_ORIGIN:'Operação bloqueada por verificação de origem.',WEAK_PASSWORD:'A senha não atende à política de segurança.',INVALID_CODENAME:'Informe um usuário válido.',CANNOT_MODIFY_OWN_ACCOUNT:'Você não pode alterar a própria conta nesta tela.',SYSTEM_ADMIN_PROTECTED:'A conta administrativa principal está protegida.',LAST_ADMIN_PROTECTED:'O último administrador ativo está protegido.'
 }[code]||'Falha na operação: '+code);}
 return data;
}
function area(){return document.getElementById('view');}
function valid(){return area() && ctx && (!ctx.isActive||ctx.isActive());}
function shell(title,sub){return '<section class="org-shell"><header class="org-head"><div><div class="org-kicker">ORG 4 Corp / CENTRAL DA FAMÍLIA</div><h1>'+title+'</h1><p>'+sub+'</p></div><span class="org-seal" aria-hidden="true"></span></header><div id="org-content"><p class="org-loading">Consultando o banco...</p></div></section>';}
function roleCard(role,extra){
 const users=payload?.members?.filter(m=>m.orgRole===role)||[];
 const def=payload?.roles?.[role],capacity=SLOTS[role];
 const count=capacity?Math.max(capacity,users.length):users.length;
 const slots=Array.from({length:count},(_,i)=>{
  const member=users[i];
  const name=member?member.codename:'Vaga disponível';
  const action=member?'data-org-role="'+e(role)+'"':payload.permissions?.canManageAccounts?'data-org-slot="'+e(role)+'"':'';
  const edit=member&&payload.permissions?.canManageAccounts&&member.id!==ctx.currentUser.id?'data-org-edit="'+e(member.id)+'"':action;
  const numbered=capacity>1?' '+String(i+1).padStart(2,'0'):'';
  return '<button type="button" class="org-slot '+(member?'occupied':'vacant')+'" '+edit+' '+(!edit?'disabled':'')+'><span>'+e(label(role)+numbered)+'</span><strong>'+e(name)+'</strong>'+(member&&!member.active?'<small>Bloqueado</small>':'')+'</button>';
 }).join('');
 return '<div class="org-role-card '+(extra||'')+'"><div class="org-role-name">'+e(label(role))+'</div>'+
  '<div class="org-role-assigned">'+(capacity?users.length+' / '+capacity+' preenchidos':users.length+' integrante(s)')+'</div>'+
  '<div class="org-level">'+(def?.access??ACCESS[role]??25)+'% de acesso</div><ul>'+((DESCRIPTIONS[role]||[def?.summary||'Cargo personalizado']).map(t=>'<li>'+e(t)+'</li>').join(''))+'</ul>'+
  '<div class="org-slot-list">'+slots+'</div></div>';
}
function customRoleCards(){
 const extra=Object.entries(payload?.roles||{}).filter(([key,def])=>!def.builtin&&!SLOTS[key]);
 return extra.length?'<div class="org-custom"><h3>Outros cargos da organização</h3><div class="org-grid two">'+
 extra.map(([key])=>roleCard(key)).join('')+'</div></div>':'';
}
function hierarchyGraph(){
 const known=[
  ['lider_01',150,75],['lider_02',450,75],['lider_03',750,75],
  ['gerente_geral',450,185],['recrutamento',115,315],['estrategista',340,315],['inteligencia',560,315],['logistica',785,315],
  ['elite',260,485],['membro',640,485]
 ];
 const extra=Object.entries(payload?.roles||{}).filter(([key,def])=>!def.builtin);
 const nodes=[...known,...extra.map(([code],i)=>[code,125+(i%4)*215,645+Math.floor(i/4)*110])];
 const coords=new Map(nodes.map(([key,x,y])=>[key,{x,y}]));
 const links=[['lider_01','gerente_geral'],['lider_02','gerente_geral'],['lider_03','gerente_geral'],
  ['gerente_geral','recrutamento'],['gerente_geral','estrategista'],['gerente_geral','inteligencia'],['gerente_geral','logistica'],
  ['gerente_geral','elite'],['gerente_geral','membro']];
 for(const [key] of extra)links.push(['gerente_geral',key]);
 const h=700+Math.max(0,Math.ceil(extra.length/4)-1)*110;
 const paths=links.map(([from,to])=>{
  const a=coords.get(from),b=coords.get(to);
  if(!a||!b)return '';
  const mid=(a.y+b.y)/2;
  return '<path class="org-graph-edge" d="M'+a.x+' '+(a.y+31)+' V'+mid+' H'+b.x+' V'+(b.y-31)+'"/>';
 }).join('');
 const roleNodes=nodes.map(([code,x,y])=>{
  const role=payload.roles?.[code]||{label:label(code),access:ACCESS[code]||25};
  const people=(payload.members||[]).filter(m=>m.orgRole===code);
  const member=people[0];
  const subtitle=SLOTS[code]>1?people.length+'/'+SLOTS[code]+' preenchidos':people.length?people.map(m=>m.codename).join(' · '):'Vago';
  const display=subtitle.length>26?subtitle.slice(0,25)+'…':subtitle;
  const title=role.label.length>22?role.label.slice(0,21)+'…':role.label;
  const avatar=member?.avatarData&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(member.avatarData)?
   '<image href="'+e(member.avatarData)+'" x="'+(x-69)+'" y="'+(y-20)+'" width="28" height="28" clip-path="circle(14px at 14px 14px)"/>':
   '<circle cx="'+(x-55)+'" cy="'+(y-6)+'" r="13" fill="#374653" stroke="#9baaba"/>';
  return '<g class="org-graph-node" role="button" tabindex="0" data-org-role="'+e(code)+'" aria-label="Ver '+e(role.label)+'">'+
   '<rect x="'+(x-90)+'" y="'+(y-34)+'" width="180" height="70" rx="7"/>'+
   avatar+
   '<text class="org-graph-title" x="'+(x-31)+'" y="'+(y-8)+'">'+e(title)+'</text>'+
   '<text class="org-graph-person" x="'+(x-31)+'" y="'+(y+12)+'">'+e(display)+'</text>'+
   '<text class="org-graph-percent" x="'+(x+68)+'" y="'+(y+28)+'" text-anchor="end">'+Number(role.access??25)+'%</text>'+
   '</g>';
 }).join('');
 return '<section class="org-network"><div class="org-network-head"><div>'+
  '<div class="org-kicker">CONEXÕES DA ORGANIZAÇÃO</div><h2>Infográfico da hierarquia</h2>'+
  '<p>O mapa usa os cargos e integrantes cadastrados. Clique em um nó para visualizar seus integrantes.</p></div>'+
  '<span>MAPA RP / AO VIVO</span></div>'+
  '<div class="org-graph-scroll"><svg viewBox="0 0 900 '+h+'" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mapa visual de relações entre cargos e setores do ORG 4 Corp">'+
  '<defs><linearGradient id="orgSilver" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#262f39"/><stop offset="1" stop-color="#10151b"/></linearGradient></defs>'+
  paths+roleNodes+'</svg></div>'+
  '<div class="org-graph-legend">Ligação hierárquica · Cada nó exibe o cargo e o codinome do ocupante · "Vago" indica cargo disponível</div></section>';
}
function hierarchyHtml(){
 const official=Object.keys(SLOTS),assigned=(payload.members||[]).filter(m=>official.includes(m.orgRole)).length;
 const vacancies=official.reduce((n,role)=>n+Math.max(0,SLOTS[role]-(payload.members||[]).filter(m=>m.orgRole===role).length),0);
 const legacy=LEGACY.filter(role=>(payload.members||[]).some(m=>m.orgRole===role));
 return '<div class="org-map"><div class="org-note org-hierarchy-count"><b>29 postos · '+assigned+' integrantes · '+vacancies+' vagas disponíveis</b></div><div class="org-top-label">COMANDO SUPERIOR</div>'+
  '<div class="org-grid three">'+roleCard('lider_01')+roleCard('lider_02')+roleCard('lider_03')+'</div>'+
  '<div class="org-arrow">↓</div>'+roleCard('gerente_geral','org-wide')+
  '<div class="org-arrow">↓</div><div class="org-grid two">'+roleCard('recrutamento')+roleCard('estrategista')+roleCard('inteligencia')+roleCard('logistica')+'</div>'+
  '<div class="org-arrow">↓</div>'+roleCard('elite','org-slot-wide')+roleCard('membro','org-slot-wide')+
  (legacy.length?'<div class="org-custom"><h3>Cargos anteriores — integrantes preservados</h3><div class="org-grid two">'+legacy.map(role=>roleCard(role)).join('')+'</div></div>':'')+customRoleCards()+'</div>'+
  '<div class="org-note">Selecione uma vaga para integrar um novo membro ou mover um integrante existente. Selecione um integrante para editar. Os percentuais representam níveis de acesso por cargo.</div>'+hierarchyGraph()+
  (payload?.permissions?.canManageAccounts?'<section class="org-panel"><div class="org-panel-top"><h2>Integrar membros</h2><button class="org-btn primary" type="button" id="org-add-member">+ Adicionar membro</button></div><div class="org-inner"><p>Cadastre o integrante e atribua seu cargo na organização.</p></div></section>':'');
}
function bar(num,total=100){const val=Math.max(0,Math.min(total,Number(num)||0));return '<div class="org-progress"><span style="width:'+Math.round(val/total*100)+'%"></span></div>';}
function badge(text,cls=''){return '<span class="org-badge '+cls+'">'+e(text)+'</span>';}
function overall(){
 const val=payload.collectiveApproved||0;
 const mine=payload.ownApproved||0,pending=payload.ownPending||0;
 const exempt=payload.permissions?.canSubmit===false;
 return '<div class="org-stats">'+
  '<div><small>PAINEL COLETIVO DO QG</small><strong>'+val+'% / 100%</strong>'+bar(val)+'</div>'+
  '<div><small>MINHA META DO DIA ATIVO</small><strong>'+(exempt?'ISENTO':mine+'% / 20%')+'</strong>'+(exempt?'<span class="org-sub">Administrador fora da hierarquia RP</span>':bar(mine,20))+'</div>'+
  '<div><small>AGUARDANDO CONFERÊNCIA</small><strong>'+pending+'%</strong><span class="org-sub">Pontuação ainda não aprovada</span></div>'+
  '<div><small>ATIVIDADE DE HOJE</small><strong>'+(exempt?'ADMINISTRADOR':payload.ownActive?'ATIVO':'NÃO MARCADO')+'</strong><span class="org-sub">'+(exempt?'Sem contribuição obrigatória':'Só há meta em dias ativos')+'</span></div>'+
 '</div>';
}
function membersHtml(){
 let members=(payload.members||[]).filter(m=>!selectedRole||m.orgRole===selectedRole);
 return '<section class="org-panel"><div class="org-panel-top"><h2>Integrantes e contribuições</h2><span>'+members.length+' perfis registrados'+(selectedRole?' · '+e(label(selectedRole)):'')+'</span>'+ (payload.permissions?.canManageAccounts?'<button class="org-btn primary" id="org-add-member" type="button">+ Adicionar membro</button>':'')+'</div>'+
 '<div class="org-member-grid">'+(members.length?members.map(m=>{
  const isMine=m.id===ctx.currentUser.id;
  const score=m.approved===null?'Privado':m.approved+'%';
  return '<div class="org-member-card"><div class="org-member-title"><span class="org-avatar">'+(m.avatarData?'<img src="'+e(m.avatarData)+'" alt="Foto">':e(m.codename.slice(0,2).toUpperCase()))+'</span><span><b>'+(payload.permissions.canViewAll||isMine?'<button class="org-member-name" data-org-performance="'+e(m.id)+'" aria-label="Ver desempenho de '+e(m.codename)+'">'+e(m.codename)+'</button>':e(m.codename))+'</b><small>'+e(m.name)+'</small></span></div>'+
   '<div class="org-member-role">'+e(label(m.orgRole))+'</div>'+
   '<div class="org-member-points"><strong>'+score+'</strong><span>'+(m.pending===null?'Contribuição pessoal':m.pending+'% pendente')+'</span></div>'+
   (m.approved!==null?bar(m.approved,20):'')+
   '<div class="org-member-foot">'+badge(m.activeToday?'Ativo no dia':'Sem atividade marcada',m.activeToday?'green':'')+
   ((payload.permissions.canViewAll||isMine)?'<button data-org-member="'+e(m.id)+'">Ver log / prints</button><button data-org-performance="'+e(m.id)+'">Desempenho</button>':'')+(payload.permissions?.canManageAccounts&&!isMine?'<button type="button" data-org-edit="'+e(m.id)+'">Editar membro</button>':'')+'</div></div>';
 }).join(''):'<p class="org-empty">Nenhuma conta central cadastrada.</p>')+'</div></section>';
}
function missionsHtml(){
 return '<section class="org-panel"><div class="org-panel-top"><h2>Missões do painel do QG</h2><span>20% por integrante / dia ativo</span></div>'+
 '<table class="org-missions"><thead><tr><th>Missão</th><th>Pontuação</th></tr></thead><tbody>'+
 Object.entries(MISSIONS).map(([key,v])=>'<tr><td>'+e(v[0])+'</td><td>'+v[1]+'%</td></tr>').join('')+'</tbody></table>'+
 '<p class="org-rule">Cada integrante responde pela própria contribuição. Missões podem ser escolhidas livremente. O progresso aprovado é compartilhado: cinco contribuições de 20% completam o painel de 100%. Ao concluir, a Liderança decide a produção.</p></section>';
}
function submitHtml(){
 return '<section class="org-panel"><div class="org-panel-top"><h2>Entregar missão</h2>'+badge('Avaliação pendente')+'</div>'+
 '<div class="org-inner"><p class="org-muted">Escolha uma missão e envie um log ou um print leve da conclusão no roleplay. A pontuação será adicionada após conferência.</p>'+
 '<form id="org-submit" class="org-submit">'+
 '<label>Missão<select name="missionType" required>'+Object.entries(MISSIONS).map(([key,v])=>'<option value="'+key+'">'+e(v[0])+' · '+v[1]+'%</option>').join('')+'</select></label>'+
 '<label>Log da entrega<textarea name="note" rows="3" maxlength="400" placeholder="Ex.: missão concluída no QG, comprovante do RP, horário..."></textarea></label>'+
 '<label>Print leve (opcional)<input name="photo" type="file" accept="image/*" id="org-photo"><small id="org-photo-label">JPEG, PNG ou WEBP. Compressão automática.</small></label>'+
 '<button class="org-btn primary" type="submit">Enviar para aprovação</button></form></div></section>';
}
function reviewQueueHtml(){
 if(!payload.permissions.canReview)return '';
 const queue=payload.reviewQueue||[];
 return '<section class="org-panel org-review-queue"><div class="org-panel-top"><h2>Entregas aguardando minha aprovação</h2><span>'+queue.length+' entrega(s) para conferir</span></div>'+
 (queue.length?'<div class="org-log-table-wrap"><table class="org-log-table"><thead><tr><th>Integrante</th><th>Data</th><th>Missão / Log</th><th>Valor</th><th>Print</th><th>Conferência</th></tr></thead><tbody>'+
 queue.map(item=>'<tr><td>'+e(item.codename)+'</td><td>'+e(item.day.split('-').reverse().join('/'))+'</td>'+
 '<td><strong>'+e(MISSIONS[item.missionType]?.[0]||item.missionType)+'</strong><small>'+e(item.note||'Sem log escrito')+'</small></td>'+
 '<td>'+Number(item.points)+'%</td><td>'+(item.hasEvidence?'<button class="org-btn small" data-org-evidence="'+e(item.id)+'">Ver print</button>':'Somente log')+'</td>'+
 '<td><button class="org-btn small" data-org-review="'+e(item.id)+'" data-status="aprovado">Aprovar</button> '+
 '<button class="org-btn small muted" data-org-review="'+e(item.id)+'" data-status="rejeitado">Rejeitar</button></td></tr>').join('')+'</tbody></table></div>':
 '<p class="org-review-empty">Nenhuma entrega disponível para conferência agora.</p>')+'</section>';
}
function contributionRows(){
 const list=(payload.contributions||[]).filter(item=>!selectedMember||item.accountId===selectedMember);
 return '<section class="org-panel"><div class="org-panel-top"><h2>Registro de entregas</h2><span>'+list.length+' registro(s)</span></div>'+
 '<div class="org-log-table-wrap"><table class="org-log-table"><thead><tr><th>Integrante</th><th>Missão / Log</th><th>Pontos</th><th>Situação</th><th>Comprovante</th><th>Conferência</th></tr></thead><tbody>'+
 (list.length?list.map(item=>'<tr><td><button class="org-log-member" data-org-performance="'+e(item.accountId)+'">'+e(item.codename)+'</button></td>'+
 '<td><strong>'+e(MISSIONS[item.missionType]?.[0]||item.missionType)+'</strong><small>'+e(item.note||'Sem log escrito')+'</small></td>'+
 '<td>'+item.points+'%</td>'+
 '<td>'+badge(item.status,item.status==='aprovado'?'green':item.status==='rejeitado'?'red':'')+'</td>'+
 '<td>'+(item.hasEvidence?'<button class="org-btn small" data-org-evidence="'+e(item.id)+'">Ver print</button>':'Somente log')+'</td>'+
 '<td>'+(payload.permissions.canReview&&item.status==='pendente'&&(item.accountId!==ctx.currentUser.id||payload.permissions.canSelfReview)?
 '<button class="org-btn small" data-org-review="'+e(item.id)+'" data-status="aprovado">Aprovar</button> '+
 '<button class="org-btn small muted" data-org-review="'+e(item.id)+'" data-status="rejeitado">Rejeitar</button>':item.status==='pendente'&&item.accountId===ctx.currentUser.id?'Sua entrega · outro responsável deve aprovar':'—')+'</td></tr>').join(''):'<tr><td colspan="6" class="org-empty">Ainda não existem entregas nesta data.</td></tr>')+
 '</tbody></table></div></section>';
}
function contributionHtml(){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date());
 const isToday=payload.date===today;
 return (payload.permissions.canReview?'<div class="org-review-note">✦ Conferência habilitada: Lideranças 01, 02, 03, Gerente Geral e Gerente de Farm. '+(payload.permissions.canSelfReview?'Lideranças podem aprovar as próprias entregas.':'Gerentes não podem aprovar entregas próprias.')+'</div>':'')+
 '<div class="org-controls"><label>Dia consultado <input id="org-date" type="date" value="'+e(payload.date)+'" max="'+e(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date()))+'"></label>'+
 (payload.permissions.canSubmit?'<button class="org-btn" id="org-my-activity" '+(!isToday||payload.ownActive?'disabled':'')+'>'+(isToday?(payload.ownActive?'Atividade registrada':'Marcar que estive ativo hoje'):'Somente consulta histórica')+'</button>':'')+
 (payload.permissions.canViewAll?'<label>Integrante<select id="org-member-filter"><option value="">Todos</option>'+payload.members.map(m=>'<option value="'+e(m.id)+'" '+(selectedMember===m.id?'selected':'')+'>'+e(m.codename)+'</option>').join('')+'</select></label>':'')+'</div>'+
 overall()+reviewQueueHtml()+'<div class="org-columns">'+(isToday&&payload.permissions.canSubmit?submitHtml():'<section class="org-panel"><div class="org-panel-top"><h2>Histórico de entregas</h2></div><div class="org-inner">Entregas e marcações de atividade são registradas somente no dia atual. Esta data está em modo de consulta.</div></section>')+missionsHtml()+'</div>'+contributionRows()+
 (payload.permissions.canManagePanel?'<section class="org-panel"><div class="org-panel-top"><h2>Fechamento do painel</h2>'+badge(payload.collectiveApproved>=100?'Meta coletiva atingida':'Aguardando 100%',payload.collectiveApproved>=100?'green':'')+'</div>'+
 '<div class="org-inner"><p>Somente Liderança e Gerente Geral podem registrar a escolha da produção após 100% aprovado.</p>'+
 '<form id="org-production"><input name="productionChoice" maxlength="250" placeholder="Escolha da produção RP" required value="'+e(payload.panel?.production_choice||'')+'"><button class="org-btn" '+(payload.collectiveApproved<100?'disabled':'')+'>Registrar produção</button></form></div></section>':'');
}
async function compress(file){
 if(!file)return null;
 if(!file.type.startsWith('image/'))throw Error('Selecione uma imagem.');
 if(file.size>8*1024*1024)throw Error('Print de origem acima de 8 MB.');
 const objectUrl=URL.createObjectURL(file);
 try{
  const picture=new Image();
  await new Promise((resolve,reject)=>{picture.onload=resolve;picture.onerror=reject;picture.src=objectUrl;});
  const ratio=Math.min(1,1100/Math.max(picture.width,picture.height));
  const cv=document.createElement('canvas');
  cv.width=Math.max(1,Math.round(picture.width*ratio));cv.height=Math.max(1,Math.round(picture.height*ratio));
  const context=cv.getContext('2d');if(!context)throw Error('Seu navegador não suporta compressão.');
  context.drawImage(picture,0,0,cv.width,cv.height);
  for(const quality of [.7,.56,.43,.32]){
   const data=cv.toDataURL('image/jpeg',quality);
   if(data.length<140000)return data;
  }
  throw Error('O print ainda ficou grande. Recorte a imagem antes de enviar.');
 }finally{URL.revokeObjectURL(objectUrl);}
}
function setBusy(on){busy=on;document.querySelectorAll('.org-btn[type=submit]').forEach(b=>b.disabled=on);}
async function update(){
 if(!ctx||!valid())return;
 const index=++renderSerial;
 try{
  const query=selectedDate?'?date='+encodeURIComponent(selectedDate):'';
  const data=await api(API+query);
  if(index!==renderSerial||!valid())return;
  payload=data;selectedDate=data.date;
  const root=document.getElementById('org-content');if(!root)return;
  root.innerHTML=mode==='hierarquia'?hierarchyHtml():mode==='roster'?membersHtml():contributionHtml();
  wire();
 }catch(err){
  if(index===renderSerial&&valid())document.getElementById('org-content').innerHTML='<p class="org-error">'+e(err.message)+'</p>';
 }
}
async function perform(body){
 if(busy)return;
 setBusy(true);
 try{await api(API,'POST',body);ctx.toast('Registro salvo no banco.');await update();}
 catch(err){ctx.toast(err.message,true);}
 finally{setBusy(false);}
}
function memberRoleOptions(selected,includeLegacy=false){
 return Object.entries(payload.roles||{}).filter(([code])=>code!=='admin_sistema'&&(!LEGACY.includes(code)||(includeLegacy&&code===selected))).map(([code,role])=>'<option value="'+e(code)+'" '+(code===selected?'selected':'')+'>'+e(role.label)+' · '+Number(role.access)+'% acesso</option>').join('');
}
function randomPassword(){
 const bytes=window.crypto.getRandomValues(new Uint8Array(12));
 return 'Aa!'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
function credentialModal(context,username,password){
 context.openModal('<div class="modal-head"><h3>Dados de acesso do membro</h3><button type="button" class="modal-close" data-org-credential-close>×</button></div>'+
 '<div class="modal-body am-modal-fields"><p class="am-inline-warning">Compartilhe os dados somente com o integrante. A senha não poderá ser recuperada nesta tela após fechar.</p>'+
 '<label>Usuário<input id="org-created-login" readonly value="'+e(username)+'"></label>'+
 '<label>Senha inicial<input id="org-created-password" readonly value="'+e(password)+'"></label>'+
 '</div><div class="am-modal-actions"><button class="am-btn" data-org-credential-close>Fechar</button><button class="am-btn am-primary" id="org-copy-credentials">Copiar login e senha</button></div>');
 document.querySelectorAll('[data-org-credential-close]').forEach(b=>b.addEventListener('click',context.closeModal));
 document.getElementById('org-copy-credentials')?.addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText('Site: '+location.origin+'\nLogin: '+username+'\nSenha inicial: '+password);context.toast('Dados copiados.');}
  catch{context.toast('Copie os campos manualmente.',true);}
 });
}
function addMember(requestedRole){
 if(!payload?.permissions?.canManageAccounts||!valid())return;
 const context=ctx;
 const roles=Object.entries(payload.roles||{}).filter(([code])=>code!=='admin_sistema');
 if(!roles.length)return context.toast('Não foi possível carregar os cargos.',true);
 const desired=typeof requestedRole==='string'?requestedRole:selectedRole;
 const options=memberRoleOptions(roles.some(([code])=>code===desired)&&!LEGACY.includes(desired)?desired:'membro');
 context.openModal('<div class="modal-head"><h3>Adicionar membro</h3><button type="button" class="modal-close" data-org-add-close>×</button></div>'+
  '<form id="org-add-member-form"><div class="modal-body am-modal-fields">'+
  '<label>Nome<input name="name" minlength="2" maxlength="120" required></label>'+
  '<label>Codinome de acesso<input name="codename" minlength="3" maxlength="48" autocomplete="off" required></label>'+
  '<label>Cargo na organização<select name="orgRole" required>'+options+'</select></label>'+
  '<label>Senha inicial<input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label>'+
  '<label>Confirmar senha<input name="confirm" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label>'+
  '<button class="am-btn" id="org-generate-password" type="button">Gerar senha inicial</button><p class="am-inline-warning">Use pelo menos 3 tipos de caracteres: maiúsculas, minúsculas, números ou símbolos.</p>'+
  '</div><div class="am-modal-actions"><button class="am-btn" data-org-add-close type="button">Cancelar</button><button class="am-btn am-primary" type="submit">Adicionar membro</button></div></form>');
 document.querySelectorAll('[data-org-add-close]').forEach(b=>b.addEventListener('click',context.closeModal));
 const form=document.getElementById('org-add-member-form');
 document.getElementById('org-generate-password')?.addEventListener('click',()=>{
  const pass=randomPassword();
  const p=form.elements.namedItem('password'),c=form.elements.namedItem('confirm');
  p.value=c.value=pass;p.type='text';c.type='password';
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(!form.reportValidity())return;
  const data=new FormData(form),button=form.querySelector('[type="submit"]');
  if(button.disabled)return;
  if(data.get('password')!==data.get('confirm'))return context.toast('As senhas não coincidem.',true);
  button.disabled=true;
  try{
   const result=await api('/api/admin','POST',{name:data.get('name'),codename:data.get('codename'),orgRole:data.get('orgRole'),password:data.get('password')});
   if(!result.user)throw Error('Cadastro não confirmado pelo servidor.');
   if(document.getElementById('org-add-member-form')===form)credentialModal(context,result.user.codename||String(data.get('codename')).trim(),String(data.get('password')));
   context.toast('Membro integrado à organização.');
   if(ctx===context&&valid())await update();
  }catch(err){context.toast(err.message||'Falha ao cadastrar membro.',true);}
  finally{button.disabled=false;}
 });
}
function editMember(id){
 if(!payload?.permissions?.canManageAccounts||!valid()||id===ctx.currentUser.id)return;
 const member=payload.members.find(m=>m.id===id);if(!member)return;
 const context=ctx;
 context.openModal('<div class="modal-head"><h3>Editar membro: '+e(member.name)+'</h3><button type="button" class="modal-close" data-org-edit-close>×</button></div>'+
 '<div class="modal-body am-modal-fields">'+
 '<form id="org-edit-role"><label>Cargo na organização<select name="orgRole" required>'+memberRoleOptions(member.orgRole,true)+'</select></label><button class="am-btn am-primary" type="submit">Salvar cargo</button></form>'+
 '<form id="org-edit-login"><label>Usuário de login<input name="codename" value="'+e(member.codename)+'" minlength="3" maxlength="48" autocomplete="off" required></label><button class="am-btn am-primary" type="submit">Salvar usuário</button></form>'+
 '<form id="org-edit-password"><p class="am-inline-warning">Redefinir a senha revoga as sessões anteriores.</p><label>Nova senha<input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><label>Confirmar senha<input name="confirm" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><button class="am-btn" type="button" id="org-edit-generate">Gerar senha</button> <button class="am-btn am-primary" type="submit">Redefinir senha</button></form>'+
 '</div><div class="am-modal-actions"><button class="am-btn" type="button" data-org-edit-close>Fechar</button></div>');
 document.querySelectorAll('[data-org-edit-close]').forEach(b=>b.addEventListener('click',context.closeModal));
 const passwordForm=document.getElementById('org-edit-password');
 document.getElementById('org-edit-generate')?.addEventListener('click',()=>{
  const pass=randomPassword(),p=passwordForm.elements.namedItem('password'),c=passwordForm.elements.namedItem('confirm');p.value=c.value=pass;p.type='text';
 });
 const actions=[['org-edit-role','orgRole','orgRole'],['org-edit-login','username','codename'],['org-edit-password','resetPassword','password']];
 for(const [formId,action,key] of actions){
  const form=document.getElementById(formId);
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(!form.reportValidity())return;
   const data=new FormData(form),button=form.querySelector('[type="submit"]');if(button.disabled)return;
   if(action==='resetPassword'&&data.get('password')!==data.get('confirm'))return context.toast('As senhas não coincidem.',true);
   if(action==='resetPassword'&&!window.confirm('Redefinir a senha e encerrar as sessões atuais deste membro?'))return;
   button.disabled=true;
   try{
    await api('/api/admin','PATCH',{id,action,[key]:data.get(key)});
    if(document.getElementById(formId)===form){
     if(action==='resetPassword')credentialModal(context,member.codename,String(data.get('password')));
     else context.closeModal();
    }
    context.toast('Alteração salva.');
    if(ctx===context&&valid())await update();
   }catch(err){context.toast(err.message||'Falha ao editar membro.',true);}
   finally{button.disabled=false;}
  });
 }
}
function openSlot(role){
 if(!payload?.permissions?.canManageAccounts||!SLOTS[role]||!valid())return;
 const members=payload.members.filter(m=>m.orgRole!==role&&m.id!==ctx.currentUser.id);
 const context=ctx;
 context.openModal('<div class="modal-head"><h3>Preencher vaga: '+e(label(role))+'</h3><button class="modal-close" type="button" data-org-slot-close>×</button></div>'+
 '<div class="modal-body am-modal-fields"><button class="am-btn am-primary" type="button" id="org-slot-create">Cadastrar novo membro</button>'+
 (members.length?'<form id="org-slot-assign"><label>Vincular integrante existente<select name="account" required><option value="">Selecione</option>'+
 members.map(m=>'<option value="'+e(m.id)+'">'+e(m.codename)+' · '+e(label(m.orgRole))+'</option>').join('')+'</select></label><button class="am-btn am-primary" type="submit">Mover para este cargo</button></form>':'<p>Nenhum outro integrante disponível para transferência.</p>')+
 '</div><div class="am-modal-actions"><button type="button" class="am-btn" data-org-slot-close>Cancelar</button></div>');
 document.querySelectorAll('[data-org-slot-close]').forEach(b=>b.addEventListener('click',context.closeModal));
 document.getElementById('org-slot-create').addEventListener('click',()=>addMember(role));
 const form=document.getElementById('org-slot-assign');
 form?.addEventListener('submit',async event=>{
  event.preventDefault();if(!form.reportValidity())return;
  const id=new FormData(form).get('account'),member=members.find(m=>m.id===id),btn=form.querySelector('[type="submit"]');
  if(!member||btn.disabled)return;
  if(!window.confirm('Mover '+member.codename+' para '+label(role)+'?'))return;
  btn.disabled=true;
  try{await api('/api/admin','PATCH',{id,action:'orgRole',orgRole:role});context.closeModal();context.toast('Cargo atualizado.');if(ctx===context&&valid())await update();}
  catch(err){context.toast(err.message,true);}finally{btn.disabled=false;}
 });
}
function wire(){
 document.querySelectorAll('[data-org-slot]').forEach(b=>b.addEventListener('click',()=>openSlot(b.dataset.orgSlot)));
 document.querySelectorAll('[data-org-edit]').forEach(b=>b.addEventListener('click',()=>editMember(b.dataset.orgEdit)));
 const add=document.getElementById('org-add-member');
 if(add)add.addEventListener('click',addMember);
 document.querySelectorAll('[data-org-role]').forEach(b=>{
   const open=()=>ctx.navigate('roster',{orgRole:b.dataset.orgRole});
   b.addEventListener('click',open);
   b.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open();}});
 });
 document.querySelectorAll('[data-org-member]').forEach(b=>b.addEventListener('click',()=>ctx.navigate('contribuicoes',{memberId:b.dataset.orgMember})));
 document.querySelectorAll('[data-org-performance]').forEach(b=>b.addEventListener('click',()=>ctx.navigate('member-performance',{memberId:b.dataset.orgPerformance})));
 const date=document.getElementById('org-date');
 if(date)date.addEventListener('change',()=>{selectedDate=date.value;update();});
 const selected=document.getElementById('org-member-filter');
 if(selected)selected.addEventListener('change',()=>{selectedMember=selected.value;const root=document.getElementById('org-content');if(root){root.innerHTML=contributionHtml();wire();}});
 const active=document.getElementById('org-my-activity');
 if(active)active.addEventListener('click',()=>perform({action:'activity'}));
 const form=document.getElementById('org-submit');
 if(form)form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;
  const data=new FormData(form),image=data.get('photo');
  let evidenceData=null;
  try{if(image&&image.size)evidenceData=await compress(image);}
  catch(err){return ctx.toast(err.message,true);}
  await perform({action:'submit',missionType:String(data.get('missionType')),note:String(data.get('note')||''),evidenceData});
 });
 const photo=document.getElementById('org-photo');
 if(photo)photo.addEventListener('change',()=>{const out=document.getElementById('org-photo-label');if(out)out.textContent=photo.files?.[0]?.name||'Nenhum print selecionado';});
 document.querySelectorAll('[data-org-review]').forEach(b=>b.addEventListener('click',async()=>{
  if(!window.confirm(b.dataset.status==='aprovado'?'Aprovar esta entrega RP?':'Rejeitar esta entrega RP?'))return;
  await perform({action:'review',id:b.dataset.orgReview,status:b.dataset.status});
 }));
 document.querySelectorAll('[data-org-evidence]').forEach(b=>b.addEventListener('click',async()=>{
  try{
   const result=await api(API+'?action=evidence&id='+encodeURIComponent(b.dataset.orgEvidence));
   if(!result.image)return ctx.toast('Sem imagem disponível.');
   ctx.openModal('<div class="modal-head"><h3>Comprovante de missão RP</h3><button type="button" class="modal-close" id="org-close-modal">×</button></div>'+
    '<div class="org-preview"><img alt="Comprovante de missão do roleplay" src="'+e(result.image)+'"></div>');
   const close=document.getElementById('org-close-modal');if(close)close.addEventListener('click',ctx.closeModal);
  }catch(err){ctx.toast(err.message,true);}
 }));
 const prod=document.getElementById('org-production');
 if(prod)prod.addEventListener('submit',async event=>{
  event.preventDefault();
  const value=new FormData(prod).get('productionChoice');
  if(!window.confirm('Registrar escolha da produção RP para este painel?'))return;
  await perform({action:'production',date:payload.date,productionChoice:String(value)});
 });
}
function render(view,context,params={}){
 ctx=context;mode=view;contextKey=view;payload=null;selectedDate=String(params.date||'');selectedMember=String(params.memberId||'');selectedRole=String(params.orgRole||'');
 const root=area();if(!root)return;
 const title=view==='hierarquia'?'Hierarquia da organização':view==='roster'?'Integrantes e resultados':'Metas e contribuições';
 const subtitle=view==='hierarquia'?'Cargos, atribuições e níveis de acesso por setor.':
 view==='roster'?'Perfis e evolução diária dos integrantes cadastrados.':
 'Sistema coletivo do QG, entregas diárias e evidências do roleplay.';
 root.innerHTML=shell(title,subtitle);
 update();
}
window.MafiaOrg={render,api,TITLES,ACCESS};
})();