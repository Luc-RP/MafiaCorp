// MafiaCorp • única fonte para cargos, responsabilidades e autorização de dados centrais.
export const ROLE_DEFS={
 admin_sistema:{label:'Administrador do Sistema',section:'Administração',access:100,summary:'Administrar o MafiaCorp sem ocupar qualquer cargo da organização RP.'},
 lider_01:{label:'Líder 01',section:'Comando Superior',access:100,summary:'Diretrizes, decisões finais, supervisão geral, promoções e conflitos internos.'},
 lider_02:{label:'Líder 02',section:'Comando Superior',access:100,summary:'Objetivos estratégicos, decisões da liderança, avaliação e promoções.'},
 lider_03:{label:'Líder 03',section:'Comando Superior',access:100,summary:'Diretrizes, decisões da liderança, avaliação e resolução interna.'},
 gerente_geral:{label:'Gerente Geral',section:'Supervisão',access:100,summary:'Supervisionar setores, metas, resultados, reuniões semanais e comunicação.'},
 gerente_farm:{label:'Gerente de Farm',section:'Produção e QG',access:65,summary:'Metas de 20%, missões do QG e do Noia, evolução, produção e estoque.'},
 gerente_acao:{label:'Gerente de Ação',section:'Ações',access:65,summary:'Coordenação da Elite, ações e dominações RP, treinamentos e avaliações.'},
 recrutamento:{label:'Responsável Recrutamentos',section:'Setores',access:50,summary:'Organizar e acompanhar o recrutamento de integrantes.'},
 inteligencia:{label:'Inteligência',section:'Setores',access:50,summary:'Analisar informações e apoiar o planejamento das operações RP.'},
 estrategista:{label:'Estrategista',section:'Setores',access:50,summary:'Planejar operações e estratégias do RP.'},
 logistica:{label:'Logística',section:'Apoio',access:50,summary:'Organizar recursos, preparação e disponibilidade de materiais e equipamentos RP.'},
 elite:{label:'Elite',section:'Equipe Especializada',access:50,summary:'Participar dos treinamentos e ações, apoiar o Gerente de Ação e orientar integrantes.'},
 membro:{label:'Membro',section:'Integrantes',access:25,summary:'Cumprir metas diárias quando ativo, participar das atividades e respeitar a hierarquia.'}
};
export const MISSION_POINTS={aeronave:10,caminhao:5,submarino:5,cargueiro:5};
export const MISSION_LABELS={aeronave:'Aeronave',caminhao:'Caminhão',submarino:'Submarino',cargueiro:'Cargueiro'};
const FULL=['identidade-visual','perfil','dashboard','hierarquia','contribuicoes','roster','rp-members','rp-missions','rp-goals','rp-map','rp-locations','rp-network','infographics','rp-backup','investigations','suspects','vehicles','addresses','contacts','associates','factions','evidence','operations','team','admin','reports','connections','audit','cleanup-local'];
const COMMON=['identidade-visual','perfil','dashboard','hierarquia','contribuicoes','roster'];
const views={
 admin_sistema:FULL,
 lider_01:FULL,lider_02:FULL,lider_03:FULL,
 gerente_geral:FULL,
 gerente_farm:[...COMMON,'rp-members','rp-missions','rp-goals','rp-locations','rp-map','vehicles','reports'],
 gerente_acao:[...COMMON,'rp-members','rp-missions','rp-goals','rp-map','operations','infographics','reports'],
 recrutamento:[...COMMON,'rp-members','rp-goals'],
 inteligencia:[...COMMON,'rp-map','infographics','investigations','suspects','factions','reports'],
 estrategista:[...COMMON,'rp-missions','rp-map','infographics','investigations','suspects','factions','reports'],
 logistica:[...COMMON,'rp-missions','rp-locations','rp-map','vehicles','addresses','rp-goals'],
 elite:[...COMMON,'rp-missions','rp-goals','rp-map'],
 membro:[...COMMON,'rp-goals']
};
export const LEADERS=new Set(['lider_01','lider_02','lider_03']);
export const ADMINS=new Set(['admin_sistema','lider_01','lider_02','lider_03','gerente_geral']);
export const ROLE_KEYS=Object.keys(ROLE_DEFS);
export const ASSIGNABLE_VIEWS=FULL.filter(v=>!['admin','cleanup-local','rp-backup'].includes(v));
export function orgRole(user){const key=typeof user==='string'?user:user?.org_role||user?.orgRole;return ROLE_DEFS[key]||user?.role_code===key?key:'membro';}
export function platformRoleFor(key){
 if(ADMINS.has(key))return 'admin';
 if(['gerente_farm','gerente_acao','estrategista','inteligencia','recrutamento','logistica'].includes(key))return 'investigador';
 return 'observador';
}
export function permissionsFor(user){
 const role=orgRole(user),def=ROLE_DEFS[role];
 const custom=!def&&user&&user.role_code===role;
 const systemAdmin=Boolean(user&&user.is_system_admin);
 let viewsForRole=def?views[role]:custom&&Array.isArray(user.role_views)?
    user.role_views.filter(v=>ASSIGNABLE_VIEWS.includes(v)):COMMON;
 viewsForRole=Array.from(new Set(['identidade-visual','perfil','dashboard','hierarquia','roster','contribuicoes',...viewsForRole]));
 const access=def?def.access:custom?Math.max(0,Math.min(95,Number(user.role_access)||25)):25;
 const label=def?.label||user?.role_label||'Integrante';
 const section=def?.section||user?.role_section||'Setores';
 const summary=def?.summary||user?.role_summary||'Cargo personalizado de RP';
 const isLeader=ADMINS.has(role),isStaff=isLeader||systemAdmin;
 return {orgRole:role,label,section,accessPercent:systemAdmin?100:access,
   description:summary,views:systemAdmin?FULL:viewsForRole,
   isSystemAdmin:systemAdmin,
   canViewAll:systemAdmin||isLeader||['gerente_geral','gerente_farm'].includes(role)||Boolean(custom&&user.role_can_view_all),
   canReview:systemAdmin||['lider_01','lider_02','lider_03','gerente_geral','gerente_farm'].includes(role),
   canSelfReview:systemAdmin||['lider_01','lider_02','lider_03'].includes(role),
   canManagePanel:systemAdmin||isLeader||role==='gerente_geral'||Boolean(custom&&user.role_can_manage_panel),
   canAssignRoles:isStaff,
   canManageAccounts:isStaff,
   canSubmit:role!=='admin_sistema'&&(!custom||user.role_can_submit!==false)};
}
export function permission(user,key){return Boolean(permissionsFor(user)[key]);}
export function businessDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}

// Catálogo novo, sem apagar os cargos históricos nem as contas vinculadas.
const ACTIVE_HIERARCHY=['lider_01','lider_02','lider_03','gerente_geral','recrutamento','estrategista','inteligencia','logistica','elite','membro'];
let catalogReady;
export function ensureHierarchyCatalog(db){
 if(!catalogReady){
  const rows=ACTIVE_HIERARCHY.map(code=>{
   const d=ROLE_DEFS[code],p=permissionsFor({org_role:code});
   return {code,label:d.label,section:d.section,summary:d.summary,access_percent:d.access,allowed_views:p.views,can_view_all:p.canViewAll,can_review:p.canReview,can_manage_panel:p.canManagePanel,can_submit:p.canSubmit,is_builtin:true};
  });
  catalogReady=db.query(`WITH catalog AS (INSERT INTO public.mc_org_roles(code,label,section,summary,access_percent,allowed_views,can_view_all,can_review,can_manage_panel,can_submit,is_builtin)
   SELECT code,label,section,summary,access_percent,allowed_views,can_view_all,can_review,can_manage_panel,can_submit,is_builtin FROM jsonb_to_recordset($1::jsonb) AS r(code varchar(32),label varchar(80),section varchar(60),summary varchar(500),access_percent smallint,allowed_views jsonb,can_view_all boolean,can_review boolean,can_manage_panel boolean,can_submit boolean,is_builtin boolean)
   ON CONFLICT(code) DO UPDATE SET label=EXCLUDED.label,section=EXCLUDED.section,summary=EXCLUDED.summary,access_percent=EXCLUDED.access_percent,allowed_views=EXCLUDED.allowed_views,can_view_all=EXCLUDED.can_view_all,can_review=EXCLUDED.can_review,can_manage_panel=EXCLUDED.can_manage_panel,can_submit=EXCLUDED.can_submit,is_builtin=EXCLUDED.is_builtin
   WHERE (mc_org_roles.label,mc_org_roles.section,mc_org_roles.summary,mc_org_roles.access_percent,mc_org_roles.allowed_views,mc_org_roles.can_view_all,mc_org_roles.can_review,mc_org_roles.can_manage_panel,mc_org_roles.can_submit,mc_org_roles.is_builtin) IS DISTINCT FROM (EXCLUDED.label,EXCLUDED.section,EXCLUDED.summary,EXCLUDED.access_percent,EXCLUDED.allowed_views,EXCLUDED.can_view_all,EXCLUDED.can_review,EXCLUDED.can_manage_panel,EXCLUDED.can_submit,EXCLUDED.is_builtin)
   RETURNING code)
   UPDATE public.mc_accounts SET role='admin',updated_at=now() WHERE org_role='gerente_geral' AND role<>'admin'`,[JSON.stringify(rows)]).catch(error=>{catalogReady=null;throw error;});
 }
 return catalogReady;
}

export const HIERARCHY_CAPACITY=Object.freeze({lider_01:1,lider_02:1,lider_03:1,gerente_geral:1,recrutamento:1,estrategista:1,inteligencia:1,logistica:1,elite:7,membro:14});
export async function lockHierarchyCapacity(client){
 await client.query("SELECT pg_advisory_xact_lock(hashtext('org4corp-hierarchy-capacity'))");
}
export async function roleHasVacancy(client,role,excludedId=null){
 const limit=HIERARCHY_CAPACITY[role];if(!limit)return true;
 const {rows}=await client.query("SELECT count(*)::int AS n FROM public.mc_accounts WHERE org_role=$1 AND ($2::uuid IS NULL OR id<>$2::uuid)",[role,excludedId]);
 return rows[0].n<limit;
}
