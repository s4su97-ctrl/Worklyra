const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const CFG=window.WORKLYRA_CONFIG||{},SB=(CFG.supabaseUrl||'').replace(/\/$/,''),ANON=CFG.supabaseAnonKey||'';
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let session=null;try{session=JSON.parse(localStorage.getItem('worklyra_session'))}catch{}
let me=null,company=null,membership=null,data={sites:[],materials:[],entries:[],requirements:[],attendance:[],files:[],members:[]};
const PREVIEW=false; /* Google/email login live. Phone OTP hidden until SMS provider setup. */
let theme=localStorage.getItem('worklyra_theme')||'light';document.body.classList.toggle('dark',theme==='dark');
let rolePreview=null,savedReal=null;
let guestMode=false;
let currentPage='attendance',calCursor=new Date(),selectedDate=today(),calPersonId='',logDate=today(),deptFilter='All',matDeptFilter='All';
const DEPARTMENTS=['Civil','Electrical','Plumbing','Fire','HVAC','ELV','MEP','Finishing','Interior','Mechanical','Survey','Safety','QA/QC','Planning','Store','Administration','General'];
const normDept=d=>d==='HVAC / MEP'?'HVAC':(DEPARTMENTS.includes(d)?d:'General');
const myDept=()=>normDept(me?.trade);
const DESIGNATIONS={Civil:['Site Engineer','Supervisor','Foreman','Labour'],Electrical:['Electrical Engineer','Supervisor','Electrician','Helper'],Plumbing:['Plumbing Engineer','Supervisor','Plumber','Helper'],Fire:['Fire Engineer','Supervisor','Technician','Helper'],HVAC:['HVAC Engineer','Supervisor','Technician','Helper'],ELV:['ELV Engineer','Supervisor','Technician','Helper'],MEP:['MEP Engineer','MEP Supervisor','Technician','Helper'],Finishing:['Finishing Engineer','Supervisor','Painter / Mason','Helper'],Interior:['Interior Designer','Site Supervisor','Carpenter','Helper'],Mechanical:['Mechanical Engineer','Supervisor','Fitter / Welder','Helper'],Survey:['Surveyor','Survey Engineer','Supervisor','Helper'],Safety:['Safety Officer','Safety Supervisor','Safety Steward','Helper'],'QA/QC':['QA/QC Engineer','Quality Inspector','Lab Technician','Helper'],Planning:['Planning Engineer','Billing Engineer','Quantity Surveyor','Document Controller'],Store:['Store Officer','Store Keeper','Store Assistant','Helper'],Administration:['Admin Officer','HR Executive','Accountant','Office Assistant'],General:['Project Manager','Project Engineer','Supervisor','Labour']};
const desigLevel=d=>/manager|officer/i.test(d||'')?'manager':/engineer|surveyor|designer|architect/i.test(d||'')?'engineer':/supervisor|foreman|inspector|keeper/i.test(d||'')?'supervisor':/contractor/i.test(d||'')?'contractor':'worker';
const HEAVY_TOOLS=['Tower crane','JCB / excavator','Crane / hydra','Level machine','Total station','Concrete mixer'];
const entryDept=e=>{const pre=String(e.work_done||'').split(' — ')[0].trim();if(DEPARTMENTS.includes(pre))return pre;const m=data.members.find(x=>x.user_id===e.worker_id);return normDept(m?.profiles?.trade)};
const deptMatch=(name,dept)=>{const o=ENTRY_OPTIONS[dept];if(!o)return false;const n=String(name||'').toLowerCase();return o.materials.some(x=>n.includes(x.toLowerCase().split(' / ')[0])||x.toLowerCase().includes(n))||(typeof STD_MATERIALS!=='undefined'&&(STD_MATERIALS[dept]||[]).some(x=>n===x.split('|')[0].toLowerCase()))};
const materialDept=m=>DEPARTMENTS.includes(m.department)?m.department:(DEPARTMENTS.find(d=>d!=='General'&&deptMatch(m.name,d))||'General');
const visibleMaterials=()=>isAdmin()?(matDeptFilter==='All'?data.materials:data.materials.filter(m=>materialDept(m)===matDeptFilter)):data.materials.filter(m=>materialDept(m)===myDept());
const visibleRequirements=()=>{const base=isAdmin()?(matDeptFilter==='All'?data.requirements:data.requirements.filter(r=>String(r.note||'').includes(matDeptFilter)||deptMatch(r.item,matDeptFilter))):data.requirements.filter(r=>String(r.note||'').includes(myDept())||deptMatch(r.item,myDept()));return base};
window.setDeptFilter=d=>{deptFilter=d;renderLog()};window.setMatDeptFilter=d=>{matDeptFilter=d;renderMaterial()};
const ROLE_LABEL={admin:'Company Admin',supervisor:'Supervisor',worker:'Labour',viewer:'Viewer'};
const matchStock=name=>{const n=String(name||'').toLowerCase().trim();if(!n)return null;
 return data.materials.find(m=>m.name.toLowerCase()===n)
  ||data.materials.find(m=>m.name.toLowerCase().includes(n)||n.includes(m.name.toLowerCase()))||null};
const exactStock=name=>data.materials.find(m=>m.name.toLowerCase()===String(name||'').toLowerCase().trim())||null;
function guestStockAdjust(mats,sign){const g=guestStore();g.materials=g.materials||[];
 for(const m of mats||[]){const baseName=m.material_name.replace(/ \(Make:.*\)$/,'');let s=g.materials.find(x=>x.name.toLowerCase()===baseName.toLowerCase());
  if(!s){s={name:baseName,unit:m.unit||'Nos',balance:0};g.materials.push(s)}
  s.balance=Number(s.balance||0)+sign*Number(m.qty||0)}
 saveGuestStore(g)}
const role=()=>membership?.role||'viewer',roleLabel=r=>ROLE_LABEL[r]||r||'Viewer',memberRoleLabel=m=>m?.role==='admin'?'Company Admin':(m?.job_role||m?.profiles?.job_role||roleLabel(m?.role)),isAdmin=()=>role()==='admin',isSuper=()=>['admin','supervisor'].includes(role()),canEdit=()=>['admin','supervisor','worker'].includes(role()),jobRole=()=>me?.job_role||membership?.job_role||roleLabel(role()),isPM=()=>role()==='supervisor'&&/^pm$/i.test(jobRole()),isEngineer=()=>role()==='supervisor'&&/^engineer$/i.test(jobRole()),isSiteEngineer=()=>role()==='supervisor'&&/site engineer/i.test(jobRole()),isSupervisorJob=()=>role()==='supervisor'&&/^supervisor$/i.test(jobRole()),canCreateEntry=()=>isSiteEngineer()||isSupervisorJob()||role()==='worker',canManageFiles=()=>isAdmin()||isPM()||isEngineer()||isSiteEngineer(),canEditMaterial=()=>isAdmin()||isPM()||isEngineer();
/* Log permissions: Labour/worker sees ONLY own work/log/attendance.
   Supervisor & above view team date log. Edit Admin only. */
const canViewLog=()=>isSuper()||role()==='worker',canEditLog=()=>isAdmin();
const visibleEntries=()=>{const base=isSuper()?data.entries:data.entries.filter(e=>e.worker_id===me?.id);return isAdmin()?(deptFilter==='All'?base:base.filter(e=>entryDept(e)===deptFilter)):base.filter(e=>entryDept(e)===myDept()||e.worker_id===me?.id)};
function toast(m){const t=$('#toast');t.textContent=m;t.classList.remove('hidden');setTimeout(()=>t.classList.add('hidden'),6500)}
async function api(path,opts={},base='/rest/v1'){
 if(rolePreview)throw new Error('Role preview — changes are not saved');
 if(PREVIEW)throw new Error('Preview mode — changes are not saved');
 if(guestMode)throw new Error('Guest mode — saved on this phone only');
 if(!SB||!ANON)throw new Error('Setup pending');
 const r=await fetch(SB+base+path,{...opts,headers:{apikey:ANON,Authorization:'Bearer '+(session?.access_token||ANON),'Content-Type':'application/json',...(opts.headers||{})}});
 const txt=await r.text();let body=null;try{body=txt?JSON.parse(txt):null}catch{body=txt}
 if(!r.ok){const e=new Error(body?.message||body?.msg||body?.error_description||body?.error||('Error '+r.status));e.status=r.status;throw e}
 return body;
}
const rest=(p,o)=>api(p,o,'/rest/v1'),auth=(p,o)=>api(p,o,'/auth/v1');
function saveSession(s){session=s;if(s)localStorage.setItem('worklyra_session',JSON.stringify(s));else localStorage.removeItem('worklyra_session')}
(function(){try{const hp=new URLSearchParams(location.hash.slice(1));if(hp.get('access_token')){const exp=Number(hp.get('expires_in')||3600);saveSession({access_token:hp.get('access_token'),refresh_token:hp.get('refresh_token'),expires_in:exp,expires_at:Math.floor(Date.now()/1000)+exp,token_type:hp.get('token_type'),provider_token:hp.get('provider_token')||undefined,provider_refresh_token:hp.get('provider_refresh_token')||undefined});
 if(hp.get('provider_token'))try{const sc=JSON.parse(localStorage.getItem('worklyra_sheet_sync_v1')||'{}');
  /* Only a Sheet-sync reconnect redirect may store a Sheets token;
     normal login provider_token has no spreadsheets scope. */
  if(sc.pending)localStorage.setItem('worklyra_google_sheets_token',JSON.stringify({token:hp.get('provider_token'),exp:Date.now()+exp*1000,scope:'https://www.googleapis.com/auth/spreadsheets'}))}catch{}
 history.replaceState(null,'',location.pathname+location.search)}else if(hp.get('error_description'))setTimeout(()=>toast(hp.get('error_description')),300)}catch{}})();
async function refreshSession(){
 if(!session?.refresh_token)return false;
 try{const s=await auth('/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})});
  if(s&&s.access_token){saveSession({...session,...s});return true}return false}
 catch(e){/* Network/transient failure must NOT log the user out.
   Only a real auth rejection (400/401 invalid grant) clears the session. */
  if(e.status===400||e.status===401)saveSession(null);return false}
}
const setMode=m=>{try{m?localStorage.setItem('worklyra_mode',m):localStorage.removeItem('worklyra_mode')}catch{}};
const getMode=()=>{try{return localStorage.getItem('worklyra_mode')}catch{return null}};
async function ensureProfile(name,employeeId){
 const u=session.user;
 const rows=await rest(`/profiles?id=eq.${u.id}&select=*`);
 if(rows&&rows[0]){me=rows[0];
  const patch={};if(name&&name!==me.full_name)patch.full_name=name;
  if(employeeId&&employeeId!==me.employee_id)patch.employee_id=employeeId;
  if(Object.keys(patch).length){await rest(`/profiles?id=eq.${u.id}`,{method:'PATCH',body:JSON.stringify(patch)});me={...me,...patch}}
  return}
 await rest('/profiles',{method:'POST',headers:{Prefer:'return=representation'},
  body:JSON.stringify({id:u.id,email:u.email||(u.phone?u.phone+'@phone.worklyra.local':u.id+'@worklyra.local'),full_name:name||u.user_metadata?.full_name||u.user_metadata?.name||(u.email?u.email.split('@')[0]:u.phone||'Member'),employee_id:employeeId||u.user_metadata?.employee_id||null})});
 const r2=await rest(`/profiles?id=eq.${u.id}&select=*`);me=r2[0];
}
async function loadMembership(){
 const rows=await rest(`/memberships?user_id=eq.${session.user.id}&select=*,companies(*)&order=created_at.asc`);
 const approved=rows.find(r=>r.status==='approved'),pending=rows.find(r=>r.status==='pending');
 membership=approved||pending||null;company=membership?.companies||null;
 return rows;
}
async function loadData(){
 const cid=company.id,q=`company_id=eq.${cid}`;
 const [sites,materials,entries,requirements,attendance,files,members]=await Promise.all([
  rest(`/sites?${q}&select=*&order=name`),rest(`/materials?${q}&select=*&order=name`),
  rest(`/daily_entries?${q}&entry_date=gte.${addDays(today(),-370)}&select=*,entry_materials(*),entry_machines(*),profiles!daily_entries_worker_id_fkey(full_name,employee_id),sites(name)&order=entry_date.desc,created_at.desc&limit=2000`),
  rest(`/requirements?${q}&select=*,profiles!requirements_requested_by_fkey(full_name,employee_id),sites(name)&order=created_at.desc`),
  rest(`/attendance?${q}&select=*,profiles!attendance_worker_id_fkey(full_name,employee_id),sites(name)&order=att_date.desc&limit=2000`),
  rest(`/files?${q}&select=*,file_targets(*),sites(name)&order=created_at.desc`),
  rest(`/memberships?${q}&select=*,profiles!memberships_user_id_fkey(full_name,email,employee_id,job_role,trade,experience_years,work_knowledge,skills,tools_known,safety_knowledge,preferred_work)&order=created_at.asc`).catch(()=>rest(`/memberships?${q}&select=*,profiles!memberships_user_id_fkey(full_name,email,employee_id)&order=created_at.asc`))]);
 data={sites,materials,entries,requirements,attendance,files,members};
}
const memberName=id=>data.members.find(m=>m.user_id===id)?.profiles?.full_name||'';
const memberEmp=id=>data.members.find(m=>m.user_id===id)?.employee_id||data.members.find(m=>m.user_id===id)?.profiles?.employee_id||'';
const idBadge=id=>memberEmp(id)?` <span class="pill">ID ${esc(memberEmp(id))}</span>`:'';
function show(view){['welcomeView','designationView','accessView','onboardingView','setupView','appView'].forEach(v=>{const el=$('#'+v);if(el)el.classList.toggle('hidden',v!==view)})}


/* Guest / Self mode: no registration, phone localStorage only. */
const GUEST_KEY='worklyra_guest_v1';
function guestStore(){try{return JSON.parse(localStorage.getItem(GUEST_KEY))||{name:'Guest',dept:'General',attendance:{},entries:[]}}catch{return{name:'Guest',dept:'General',attendance:{},entries:[]}}}
function saveGuestStore(g){localStorage.setItem(GUEST_KEY,JSON.stringify(g))}
function loadGuestData(){
 const g=guestStore();
 me={id:'guest-self',full_name:g.name||'Guest',email:'Attendance & log only · this phone',job_role:g.role||'Guest',trade:g.dept||'General',designation:g.designation||g.role||'Guest'};
 company={id:'guest-company',name:'Attendance & log only',invite_code:''};
 membership={id:'guest-m',user_id:me.id,role:'worker',status:'approved',job_role:me.job_role};
 data={sites:[{id:'guest-site',name:'My site'}],materials:(g.materials||[]).map((m,i)=>({id:'guest-mat-'+i,...m})),requirements:[],files:[],
  members:[{id:'guest-m',user_id:me.id,role:'worker',status:'approved',profiles:{full_name:me.full_name,email:me.email,job_role:me.job_role,trade:me.trade}}],
  attendance:Object.entries(g.attendance||{}).map(([d,a])=>({id:'guest-a-'+d,worker_id:me.id,site_id:'guest-site',att_date:d,mark:a.mark,area:a.note||'',status:'approved',sites:{name:'My site'}})),
  entries:(g.entries||[]).map(e=>({...e,worker_id:me.id,site_id:'guest-site',approval:'approved',profiles:{full_name:me.full_name},sites:{name:'My site'}})),workerDays:g.workerDays||{}};
 currentPage='attendance';
}
function startGuest(){guestMode=true;setMode('guest');rolePreview=null;localStorage.setItem('worklyra_guest_active','1');localStorage.setItem('worklyra_welcome_seen','1');loadGuestData();renderApp();show('appView');switchTab('attendance');toast('Attendance & log only · saved on this phone')}
function exitGuest(){guestMode=false;localStorage.removeItem('worklyra_guest_active');me=company=membership=null;openDesignation()}
function guestLogText(){
 const g=guestStore();
 const att=Object.entries(g.attendance||{}).sort().map(([d,a])=>`- ${d}: ${a.mark}${a.note?' · '+a.note:''}`).join('\n')||'- None';
 const ent=(g.entries||[]).map(e=>`- ${e.entry_date} · ${e.block||''} ${e.area||''}: ${e.work_done} (${e.work_status}, manpower ${e.manpower})${(e.entry_materials||[]).length?' · Materials: '+e.entry_materials.map(m=>m.material_name+' '+m.qty+m.unit).join(', '):''}${e.remarks?' · '+e.remarks:''}`).join('\n')||'- None';
 return `WORKLYRA GUEST LOG — ${g.name||'Guest'} · ${g.dept||'General'}\nExported: ${today()}\n\nAttendance\n${att}\n\nWork log\n${ent}`;
}
window.guestExport=async()=>{const text=guestLogText();
 try{if(navigator.share){await navigator.share({title:'Worklyra Guest Log',text});return}}catch{}
 try{await navigator.clipboard.writeText(text);toast('Guest log copied')}catch{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download=`worklyra-guest-log-${today()}.txt`;a.click();toast('Guest log downloaded')}};
window.guestClear=()=>{if(!confirm('Clear all guest attendance and work log from this phone?'))return;
 localStorage.removeItem(GUEST_KEY);loadGuestData();rendered.clear();renderApp();switchTab('settings');toast('Guest data cleared')};
window.guestSaveProfile=()=>{const g=guestStore();g.name=$('#guestName').value.trim()||'Guest';g.dept=$('#guestDept').value;saveGuestStore(g);loadGuestData();rendered.clear();renderApp();switchTab('settings');toast('Saved on this phone')};
window.exitGuest=exitGuest;

function loadDemo(){
 const d=n=>{const x=new Date();x.setDate(x.getDate()-n);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
 me={id:'demo-admin',full_name:'Shameem KC',email:'preview@worklyra.local',employee_id:'29491',job_role:'Company Admin'};
 company={id:'demo-company',name:'Demo Company',invite_code:'DEMO26'};
 membership={id:'demo-m1',user_id:me.id,role:'admin',status:'approved',employee_id:'29491'};
 const members=[
  {id:'demo-m1',user_id:'demo-admin',role:'admin',status:'approved',employee_id:'29491',profiles:{full_name:'Shameem KC',email:'preview@worklyra.local',employee_id:'29491',job_role:'Company Admin',trade:'General',experience_years:'5-10 years',work_knowledge:'Expert',skills:['Supervision','Measurement'],tools_known:['Hand tools'],safety_knowledge:'Good',preferred_work:'Supervision'}},
  {id:'demo-m2',user_id:'demo-w1',role:'supervisor',status:'approved',employee_id:'1002',profiles:{full_name:'Arun Kumar',email:'arun@demo.local',employee_id:'1002',job_role:'Supervisor',trade:'Electrical',experience_years:'5-10 years',work_knowledge:'Good',skills:['Wiring','DB work','Testing'],tools_known:['Multimeter','Drill machine'],safety_knowledge:'Good',preferred_work:'Supervision'}},
  {id:'demo-m3',user_id:'demo-w2',role:'worker',status:'approved',employee_id:'1003',profiles:{full_name:'Nimal Raj',email:'nimal@demo.local',employee_id:'1003',job_role:'Labour',trade:'Electrical',experience_years:'1-3 years',work_knowledge:'Basic',skills:['Light fixing','Conduit laying','Helper work'],tools_known:['Drill machine','Ladder'],safety_knowledge:'Basic',preferred_work:'Light fixing'}},
  {id:'demo-m4',user_id:'demo-w3',role:'worker',status:'approved',employee_id:'1004',profiles:{full_name:'Sourav Das',email:'sourav@demo.local',employee_id:'1004',job_role:'Labour',trade:'Civil',experience_years:'3-5 years',work_knowledge:'Good',skills:['Plastering','Block work','Tiling'],tools_known:['Cutting machine','Scaffold'],safety_knowledge:'Good',preferred_work:'Plastering'}},
  {id:'demo-m5',user_id:'demo-w4',role:'worker',status:'pending',employee_id:'1005',profiles:{full_name:'New Worker',email:'new@demo.local',employee_id:'1005'}}];
 const sites=[{id:'demo-site1',name:'GMC Kasaragod',location:'Kasaragod'},{id:'demo-site2',name:'Teachers Quarters',location:'Kasaragod'}];
 const attendance=[];
 for(let i=0;i<12;i++){attendance.push({id:'demo-a'+i,worker_id:'demo-admin',site_id:'demo-site1',att_date:d(i),mark:i===3?'half':i===6?'absent':'present',status:'approved',in_time:'08:30:00',out_time:'17:30:00',area:'Girls Hostel',sites:{name:'GMC Kasaragod'}})}
 attendance.push({id:'demo-ap1',worker_id:'demo-w2',site_id:'demo-site1',att_date:d(0),mark:'present',status:'pending',in_time:'08:40:00',out_time:null,area:'2nd floor',sites:{name:'GMC Kasaragod'}});
 attendance.push({id:'demo-ap2',worker_id:'demo-w3',site_id:'demo-site1',att_date:d(0),mark:'present',status:'approved',in_time:'08:35:00',out_time:null,area:'3rd floor',sites:{name:'GMC Kasaragod'}});
 data={sites,members,attendance,
  materials:[{id:'demo-mat1',name:'Tube Light 20W',unit:'Nos',balance:514,low_threshold:50},{id:'demo-mat2',name:'Ceiling Fan',unit:'Nos',balance:91,low_threshold:20},{id:'demo-mat3',name:'Tube Light 10W',unit:'Nos',balance:2,low_threshold:10},{id:'demo-mat4',name:'2.5 Sq.mm Wire',unit:'Mtr',balance:320,low_threshold:100},{id:'demo-mat5',name:'Tube Light 40W',unit:'Nos',balance:51,low_threshold:10},{id:'demo-mat6',name:'6-way TPN DB (40A FP, 30mA RCCB)',unit:'Nos',balance:0,low_threshold:2},{id:'demo-mat7',name:'12-way SPN DB',unit:'Nos',balance:1,low_threshold:2},{id:'demo-mat8',name:'4-way TPN DB',unit:'Nos',balance:3,low_threshold:2},{id:'demo-mat9',name:'8-way TPN DB',unit:'Nos',balance:2,low_threshold:2},{id:'demo-mat10',name:'1-way Switch 6A',unit:'Nos',balance:240,low_threshold:50},{id:'demo-mat11',name:'1-way Switch 10A',unit:'Nos',balance:96,low_threshold:50},{id:'demo-mat12',name:'2-way Switch 6A',unit:'Nos',balance:58,low_threshold:20},{id:'demo-mat13',name:'6A Socket',unit:'Nos',balance:108,low_threshold:20},{id:'demo-mat14',name:'1.5 Sq.mm Wire',unit:'Mtr',balance:180,low_threshold:50},{id:'demo-mat15',name:'Ceiling Rose',unit:'Nos',balance:867,low_threshold:50},{id:'demo-mat16',name:'6 Module Plate',unit:'Nos',balance:48,low_threshold:10},{id:'demo-mat17',name:'8 Module Plate',unit:'Nos',balance:153,low_threshold:10}],
  entries:[
   {id:'demo-e1',site_id:'demo-site1',worker_id:'demo-w2',entry_date:d(0),block:'A Block',area:'2nd floor',work_done:'Tube light fixing and DB dressing completed in 6 rooms.',work_status:'Ongoing',manpower:4,remarks:'Sample entry',approval:'pending',profiles:{full_name:'Nimal Raj',employee_id:'1003'},sites:{name:'GMC Kasaragod'},entry_materials:[{material_name:'Tube Light 20W',qty:12,unit:'Nos'}],entry_machines:[{machine_name:'Drill machine'},{machine_name:'Ladder'}]},
   {id:'demo-e2',site_id:'demo-site1',worker_id:'demo-admin',entry_date:d(1),block:'B Block',area:'3rd floor',work_done:'Ceiling rose fixing and wiring check completed.',work_status:'Completed',manpower:3,remarks:'',approval:'approved',profiles:{full_name:'Shameem KC',employee_id:'29491'},sites:{name:'GMC Kasaragod'},entry_materials:[{material_name:'Ceiling Rose',qty:16,unit:'Nos'}],entry_machines:[{machine_name:'Multimeter'}]},
   {id:'demo-e3',site_id:'demo-site2',worker_id:'demo-w3',entry_date:d(2),block:'TQ Block',area:'Ground floor',work_done:'DB fixing and cable termination in progress.',work_status:'Ongoing',manpower:2,remarks:'',approval:'approved',profiles:{full_name:'Sourav Das',employee_id:'1004'},sites:{name:'Teachers Quarters'},entry_materials:[{material_name:'2.5 Sq.mm Wire',qty:45,unit:'Mtr'}],entry_machines:[{machine_name:'Crimping tool'}]},
   {id:'demo-e4',site_id:'demo-site1',worker_id:'demo-w1',entry_date:d(5),block:'A Block',area:'1st floor',work_done:'Switch board fixing and circuit testing completed.',work_status:'Completed',manpower:3,remarks:'',approval:'approved',profiles:{full_name:'Arun Kumar',employee_id:'1002'},sites:{name:'GMC Kasaragod'},entry_materials:[{material_name:'Tube Light 20W',qty:8,unit:'Nos'}],entry_machines:[{machine_name:'Multimeter'}]},
   {id:'demo-e5',site_id:'demo-site1',worker_id:'demo-w2',entry_date:d(9),block:'B Block',area:'2nd floor',work_done:'Fan hook checking and ceiling rose wiring.',work_status:'Completed',manpower:2,remarks:'',approval:'approved',profiles:{full_name:'Nimal Raj',employee_id:'1003'},sites:{name:'GMC Kasaragod'},entry_materials:[{material_name:'Ceiling Rose',qty:10,unit:'Nos'}],entry_machines:[{machine_name:'Ladder'}]},
   {id:'demo-e6',site_id:'demo-site2',worker_id:'demo-admin',entry_date:d(14),block:'TQ Block',area:'1st floor',work_done:'DB charging and load checking completed.',work_status:'Completed',manpower:2,remarks:'',approval:'approved',profiles:{full_name:'Shameem KC',employee_id:'29491'},sites:{name:'Teachers Quarters'},entry_materials:[{material_name:'2.5 Sq.mm Wire',qty:30,unit:'Mtr'}],entry_machines:[{machine_name:'Multimeter'}]},
   {id:'demo-e7',site_id:'demo-site1',worker_id:'demo-w3',entry_date:d(21),block:'A Block',area:'Ground floor',work_done:'Tube light fixing in passage area.',work_status:'Completed',manpower:3,remarks:'',approval:'approved',profiles:{full_name:'Sourav Das',employee_id:'1004'},sites:{name:'GMC Kasaragod'},entry_materials:[{material_name:'Tube Light 20W',qty:14,unit:'Nos'}],entry_machines:[{machine_name:'Drill machine'}]},
   {id:'demo-e8',site_id:'demo-site1',worker_id:'demo-admin',entry_date:d(30),block:'B Block',area:'Ground floor',work_done:'Material stock checking and site cleaning.',work_status:'Completed',manpower:2,remarks:'One month history sample',approval:'approved',profiles:{full_name:'Shameem KC',employee_id:'29491'},sites:{name:'GMC Kasaragod'},entry_materials:[],entry_machines:[]}],
  requirements:[
   {id:'demo-r1',item:'Extension rod 2m',qty:'17 Nos',note:'For hall fans',status:'pending',profiles:{full_name:'Shameem KC'},sites:{name:'GMC Kasaragod'}},
   {id:'demo-r2',item:'Tube Light 10W',qty:'25 Nos',note:'Stock low',status:'approved',profiles:{full_name:'Arun Kumar'},sites:{name:'GMC Kasaragod'}}],
  files:[
   {id:'demo-f1',title:'Girls Hostel Electrical Drawing',category:'Drawing',file_name:'GH-Electrical-GFC.pdf',size_bytes:2450000,created_at:d(1),expires_at:d(-6),status:'active',sites:{name:'GMC Kasaragod'},file_targets:[{user_id:'demo-w2',downloaded_at:d(0)},{user_id:'demo-w3',downloaded_at:null}]},
   {id:'demo-f2',title:'Safety Instructions',category:'Safety',file_name:'Safety.pdf',size_bytes:320000,created_at:d(3),expires_at:d(-4),status:'erased',erase_reason:'all downloaded',sites:{name:'GMC Kasaragod'},file_targets:[{user_id:'demo-w2',downloaded_at:d(2)}]}]};
 currentPage='attendance';
}
let _bootRetried=false;
async function boot(){
 if(!session&&localStorage.getItem('worklyra_guest_active')==='1'){startGuest();return}
 if(PREVIEW){loadDemo();renderApp();show('appView');return}
 if(!SB||!ANON){$('#setupNotice').classList.remove('hidden');openDesignation();return}
 if(!session){
  /* Returning user: never dump them back on designation.
     Admin/team mode -> straight to Google access page; guest handled above. */
  if(getMode()==='cloud'||localStorage.getItem('worklyra_welcome_seen')==='1'&&pendingFlow()?.role==='Company Admin'){
   openAccess({role:'Company Admin'});return}
  localStorage.getItem('worklyra_welcome_seen')==='1'?openDesignation():show('welcomeView');return}
 try{
  if(session.expires_at&&session.expires_at*1000<Date.now()+60000)await refreshSession();
  const u=await auth('/user');session.user=u;saveSession(session);setMode('cloud');localStorage.setItem('worklyra_welcome_seen','1');
  await ensureProfile();
  await loadMembership();
  const _pend=pendingFlow();
  if(membership&&membership.status==='approved'){clearPendingFlow();await loadData();renderApp();show('appView');return}
  if(_pend&&_pend.role&&_pend.role!=='Company Admin'){openAccess(_pend);return}
  if(!me.onboarding_completed){openOnboarding();return}
  if(!membership||membership.status!=='approved'){
   $('#setupUser').textContent=me.full_name+' · '+me.email+(me.employee_id?' · ID '+me.employee_id:'');
   const _adm=me.job_role==='Company Admin';
   $('#createCompanyForm').classList.toggle('hidden',!_adm);
   $('#joinCompanyForm').classList.toggle('hidden',_adm);
   if(_adm){$('#createCompanyForm').companyName.value=me.company_name||'';$('#createCompanyForm').siteName.value=me.site_name||''}
   else{$('#joinCompanyForm').inviteCode.value=me.company_invite_code||'';const _sel=$('#joinCompanyForm').role;[..._sel.options].forEach(o=>{if(o.text===me.job_role)_sel.value=o.value})}
   const _pend=membership&&membership.status==='pending';$('#pendingBox').classList.toggle('hidden',!_pend);if(_pend){$('#createCompanyForm').classList.add('hidden');$('#joinCompanyForm').classList.add('hidden')}
   show('setupView');return;
  }
  await loadData();renderApp();show('appView');
 }catch(e){if(!_bootRetried&&await refreshSession()){_bootRetried=true;return boot()}
  toast('Load failed: '+e.message);
  /* Session kept (network etc.): stay on a retry screen, not designation. */
  if(session||getMode()==='cloud')openAccess({role:'Company Admin'});else openDesignation()}
}
const _isNative=()=>!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());
$('#googleLogin').onclick=async()=>{
 // In the Android app, Google blocks OAuth inside WebViews, so open the
 // system browser (Custom Tab) and bounce back via auth-callback.html ->
 // com.worklyra.app://auth-callback deep link (handled below).
 const redirect=_isNative()?'https://s4su97-ctrl.github.io/Worklyra/auth-callback.html':location.origin+location.pathname;
 const url=SB+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(redirect);
 if(_isNative()&&window.Capacitor.Plugins&&window.Capacitor.Plugins.Browser){try{await window.Capacitor.Plugins.Browser.open({url});return}catch{}}
 location.href=url;
};
if(_isNative()&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App){
 const _handleAuthUrl=u=>{try{
  const hash=String(u||'').split('#')[1];if(!hash)return;
  const hp=new URLSearchParams(hash);
  if(hp.get('access_token')){
   saveSession({access_token:hp.get('access_token'),refresh_token:hp.get('refresh_token'),expires_in:hp.get('expires_in'),token_type:hp.get('token_type'),provider_token:hp.get('provider_token')||undefined});
   if(window.Capacitor.Plugins.Browser)window.Capacitor.Plugins.Browser.close().catch(()=>{});
   boot();
  }else if(hp.get('error_description'))toast(hp.get('error_description'));
 }catch{}};
 window.Capacitor.Plugins.App.addListener('appUrlOpen',e=>_handleAuthUrl(e&&e.url));
 window.Capacitor.Plugins.App.getLaunchUrl().then(r=>{if(r&&r.url)_handleAuthUrl(r.url)}).catch(()=>{});
}
async function redeemPasskey(shareId,passkey){
 const flow=pendingFlow()||firstFlow;
 if(!shareId||!passkey){toast('Enter share ID and passkey');return false}
 if(!session||!session.access_token){savePendingFlow({...flow,shareId:shareId.trim().toUpperCase()});toast('Sign in with Google to open secure access');$('#adminAccessBox').classList.remove('hidden');$('#passkeyNote').textContent='After Google sign-in you will come back here. Enter the passkey again to open access.';return false}
 try{const r=await api('/admin-passkey',{method:'POST',body:JSON.stringify({action:'redeem',share_id:shareId.trim().toUpperCase(),passkey,role:flow.role,trade:flow.dept||null,designation:flow.designation||flow.role})},'/functions/v1');
  clearPendingFlow();toast((flow.role||'Role')+' access open · '+(r.company_name||'company'));_bootRetried=false;await boot();return true;
 }catch(e){toast(e.message);return false}
}
$('#passkeyLogin').onclick=()=>redeemPasskey($('#passkeyCompany').value,$('#passkeyValue').value);
$('#passkeyJoinForm').addEventListener('submit',async e=>{e.preventDefault();firstFlow={role:'Company Admin'};savePendingFlow(firstFlow);const f=new FormData(e.target);
 if(await redeemPasskey(String(f.get('shareId')||''),String(f.get('passkey')||'')))e.target.reset()});
async function logout(){if(guestMode)return exitGuest();if(PREVIEW)return toast('Preview mode');try{await auth('/logout',{method:'POST'})}catch{}saveSession(null);try{localStorage.removeItem('worklyra_google_sheets_token')}catch{}setMode(null);clearPendingFlow();me=company=membership=null;openDesignation()}
$('#setupLogout').onclick=logout;$('#refreshSetup').onclick=boot;
$('#createCompanyForm').addEventListener('submit',async e=>{
 e.preventDefault();const f=new FormData(e.target),btn=e.target.querySelector('button[type=submit],button.primary,button');
 const label=btn?btn.textContent:'';if(btn){btn.disabled=true;btn.textContent='Creating…'}
 try{if(membership&&membership.status==='approved'){toast('Company already exists · opening app');await boot();return}await rest('/rpc/create_company',{method:'POST',body:JSON.stringify({p_name:String(f.get('companyName')||'').trim(),p_site_name:String(f.get('siteName')||'').trim()||null,p_employee_id:me.employee_id||null})});
  me.job_role='Company Admin';
  try{await rest(`/profiles?id=eq.${me.id}`,{method:'PATCH',body:JSON.stringify({job_role:'Company Admin'})})}catch{}
  toast('Company created · you are Company Admin');_bootRetried=false;await boot()}catch(err){toast('Company create failed: '+err.message)}
 finally{if(btn){btn.disabled=false;btn.textContent=label}}
});
$('#joinCompanyForm').addEventListener('submit',async e=>{
 e.preventDefault();const f=new FormData(e.target);
 try{await rest('/rpc/join_company',{method:'POST',body:JSON.stringify({p_invite_code:String(f.get('inviteCode')).trim().toUpperCase(),p_role:f.get('role'),p_employee_id:me.employee_id||null})});
  toast('Join request sent · waiting for admin approval');boot()}catch(err){toast(err.message)}
});
const RENDER={attendance:()=>renderAttendance(),log:()=>renderLog(),material:()=>renderMaterial(),files:()=>renderFiles(),settings:()=>renderSettings()};
const rendered=new Set();
function renderPage(name,force){if(force||!rendered.has(name)){RENDER[name]();rendered.add(name)}}
function renderApp(){
 $('#siteLine').textContent=data.sites.length?data.sites[0].name+(data.sites.length>1?' +'+(data.sites.length-1):''):'No site yet';
 $('#companyLine').textContent=company.name;
 $('#helloLine').textContent='Hello, '+String(me.full_name||'').split(' ')[0]+'!';
 $('#newEntryBtn').style.display=canCreateEntry()&&data.sites.length?'':'none';
 rendered.clear();renderPage(currentPage,true);switchTab(currentPage);
}
async function reload(page){await loadData();renderApp();if(page)switchTab(page)}
const PAGES=['attendance','log','material','files','settings'];
const PAGE_LABEL={attendance:'Attendance',log:'Log',material:'Material',files:'Files',settings:'Settings'};
const PAGE_ICON={attendance:'calendar-check',log:'clipboard-list',material:'package',files:'folder-open',settings:'settings'};
const visiblePages=()=>guestMode?['attendance','log','settings']:PAGES;
function setTrack(px=0){const i=PAGES.indexOf(currentPage);$('#slidesTrack').style.transform=`translateX(calc(${-i*100}% + ${px}px))`}
function buildBottomNav(){const pages=visiblePages();if($('#bottomNav').dataset.pages===pages.join(','))return;$('#bottomNav').dataset.pages=pages.join(',');
 $('#bottomNav').innerHTML=pages.map((p,i)=>`<button type="button" class="bottom-nav-item" data-nav="${p}" aria-label="${PAGE_LABEL[p]}"><img class="ic" src="icons/${PAGE_ICON[p]}.svg" alt="" aria-hidden="true" loading="lazy"><span>${PAGE_LABEL[p]}</span></button>`).join('')}
function switchTab(name){if(guestMode&&!visiblePages().includes(name))name='attendance';if(!PAGES.includes(name))name=PAGES[0];currentPage=name;buildBottomNav();renderPage(name);const sl=$('#slides');if(sl){sl.scrollLeft=0;sl.scrollTop=0}
 $('#slidesTrack').style.transition='transform .32s cubic-bezier(.25,.8,.3,1)';setTrack();
 $$('#bottomNav .bottom-nav-item').forEach(b=>{const on=b.dataset.nav===name;b.classList.toggle('active',on);b.setAttribute('aria-current',on?'page':'false')});
 const pg=$('#tab-'+name);if(pg){pg.scrollTop=0;pg.scrollLeft=0}}
window.switchTab=switchTab;
$('#bottomNav').addEventListener('click',e=>{const b=e.target.closest('[data-nav]');if(b)switchTab(b.dataset.nav)});
/* Page change: bottom buttons only — swipe/drag navigation disabled (accidental slides). */
/* Attendance calendar */
const fmtDate=(y,m,d)=>`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
function renderAttendance(){
 calPersonId=me.id;
 const y=calCursor.getFullYear(),m=calCursor.getMonth(),first=new Date(y,m,1).getDay(),dim=new Date(y,m+1,0).getDate();
 const byDate={};data.attendance.filter(a=>a.worker_id===me.id).forEach(a=>byDate[a.att_date]=a);
 let cells='';for(let i=0;i<first;i++)cells+='<span class="cal-day blank"></span>';
 for(let d=1;d<=dim;d++){const ds=fmtDate(y,m,d),a=byDate[ds];
  cells+=`<button type="button" class="cal-day ${a?a.mark:''} ${ds===today()?'today':''} ${ds===selectedDate?'selected':''} ${ds>today()?'future':''}" ${ds>today()?'disabled':''} onclick="selectCalDate('${ds}')">${d}</button>`}
 const sel=byDate[selectedDate];
 $('#tab-attendance').innerHTML=`<div class="cal-card"><div class="cal-head">
  <button class="cal-nav" onclick="moveMonth(-1)">‹</button><h3>${calCursor.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</h3><button class="cal-nav" onclick="moveMonth(1)" ${(y>new Date().getFullYear()||(y===new Date().getFullYear()&&m>=new Date().getMonth()))?'disabled':''}>›</button></div>
  <div class="cal-week">${['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>`<span>${d}</span>`).join('')}</div>
  <div class="cal-grid">${cells}</div>
  <div class="cal-actions" style="margin-top:14px"><button class="btn-present" onclick="markAttendance('present')">Present</button><button class="btn-absent" onclick="markAttendance('absent')">Absent</button><button class="btn-half" onclick="markAttendance('half')">Half-day</button></div>
  <label style="margin-top:10px">Note <span class="tiny">(optional)</span><input id="attNote" value="${esc(sel?.area||'')}" placeholder="Reason / time / anything"></label>
  </div>`;
}
window.moveMonth=d=>{calCursor=new Date(calCursor.getFullYear(),calCursor.getMonth()+d,1);renderAttendance()};
window.setCalPerson=id=>{calPersonId=id;renderAttendance()};
window.selectCalDate=ds=>{selectedDate=ds;renderAttendance()};
window.markAttendance=async mark=>{
 if(guestMode){const g=guestStore();g.attendance[selectedDate]={mark,note:$('#attNote')?.value||''};saveGuestStore(g);loadGuestData();renderAttendance();toast('Saved on this phone');return}
 try{const now=new Date().toTimeString().slice(0,8);
  await rest('/attendance?on_conflict=company_id,worker_id,att_date',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},
   body:JSON.stringify({company_id:company.id,site_id:data.sites[0]?.id||null,worker_id:me.id,att_date:selectedDate,area:$('#attNote')?.value||'',mark,in_time:mark==='absent'?null:now,status:isAdmin()?'approved':'pending'})});
  toast(isAdmin()?'Saved':'Marked · waiting for approval');reload('attendance');if(window.syncSoon)syncSoon();
 }catch(e){toast(e.message)}};
window.decideAttendance=async(id,status)=>{try{await rest(`/attendance?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({status})});reload('attendance')}catch(e){toast(e.message)}};
window.correctAttendance=async id=>{try{await rest(`/attendance?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({mark:'half',status:'approved'})});reload('attendance')}catch(e){toast(e.message)}};
/* Entries */
function entryCard(e){const mats=(e.entry_materials||[]).map(m=>`${esc(m.material_name)} ${m.qty}${esc(m.unit)}`).join(' · ');
 const macs=(e.entry_machines||[]).map(m=>esc(m.machine_name)).join(', ');
 return `<article class="card compact"><div class="row between"><h3>${esc(e.block||'')} ${esc(e.area||'')}</h3><span class="pill ${e.approval}">${e.approval}</span></div>
 <p class="meta">${e.entry_date} · ${esc(e.profiles?.full_name||'')}${e.profiles?.employee_id?' · ID '+esc(e.profiles.employee_id):''} · ${esc(e.work_status)} · Manpower ${e.manpower}</p>
 <p class="work">${esc(e.work_done)}</p>
 ${mats?`<p class="meta">${mats}</p>`:''}${macs?`<p class="meta">${macs}</p>`:''}${stripWorkerNames(e.remarks)?`<p class="meta">${esc(stripWorkerNames(e.remarks))}</p>`:''}
 ${(canEditLog()||guestMode)?`<div class="row">${!guestMode&&e.approval==='pending'?`<button class="primary small-btn" onclick="decideEntry('${e.id}','approved')">Approve & deduct</button><button class="danger small-btn" onclick="decideEntry('${e.id}','rejected')">Reject</button>`:''}<button class="small-btn" onclick="editEntry('${e.id}')"><img class="ic" src="icons/pencil.svg" alt="">Edit</button><button class="danger small-btn" onclick="deleteEntry('${e.id}')">Delete</button></div>`:''}</article>`}
function statusStrip(){return data.sites.map(site=>{const es=data.entries.filter(e=>e.site_id===site.id&&e.approval==='approved');
 const done=es.filter(e=>e.work_status==='Completed').length,pct=es.length?Math.round(done/es.length*100):0;
 return `<div class="status-chip"><b>${esc(site.name)}</b><span>${pct}% done</span><div class="progress"><i style="width:${pct}%"></i></div></div>`}).join('')}
function logDayLabel(ds){const d=new Date(ds+'T00:00:00');return d.toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}
window.setLogDate=ds=>{if(ds){logDate=ds;renderLog()}};
const addDays=(ds,n)=>{const d=new Date(ds+'T00:00:00');d.setDate(d.getDate()+n);return fmtDate(d.getFullYear(),d.getMonth(),d.getDate())};
window.moveLogDay=n=>{const ds=addDays(logDate,n);if(ds<=today()){logDate=ds;renderLog()}};
window.editEntry=async id=>{
 const e=data.entries.find(x=>x.id===id);if(!e)return;
 if(rolePreview)return toast('Preview · changes not saved');
 if(!guestMode&&!canEditLog())return toast('Edit Admin only');
 const work=prompt('Work done',e.work_done);if(work==null)return;
 const status=prompt('Status: Pending / Ongoing / Completed / Blocked',e.work_status||'Ongoing');if(status==null)return;
 const cur=(e.entry_materials||[]).map(m=>`${m.material_name} ${m.qty} ${m.unit}`).join(', ');
 const matTxt=prompt('Used materials (Name qty unit, comma separate). Stock auto adjust aavum.',cur);if(matTxt==null)return;
 const mats=(typeof impMaterials==='function'?impMaterials(matTxt):[]).filter(m=>m.qty>0);
 try{
  if(guestMode){const g=guestStore();const ge=(g.entries||[]).find(x=>x.id===id);if(!ge)return;
   guestStockAdjust(ge.entry_materials||[],+1);guestStockAdjust(mats,-1);
   Object.assign(ge,{work_done:work,work_status:status,entry_materials:mats});
   const g2=guestStore();const i=g2.entries.findIndex(x=>x.id===id);g2.entries[i]=ge;saveGuestStore(g2);
   loadGuestData();rendered.clear();renderApp();switchTab('log');toast('Log updated · stock adjusted');return}
  await rest(`/daily_entries?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({work_done:work,work_status:status})});
  await api('/stock-entry',{method:'POST',body:JSON.stringify({action:'edit',entry_id:id,
   mats:mats.map(m=>{const s=matchStock(m.material_name);
    return{material_id:s?s.id:null,material_name:m.material_name,qty:m.qty,unit:m.unit}})})},'/functions/v1');
  toast('Log updated · stock auto adjusted');reload('log');if(window.syncSoon)syncSoon();
 }catch(err){toast(/edit_entry_materials|function/i.test(err.message)?err.message:err.message)}};
window.deleteEntry=async id=>{
 const e=data.entries.find(x=>x.id===id);if(!e)return;
 if(rolePreview)return toast('Preview · changes not saved');
 if(!guestMode&&!canEditLog())return toast('Delete Admin only');
 if(!confirm('Delete this entry? Used material stock thirichu varum.'))return;
 try{
  if(guestMode){const g=guestStore();const ge=(g.entries||[]).find(x=>x.id===id);
   if(ge)guestStockAdjust(ge.entry_materials||[],+1);
   const g2=guestStore();g2.entries=(g2.entries||[]).filter(x=>x.id!==id);saveGuestStore(g2);
   loadGuestData();rendered.clear();renderApp();switchTab('log');toast('Deleted · stock returned');return}
  await api('/stock-entry',{method:'POST',body:JSON.stringify({action:'delete',entry_id:id})},'/functions/v1');
  toast('Deleted · stock returned');reload('log');if(window.syncSoon)syncSoon();
 }catch(err){toast(/delete_entry|function/i.test(err.message)?err.message:err.message)}};
/* Workers who worked on a date (present/half only — absent never shown in Log).
   Sources: attendance records + imported worker names encoded in entry remarks
   + guest workerDays. Self/Admin excluded from worker count. */
function parseWorkerNames(remarks){
 const m=String(remarks||'').match(/\[workers\]([\s\S]*?)\[\/workers\]/);if(!m)return[];
 return m[1].split(';').map(x=>x.trim()).filter(Boolean).map(x=>{
  const[name,id,mark]=x.split('|');return{name:(name||'').trim(),id:(id||'').trim(),mark:(mark||'present').trim()}})
  .filter(w=>w.name&&w.mark!=='absent')}
const stripWorkerNames=r=>String(r||'').replace(/\[workers\][\s\S]*?\[\/workers\]\s*·?\s*/,'').trim();
function workersOn(ds){
 const map=new Map();
 const add=(name,id,mark)=>{if(!name||mark==='absent')return;
  if(id&&me.employee_id&&String(id)===String(me.employee_id))return;
  if(!id&&name.toLowerCase()===String(me.full_name||'').toLowerCase())return;
  const k=(id||name).toLowerCase();if(!map.has(k))map.set(k,{name,id:id||'',mark:mark||'present'})};
 for(const a of data.attendance||[])if(a.att_date===ds&&a.worker_id!==me.id)
  add(a.profiles?.full_name||memberName(a.worker_id),a.profiles?.employee_id||memberEmp(a.worker_id),a.mark);
 for(const e of data.entries||[])if(e.entry_date===ds)
  for(const w of parseWorkerNames(e.remarks))add(w.name,w.id,w.mark);
 for(const w of(data.workerDays?.[ds]||[]))add(w.name,w.id,w.mark);
 return[...map.values()]}
const workerCount=ds=>{const named=workersOn(ds).filter(w=>!/supervisor/i.test(w.name)).length;if(named)return named;return Math.max(0,...(data.entries||[]).filter(e=>e.entry_date===ds&&e.approval!=='rejected').map(e=>Number(e.manpower||0)))};
window.moveLogMonth=n=>{const d=new Date(logDate+'T00:00:00');d.setMonth(d.getMonth()+n,1);
 const ds=fmtDate(d.getFullYear(),d.getMonth(),1);if(ds<=today()){logDate=ds===fmtDate(new Date().getFullYear(),new Date().getMonth(),1)?today():ds;renderLog()}};
function renderLog(){
 if(!canViewLog()){$('#tab-log').innerHTML=`<div class="page-head"><h3><img class="ic" src="icons/clipboard-list.svg" alt="">Log</h3></div>
  <div class="card compact"><h3><img class="ic" src="icons/lock.svg" alt="">No log permission</h3>
  <p class="meta">Team log is for Supervisor and above. Labour users see only their own log.</p></div>`;return}
 const visible=visibleEntries();
 const rows=visible.filter(e=>e.entry_date===logDate);
 const pend=visible.filter(e=>e.approval==='pending').length;
 const manpower=rows.reduce((a,e)=>a+Number(e.manpower||0),0);
 const minDate=addDays(today(),-370);
 const _ld=new Date(logDate+'T00:00:00'),_dim=new Date(_ld.getFullYear(),_ld.getMonth()+1,0).getDate();
 const hist=[];for(let d=1;d<=_dim;d++){const ds=fmtDate(_ld.getFullYear(),_ld.getMonth(),d);
  const c=isSuper()?workerCount(ds):visible.filter(e=>e.entry_date===ds).length;
  hist.push(`<button type="button" class="hist-day${ds===logDate?' active':''}${c?' has':''}" ${ds>today()?'disabled':''} onclick="setLogDate('${ds}')" aria-label="${logDayLabel(ds)}"><span>${d}</span><i>${c||''}</i></button>`)}
 const dayWorkers=isSuper()?workersOn(logDate):[];
 const ownAtt=data.attendance.find(a=>a.worker_id===me.id&&a.att_date===logDate);
 $('#tab-log').innerHTML=`<div class="page-head"><h3><img class="ic" src="icons/clipboard-list.svg" alt="">Log</h3>
 <span class="meta">${canEditLog()?'Admin · edit':isSuper()?'Team · view only':'My log only'}${pend?' · '+pend+' pending':''}</span>
 ${isAdmin()?`<div class="chip-grid dept-grid">${['All',...DEPARTMENTS].map(d=>`<button type="button" class="opt-chip${deptFilter===d?' selected':''}" onclick="setDeptFilter('${d}')">${d}</button>`).join('')}</div>`:`<span class="pill">${myDept()} department</span>`}
 <span class="head-actions"><button class="small-btn" onclick="copyReport()">Report</button><button class="small-btn" onclick="window.print()">PDF</button></span></div>
 <div class="log-datebar"><button type="button" class="cal-nav" onclick="moveLogDay(-1)" aria-label="Previous day">‹</button>
 <label class="log-date"><span>${logDayLabel(logDate)}</span><input type="date" value="${logDate}" min="${minDate}" max="${today()}" onchange="setLogDate(this.value)" aria-label="Select log date"></label>
 <button type="button" class="cal-nav" onclick="moveLogDay(1)" aria-label="Next day" ${logDate>=today()?'disabled':''}>›</button></div>
 <div class="log-monthbar"><button type="button" class="cal-nav" onclick="moveLogMonth(-1)" aria-label="Previous month">‹</button><b>${_ld.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</b><button type="button" class="cal-nav" onclick="moveLogMonth(1)" aria-label="Next month" ${_ld.getFullYear()===new Date().getFullYear()&&_ld.getMonth()>=new Date().getMonth()?'disabled':''}>›</button></div>
 <div class="hist-strip" aria-label="Dates 1 to ${_dim}">${hist.join('')}</div>
 <div class="log-summary"><span><b>${rows.length}</b> entries</span>${isSuper()?`<span><b>${dayWorkers.filter(w=>!/supervisor/i.test(w.name)).length||manpower}</b> workers worked</span>`:`<span><b>${ownAtt?ownAtt.mark:'—'}</b> my attendance</span>`}<span><b>${rows.filter(e=>e.approval==='approved').length}</b> approved</span><span><b>${rows.filter(e=>e.approval==='pending').length}</b> pending</span></div>
 ${isSuper()&&dayWorkers.length?`<div class="card compact"><h3>Workers worked · ${logDayLabel(logDate)}</h3>${dayWorkers.map(w=>`<p class="line"><b>${esc(w.name)}</b>${w.id?' · ID '+esc(w.id):''}${w.mark==='half'?' · half day':''}</p>`).join('')}</div>`:''}
 ${rows.length?rows.map(entryCard).join(''):'<div class="card muted">No log for this date. Select another date.</div>'}`;
 requestAnimationFrame(()=>$('.hist-day.active')?.scrollIntoView({inline:'center',block:'nearest'}))}
window.decideEntry=async(id,decision)=>{try{
 if(decision==='approved')await rest('/rpc/approve_entry',{method:'POST',body:JSON.stringify({p_entry:id})});
 else await rest(`/daily_entries?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({approval:'rejected'})});
 toast(decision==='approved'?'Approved · stock deducted':'Rejected');reload('log')}catch(e){toast(e.message)}};
function renderMaterial(){if(guestMode){const gm=guestStore().materials||[];
 $('#tab-material').innerHTML=`<div class="page-head"><h3><img class="ic" src="icons/package.svg" alt="">Material</h3><span class="meta">${gm.length} items · this phone</span></div>`+
 (gm.length?`<div class="card compact"><table><tr><th>Item</th><th>Balance</th></tr>${gm.map(m=>`<tr><td><b>${esc(m.name)}</b><br><span class="meta">${esc(m.raw||'')}</span></td><td><b>${m.balance} ${esc(m.unit)}</b></td></tr>`).join('')}</table></div>`
 :`<div class="card muted">Stock illa. Settings → Import sheet vechu stock tab import cheyyam.</div>`);return}const mats=visibleMaterials(),reqs=visibleRequirements();const low=mats.filter(m=>Number(m.balance)<=Number(m.low_threshold)).length;
 $('#tab-material').innerHTML=`<div class="page-head"><h3><img class="ic" src="icons/package.svg" alt="">Material</h3>
 <span class="meta">${low?low+' low stock':'Stock OK'}</span></div>
 ${isAdmin()?`<div class="chip-grid dept-grid">${['All',...DEPARTMENTS].map(d=>`<button type="button" class="opt-chip${matDeptFilter===d?' selected':''}" onclick="setMatDeptFilter('${d}')">${d}</button>`).join('')}</div>`:`<span class="pill">${myDept()} department</span>`}
 <div class="card compact"><table><tr><th>Material</th><th>Balance</th><th></th></tr>
 ${mats.map(m=>`<tr><td><b>${esc(m.name)}</b></td><td><b>${m.balance}</b> ${esc(m.unit)}</td><td>${Number(m.balance)<=Number(m.low_threshold)?'<span class="pill low">Low</span>':'<span class="pill approved">OK</span>'}${canEditMaterial()?` <button class="small-btn" onclick="editMaterial('${m.id}')">Edit</button>`:''}</td></tr>`).join('')||'<tr><td>No material</td></tr>'}</table></div>
 ${canEditMaterial()?`<button class="primary big" onclick="addMaterialStock()">+ Material entry</button>`:''}
 <div class="page-head sub"><h3><img class="ic" src="icons/clipboard-check.svg" alt="">Needs</h3><span class="meta">${reqs.filter(r=>r.status==='pending').length} pending</span></div>
 ${reqs.map(r=>`<div class="card compact"><div class="row between"><b>${esc(r.item)} · ${esc(r.qty||'')}</b><span class="pill ${r.status}">${r.status}</span></div>
 <p class="meta">${esc(r.profiles?.full_name||'')} · ${esc(r.sites?.name||'')}${r.note?' · '+esc(r.note):''}</p>
 ${isAdmin()&&r.status==='pending'?`<div class="row"><button class="primary small-btn" onclick="decideReq('${r.id}','approved')">Approve</button><button class="danger small-btn" onclick="decideReq('${r.id}','rejected')">Reject</button></div>`:''}</div>`).join('')||'<div class="card muted">No needs</div>'}`}
window.editMaterial=async id=>{if(!canEditMaterial())return toast('Material edit Engineer mathram');const m=data.materials.find(x=>String(x.id)===String(id));if(!m)return;const bal=prompt(m.name+' balance ('+m.unit+')',m.balance);if(bal==null)return;try{await rest('/materials?id=eq.'+id,{method:'PATCH',body:JSON.stringify({balance:Number(bal)})});toast('Material updated');reload('material')}catch(e){toast(e.message)}};
window.addMaterialStock=async()=>{if(!canEditMaterial())return toast('Material entry Engineer mathram');const name=prompt('Material name');if(!name)return;const unit=prompt('Unit (Nos/Mtr/Bag/Kg/Ltr)','Nos')||'Nos';const bal=prompt('Balance','0');if(bal==null)return;try{await rest('/materials',{method:'POST',body:JSON.stringify({company_id:company.id,site_id:data.sites[0]?.id||null,name:name.trim(),unit,balance:Number(bal),low_threshold:0,department:myDept()})});toast('Material added');reload('material')}catch(e){try{await rest('/materials',{method:'POST',body:JSON.stringify({company_id:company.id,site_id:data.sites[0]?.id||null,name:name.trim(),unit,balance:Number(bal),low_threshold:0})});toast('Material added');reload('material')}catch(e2){toast(e2.message)}}};
window.decideReq=async(id,status)=>{try{await rest(`/requirements?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({status})});reload('material')}catch(e){toast(e.message)}};
/* Files temporary distribution */
function fileRow(f){const targets=f.file_targets||[],done=targets.filter(t=>t.downloaded_at),pending=targets.filter(t=>!t.downloaded_at);
 const mine=targets.find(t=>t.user_id===me.id),erased=f.status==='erased';
 const nm=t=>`${esc(memberName(t.user_id))}${memberEmp(t.user_id)?' (ID '+esc(memberEmp(t.user_id))+')':''}`;
 let action=mine?.downloaded_at?'<button disabled>Downloaded ✓</button>'
  :erased?'<span class="pill rejected">Erased</span>'
  :mine?`<button class="primary small-btn" onclick="downloadFile('${f.id}')">Download</button>`:'';
 return `<div class="card compact"><div class="row between"><h3>${esc(f.title)}</h3>
 <span class="pill ${erased?'approved':'pending'}">${erased?'Erased':'Waiting'}</span></div>
 <p class="meta">${esc(f.category)} · ${f.size_bytes?Math.round(f.size_bytes/1024)+' KB':''}${erased?' · erased':` · expires ${esc(f.expires_at?.slice(0,10)||'')}`} · <b>${done.length}/${targets.length} downloaded</b></p>
 ${canManageFiles()&&pending.length?`<p class="meta"><b>Pending:</b> ${pending.map(nm).join(', ')}</p>`:''}
 <div class="row wrap">${action}${canManageFiles()&&!erased?`<button class="danger small-btn" onclick="eraseFile('${f.id}')">Erase</button>`:''}</div></div>`}
function renderFiles(){if(guestMode){$('#tab-files').innerHTML=`<div class="page-head"><h3><img class="ic" src="icons/folder-open.svg" alt="">Files</h3></div><div class="card muted">Files are for company team mode. Guest mode has own attendance &amp; work log only.</div>`;return}const approved=data.members.filter(m=>m.status==='approved'&&m.user_id!==me.id);
 $('#tab-files').innerHTML=`<div class="page-head"><h3><img class="ic" src="icons/folder-open.svg" alt="">Files</h3><span class="meta">${data.files.filter(f=>f.status!=='erased').length} active</span></div>
 ${canManageFiles()?`<details class="card compact upload-box"><summary><img class="ic" src="icons/upload.svg" alt="">Upload file</summary><div class="grid2">
  <label>Title<input id="fileTitle" placeholder="Drawing name"></label>
  <label>Site<select id="fileSite"><option value="">All</option>${data.sites.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
  <label>Category<select id="fileCat">${['Drawing','BOQ','Safety','Photo','Document'].map(c=>`<option>${c}</option>`).join('')}</select></label>
  <label>File<input id="fileInput" type="file" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.dwg"></label>
  <label>Expiry<select id="fileExpiry"><option value="3">3 days</option><option value="7" selected>7 days</option><option value="14">14 days</option><option value="30">30 days</option></select></label></div>
  <p class="meta"><b>Send to</b></p><div class="chips">${approved.map(m=>`<label class="chip"><input type="checkbox" class="file-target" value="${m.user_id}" checked> ${esc(m.profiles.full_name)}${memberEmp(m.user_id)?' · ID '+esc(memberEmp(m.user_id)):''} · ${esc(memberRoleLabel(m))}</label>`).join('')||'No members'}</div>
  <button class="primary" onclick="uploadFile()" style="margin-top:10px">Send</button></details>`:''}
 ${data.files.map(fileRow).join('')||'<div class="card muted">No files</div>'}`}
window.uploadFile=async()=>{if(PREVIEW)return toast('Preview mode — upload is not saved');const file=$('#fileInput').files[0];if(!file)return toast('Choose a file first');
 const targets=$$('.file-target:checked').map(x=>x.value);if(!targets.length)return toast('Select target users');
 try{const fileId=crypto.randomUUID(),path=`${company.id}/${fileId}-${file.name.replace(/[^\w.\-]+/g,'_')}`;
  const up=await fetch(`${SB}/storage/v1/object/site-files/${path}`,{method:'POST',headers:{apikey:ANON,Authorization:'Bearer '+session.access_token,'Content-Type':file.type||'application/octet-stream','x-upsert':'false'},body:file});
  if(!up.ok)throw new Error('Upload failed: '+(await up.text()).slice(0,160));
  const exp=new Date(Date.now()+Number($('#fileExpiry').value)*864e5).toISOString();
  const rows=await rest('/files',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({id:fileId,company_id:company.id,site_id:$('#fileSite').value||null,title:$('#fileTitle').value.trim()||file.name,category:$('#fileCat').value,file_name:file.name,storage_path:path,size_bytes:file.size,uploaded_by:me.id,expires_at:exp})});
  await rest('/file_targets',{method:'POST',body:JSON.stringify(targets.map(uid=>({file_id:rows[0].id,company_id:company.id,user_id:uid})))});
  toast('Sent');reload('files');
 }catch(e){toast(e.message)}};
async function fileAction(id,action){const r=await api('/file-download',{method:'POST',body:JSON.stringify({file_id:id,action})},'/functions/v1');return r}
window.downloadFile=async id=>{if(PREVIEW)return toast('Preview mode — sample file');try{
 const r=await fetch(SB+'/functions/v1/file-download',{method:'POST',headers:{apikey:ANON,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({file_id:id,action:'download'})});
 if(!r.ok){const b=await r.json().catch(()=>({}));throw new Error(b.error||'Download failed')}
 const blob=await r.blob(),f=data.files.find(x=>x.id===id),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=f?.file_name||'file';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
 toast('Downloaded ✓');
 setTimeout(()=>reload('files'),800)}catch(e){toast(e.message)}};
window.eraseFile=async id=>{try{await fileAction(id,'erase');toast('Erased');reload('files')}catch(e){toast(e.message)}};
/* Reports + backup */
function reportText(){const ap=visibleEntries().filter(e=>e.approval==='approved');
 return `WORKLYRA REPORT — ${company.name}\nDate: ${today()}\n\nWork done (approved ${ap.length})\n${ap.map(e=>`- ${e.sites?.name||''} · ${e.block||''} · ${e.area||''}: ${e.work_done}`).join('\n')||'- None'}\n\nLow stock\n${data.materials.filter(m=>Number(m.balance)<=Number(m.low_threshold)).map(m=>`- ${m.name}: ${m.balance} ${m.unit}`).join('\n')||'- None'}\n\nPending: ${visibleEntries().filter(e=>e.approval==='pending').length} entries, ${data.requirements.filter(r=>r.status==='pending').length} requirements, ${data.attendance.filter(a=>a.status==='pending').length} attendance`}
window.copyReport=async()=>{try{await navigator.clipboard.writeText(reportText());toast('Report copied')}catch{toast('Copy not available')}};
window.downloadBackup=()=>{const blob=new Blob([JSON.stringify({exported_at:new Date().toISOString(),company,...data},null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`worklyra-backup-${today()}.json`;a.click();toast('Backup downloaded')};
/* Admin */
function adminHtml(){if(!isAdmin())return '';
 return `<div class="card"><h3><img class="ic" src="icons/shield-check.svg" alt="">Admin</h3>
 <p class="meta">Company: <b>${esc(company.name)}</b> · Invite code: <b>${esc(company.invite_code||'')}</b></p>
 <h4>Team passkeys</h4><p class="meta">Share ID: <b>${esc(company.invite_code||'')}</b>. Create a separate passkey for each designation and share only with that role. Stored hashed on the server, never shown again.</p>
 <div class="row wrap"><select id="passkeyRole" style="width:auto;margin:0">${['Company Admin','PM','Engineer','Site Engineer','Supervisor','Labour'].map(r=>`<option>${r}</option>`).join('')}</select><button class="primary small-btn" onclick="createPasskey()">Create / regenerate</button><span class="meta" id="passkeyStatus"></span></div>
 <p class="meta" id="passkeyOnce"></p>
 <h4>Requests</h4>${data.members.filter(m=>m.status==='pending').map(m=>`<div class="card" style="box-shadow:none"><b>${esc(m.profiles.full_name)}</b>
  <p class="meta">${esc(m.profiles.email)}${memberEmp(m.user_id)?' · ID '+esc(memberEmp(m.user_id)):''}</p>
  <div class="row wrap"><select id="role-${m.id}" style="width:auto;margin:0">${[['admin','Company Admin'],['supervisor','PM'],['supervisor','Engineer'],['supervisor','Site Engineer'],['supervisor','Supervisor'],['worker','Labour'],['viewer','Viewer']].map(([r,label])=>`<option value="${r}|${label}" ${(m.job_role||m.profiles.job_role)===label||(!(m.job_role||m.profiles.job_role)&&r===m.role&&label===roleLabel(r))?'selected':''}>${label}</option>`).join('')}</select>
  <button class="primary" onclick="approveMember('${m.id}')">Approve</button><button class="danger" onclick="rejectMember('${m.id}')">Reject</button></div></div>`).join('')||'<p class="muted">No requests</p>'}
 <h4>Attendance approvals</h4>${data.attendance.filter(a=>a.status==='pending').map(a=>`<p class="line"><b>${esc(memberName(a.worker_id))}</b>${idBadge(a.worker_id)} · ${a.mark} · ${a.att_date}${a.area?' · '+esc(a.area):''} <button class="primary small-btn" onclick="decideAttendance('${a.id}','approved')">Approve</button> <button class="danger small-btn" onclick="decideAttendance('${a.id}','rejected')">Reject</button></p>`).join('')||'<p class="muted">No pending attendance</p>'}
 <h4>Members</h4><table><tr><th>Name</th><th>ID</th><th>Email</th><th>Role</th></tr>
 ${data.members.filter(m=>m.status==='approved').map(m=>`<tr><td><b>${esc(m.profiles.full_name)}</b></td><td><b>${esc(memberEmp(m.user_id)||'—')}</b></td><td>${esc(m.profiles.email)}</td><td><span class="pill">${esc(memberRoleLabel(m))}</span></td></tr>`).join('')}</table></div>
 <div class="card"><h3>Sites</h3>${data.sites.map(s=>`<p><b>${esc(s.name)}</b> <span class="meta">${esc(s.location||'')}</span></p>`).join('')||'<p class="muted">No sites</p>'}
 <div class="grid2"><label>New site<input id="newSite" placeholder="Site name"></label><label>Location<input id="newSiteLoc" placeholder="Place"></label></div>
 <button class="primary" onclick="addSite()">Add site</button></div>
 <div class="card"><h3>Materials</h3><div class="grid2">
 <label>Material<input id="newMat" placeholder="Tube Light 20W"></label><label>Unit<input id="newMatUnit" value="Nos"></label>
 <label>Opening balance<input id="newMatBal" type="number" value="0"></label><label>Low below<input id="newMatLow" type="number" value="10"></label></div>
 <button class="primary" onclick="addMaterial()">Add material</button></div>`}
window.approveMember=async id=>{const [perm,jobRole]=$('#role-'+id).value.split('|');const body={status:'approved',role:perm,approved_by:me.id,approved_at:new Date().toISOString()};
 try{await rest(`/memberships?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({...body,job_role:jobRole})})}
 catch{await rest(`/memberships?id=eq.${id}`,{method:'PATCH',body:JSON.stringify(body)})}
 toast('Member approved · '+jobRole);reload('settings')};
window.rejectMember=async id=>{try{await rest(`/memberships?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({status:'rejected'})});reload('settings')}catch(e){toast(e.message)}};
window.addSite=async()=>{if(!$('#newSite').value.trim())return toast('Enter site name');try{await rest('/sites',{method:'POST',body:JSON.stringify({company_id:company.id,name:$('#newSite').value.trim(),location:$('#newSiteLoc').value.trim()})});toast('Site added');reload('settings')}catch(e){toast(e.message)}};
window.addMaterial=async()=>{if(!$('#newMat').value.trim())return toast('Enter material name');try{await rest('/materials',{method:'POST',body:JSON.stringify({company_id:company.id,name:$('#newMat').value.trim(),unit:$('#newMatUnit').value||'Nos',balance:Number($('#newMatBal').value||0),low_threshold:Number($('#newMatLow').value||0)})});toast('Material added');reload('material')}catch(e){toast(e.message)}};

window.createPasskey=async()=>{const role=$('#passkeyRole')?.value||'Company Admin';if(!confirm('Create a new '+role+' passkey? Old '+role+' passkey will stop working.'))return;
 try{const r=await api('/admin-passkey',{method:'POST',body:JSON.stringify({action:'set',company_id:company.id,role})},'/functions/v1');
  const el=$('#passkeyOnce');if(el)el.innerHTML=esc(role)+' passkey (copy now, shown once): <b>'+esc(r.passkey)+'</b> · Share ID: <b>'+esc(company.invite_code||'')+'</b>';
  toast(role+' passkey created');
 }catch(e){toast(e.message)}};

/* Member assessment: Supervisor+ view team profiles to assign work; Labour own only */
function assessmentHtml(){
 const list=isSuper()?data.members.filter(m=>m.status==='approved'):data.members.filter(m=>m.user_id===me.id);
 if(!list.length)return '';
 return `<div class="card compact"><h3><img class="ic" src="icons/clipboard-check.svg" alt="">Member assessment</h3>
 <p class="meta">${isSuper()?'Assign work by skill / experience':'Your profile'}</p>
 ${list.map(m=>{const p=m.profiles||{};return `<details class="assess-item"><summary><b>${esc(p.full_name||'Member')}</b> <span class="pill">${esc(memberRoleLabel(m))}</span> <span class="meta">${esc(p.trade||'')} · ${esc(p.experience_years||'')}</span></summary>
 <p class="line"><span class="pill">ID ${esc(memberEmp(m.user_id)||'—')}</span> <span class="pill">${esc(p.work_knowledge||'Knowledge —')}</span> <span class="pill">Safety ${esc(p.safety_knowledge||'—')}</span></p>
 <p class="meta">Skills: ${esc((p.skills||[]).join(', ')||'—')}<br>Tools: ${esc((p.tools_known||[]).join(', ')||'—')}<br>Preferred: ${esc(p.preferred_work||'—')}</p></details>`}).join('')}</div>`;
}
/* Settings */
const IOS_INSTALL_HTML=`<div class="card compact ios-install-card"><h3>Add to Home Screen</h3><div class="ios-install"><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAALQAAAC0CAIAAACyr5FlAAAE90lEQVR4nO3dO06bXRSF4U2UCkXCNUPAHT2eC3NgGMwhc2EAdEyBmgKlTuEIOdjL/i7nsvc+71P8Sn5FxpJf1rE/c7m6uXsw4JQfve8A/CIOSMQBiTggEQck4oBEHJCIAxJxQCIOSMQBiTggEQck4oBEHJCIAxJxQCIOSMQBiTggEQck4oBEHJCIAxJxQCIOSMQBiTggEQck4oBEHJCIAxJxQPrZ+w5gqven18O/3j7f1/6IV/zYJ/++ZXGoaiLE4dqZLA5VSoTnHH5NLGPWv5yFOCARh1Nzx6DGeBAHJOLwaNkMFB8P4oBEHJCIAxJxQCIOj5Zd8Sx+nZQ4+qh0TbOsnnF8vL10/OjdvT+9FnxHrcbbK63fsh88iL3DJr7+3OAt+LlavCt7PojNdlf7DngzfTD6vitbJY5Z8zBaHAse715fz1HsWOG8KGsfxP6x3/838FeCLY5jqOVY/CKlyzOSYq9WFj/GTI5bXOcIoNcLGeJoJ8SFr0Mu4uBkOaPj9Y+ScQz11HKucLNhTpYDSt/LpsQBqXAcvKA9KeKZYiyHZ93fiiOO6oLOhhGHW91nw2rEwdOOQ3Fnw1gOnDHKD2/5NkvOr9d5OFPM23LUOFk+3l6Ob/bk/ywu9JlileLw83l5vgCfz3KczIZ5W46ypjz29fqIPhuWOI7pj7qr/fAzG1Yvjr4vaOfeiKs+/Ei7HH0lOFMsZRzLZsDDeLg6U8xnHB4epzVyzIZVjaPLC9o1YfWN0ttsmM/lCC3NbFiyOKKfR97UjSPcO7S9Pq7DM8UyLYeH2ch0plimOOLyORuWJo6Cs7H4ppLNhjWII9zTjsbczoblWI7iGQ3S5UUZ4vAg35lizuNI/xns+UyxNnFUvY5eKaBZN5tyNsz5cuTmfDYsehxVz52JN551NqxZHLygjSjwcoTuxv+ZYqHjaOBif4nPFAsRx8lHiNlooF0cfr7TaZYzFeaeDQuxHMeYjTZCxoE2msZR5AVt+9k4+RHTnyk21HJstrvuz3sCnSk2VBwFjTAbFi6O9b+4Y9l4FDnLYs2GtY8jwXX0QWbDYi1H39/346fOZiLFUUqXp6XhzhQbIY6yKYxzpliXOLq/nlx8HxafLBFnw9IvR9kQ//z+VfDW/EsehwdBZ8N6xRH3ZBlK5uXgTFkpcxwexD1TLHEcU2Zj+rQMOBvWMY4RjvzQs2FZl2N6eVP+5ZizYVnjQBE946h0sjg5sKKfKcZy2KWYhj1TLF8czEZB2eJYRiU18mxY9zjKfqIzG2WxHJCI45/j1Rn8TLFMcXCmFNc/DicPqv1/T5gN8xBHEU4KyzQbliaOspiNPRdxrPy8LzgbThbIiVF+l/0s14+f+z/MmpBkZ4o5WY41qn6uXz9+foUyoPBxFHdc2z6R85Xkmw3zc6xstrsF3zLU8inCZrszu7eRvunNSxyuHJZ63N/XSHxVknI2zNWxMncGas/GxZ8EdPt8nzWLPUdxuDK9vMR9+Iqj7BcGYyVfcVjp7zfBGu7isEuPPWU0c3Vz99D7PkjfXtySRWOu40BfHo8VOEEckIgDEnFAIg5IxAGJOCARByTigEQckIgDEnFAIg5IxAGJOCARByTigEQckIgDEnFAIg5IxAGJOCARByTigEQckIgDEnFAIg5IxAGJOCARByTigEQckIgDEnFAIg5IxAGJOCARByTigPQX219pyxJKuQ8AAAAASUVORK5CYII=" alt="Worklyra icon"><div><b>Worklyra</b><span>iPhone Safari: Share → Add to Home Screen → Add. Icon tap cheythaal full-screen app pole open aavum.</span></div></div></div>`;
if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone)document.body.classList.add('standalone');

function renderSettings(){
 const dark=document.body.classList.contains('dark');
 if(guestMode){const g=guestStore();
  $('#tab-settings').innerHTML=`<div class="page-head"><h3><img class="ic" src="icons/settings.svg" alt="">Settings</h3><span class="meta">Guest / Self</span></div>
  <div class="card compact"><h3>Guest profile</h3>
   <label>Your name<input id="guestName" value="${esc(g.name||'Guest')}"></label>
   <label>Department<select id="guestDept">${DEPARTMENTS.map(d=>`<option ${d===(g.dept||'General')?'selected':''}>${d}</option>`).join('')}</select></label>
   <button class="primary" onclick="guestSaveProfile()">Save</button>
   <p class="meta">No registration. Attendance &amp; work log are saved on this phone only. Clearing browser/app data will erase them — export regularly.</p></div>
  <div class="card compact"><h3>My data</h3>
   <div class="setting-row"><span>Attendance days</span><b>${Object.keys(g.attendance||{}).length}</b></div>
   <div class="setting-row"><span>Work log entries</span><b>${(g.entries||[]).length}</b></div>
   <div class="setting-row"><span>Export / share log</span><button class="small-btn primary" onclick="guestExport()">Share</button></div>
   <div class="setting-row"><span>Dark mode</span><button class="small-btn ${dark?'primary':''}" onclick="toggleTheme()">${dark?'On':'Off'}</button></div>
   <div class="setting-row"><span>Clear guest data</span><button class="small-btn danger" onclick="guestClear()">Clear</button></div></div>
  ${typeof exportHtml==='function'?exportHtml():''}
  ${typeof importHtml==='function'?importHtml():''}
  ${IOS_INSTALL_HTML}
  <button class="big" onclick="exitGuest()">Switch role / mode</button>
  <button class="danger big logout-bottom" onclick="exitGuest()"><img class="ic ic-white" src="icons/log-out.svg" alt="">Exit Guest mode</button>`;
  return}
 $('#tab-settings').innerHTML=`<div class="page-head"><h3><img class="ic" src="icons/settings.svg" alt="">Settings</h3><span class="meta">${esc(isAdmin()?'Company Admin':(me.job_role||roleLabel(role())))}</span></div>
 <div class="card compact">
  <div class="setting-row"><span>Name</span><b>${esc(me.full_name||'—')}${me.employee_id?' · ID '+esc(me.employee_id):''}</b></div>
  <div class="setting-row"><span>Email</span><b>${esc(me.email||'—')}</b></div>
  <div class="setting-row"><span>Company</span><b>${esc(company.name||'—')}</b></div>
  <div class="setting-row"><span>Role / Trade</span><b>${esc(isAdmin()?'Company Admin':(me.job_role||roleLabel(role())))}${me.trade?' · '+esc(me.trade):''}</b></div>
  <div class="setting-row"><span>Basic details</span><button class="small-btn" onclick="openOnboarding(true)">View</button></div>
  <div class="setting-row"><span>Dark mode</span><button class="small-btn ${dark?'primary':''}" onclick="toggleTheme()">${dark?'On':'Off'}</button></div>
  <div class="setting-row"><span>Sign-in</span><b>Google</b></div></div>
 ${typeof syncHtml==='function'?syncHtml():''}
 ${isAdmin()&&!rolePreview?`<div class="card compact"><h3>Preview as</h3><p class="meta">Test role interface with sample data. Real data will not change.</p>
  <div class="chip-grid">${['Company Admin','PM','Engineer','Site Engineer','Supervisor','Labour'].map(r=>`<button type="button" class="opt-chip" onclick="startRolePreview('${r}')">${r}</button>`).join('')}</div>
  <label>Department<select id="previewDept">${DEPARTMENTS.map(d=>`<option ${d==='Electrical'?'selected':''}>${d}</option>`).join('')}</select></label></div>`:''}
 ${assessmentHtml()}
 ${adminHtml()}
 ${typeof exportHtml==='function'?exportHtml():''}
 ${typeof importHtml==='function'?importHtml():''}
 ${IOS_INSTALL_HTML}
 <button class="big" onclick="switchRoleMode()">Switch role / mode</button>
 <button class="danger big logout-bottom" onclick="logout()"><img class="ic ic-white" src="icons/log-out.svg" alt="">Logout</button>`;
}
window.toggleTheme=()=>{const dark=document.body.classList.toggle('dark');localStorage.setItem('worklyra_theme',dark?'dark':'light');renderSettings()};
window.logout=logout;
window.resetPassword=async()=>{try{await auth('/recover',{method:'POST',body:JSON.stringify({email:me.email})});toast('Reset email sent')}catch(e){toast(e.message)}};

/* First-open flow: welcome once -> designation -> Admin full / passkey / no-key local */
const FIRST_ROLES=['Company Admin','PM','Engineer','Site Engineer','Supervisor','Labour'];
let firstFlow={role:'Site Engineer',dept:'Electrical',designation:''};
function pendingFlow(){try{return JSON.parse(localStorage.getItem('worklyra_pending_flow'))}catch{return null}}
function savePendingFlow(f){localStorage.setItem('worklyra_pending_flow',JSON.stringify(f))}
function clearPendingFlow(){localStorage.removeItem('worklyra_pending_flow')}
function renderFirstFlow(){
 const rg=$('#firstRoleGrid');rg.innerHTML=FIRST_ROLES.map(r=>`<button type="button" class="role-card${firstFlow.role===r?' selected':''}" data-first-role="${r}"><b>${r}</b><span>${r==='Company Admin'?'Full access':r==='Labour'?'Own work + team':'Team access'}</span></button>`).join('');
 rg.querySelectorAll('[data-first-role]').forEach(b=>b.onclick=()=>{firstFlow.role=b.dataset.firstRole;if(firstFlow.role!=='Company Admin'&&!firstFlow.designation)firstFlow.designation=firstFlow.role;renderFirstFlow()});
 const admin=firstFlow.role==='Company Admin';$('#firstDeptBox').classList.toggle('hidden',admin);
 if(!admin){
  const dc=$('#firstDeptChips');dc.innerHTML=DEPARTMENTS.map(d=>`<button type="button" class="opt-chip${firstFlow.dept===d?' selected':''}" data-first-dept="${d}">${d}</button>`).join('');
  dc.querySelectorAll('[data-first-dept]').forEach(b=>b.onclick=()=>{firstFlow.dept=b.dataset.firstDept;firstFlow.designation='';renderFirstFlow()});
  const inp=$('#firstDesignation');inp.value=firstFlow.designation||'';inp.oninput=()=>{firstFlow.designation=inp.value};
  const sc=$('#firstDesigChips');sc.innerHTML=(DESIGNATIONS[firstFlow.dept]||[]).map(d=>`<button type="button" class="opt-chip${firstFlow.designation===d?' selected':''}" data-first-desig="${d}">${d}</button>`).join('');
  sc.querySelectorAll('[data-first-desig]').forEach(b=>b.onclick=()=>{firstFlow.designation=b.dataset.firstDesig;renderFirstFlow()});
 }
}
function openDesignation(){const p=pendingFlow();if(p&&p.role)firstFlow={...firstFlow,...p};renderFirstFlow();show('designationView')}
function openAccess(flow){
 firstFlow={...firstFlow,...(flow||{})};savePendingFlow(firstFlow);
 const admin=firstFlow.role==='Company Admin';
 $('#accessTitle').textContent=admin?'Company Admin':firstFlow.role+' access';
 $('#accessSub').textContent=admin?'Full access':'Passkey from your Admin';
 $('#adminAccessBox').classList.toggle('hidden',!admin);
 $('#passkeyAccessBox').classList.toggle('hidden',admin);
 if(!admin){$('#passkeyCompany').value=firstFlow.shareId||'';$('#passkeyValue').value='';
  $('#passkeyNote').textContent=session?'Enter the share ID + passkey given by your Company Admin.':'Enter share ID + passkey. Google sign-in will be asked only to open secure cloud access.'}
 show('accessView');
}
window.switchRoleMode=()=>{openDesignation()};
$('#welcomeContinue').onclick=()=>{localStorage.setItem('worklyra_welcome_seen','1');openDesignation()};
$('#designationContinue').onclick=()=>{localStorage.setItem('worklyra_welcome_seen','1');
 if(firstFlow.role!=='Company Admin')firstFlow.designation=($('#firstDesignation').value||firstFlow.designation||firstFlow.role).trim();
 openAccess(firstFlow)};
$('#accessBack').onclick=openDesignation;
$('#noKeyLogin').onclick=()=>{const g=guestStore();g.role=firstFlow.role;g.dept=firstFlow.dept||'General';g.designation=firstFlow.designation||firstFlow.role;saveGuestStore(g);clearPendingFlow();startGuest()};

/* Onboarding: basic details once after first login */
const ONB_ROLES=['Company Admin','PM','Engineer','Site Engineer','Supervisor','Labour'];
const ONB_TRADES=DEPARTMENTS;
const onbState={role:'Site Engineer',trade:'General',designation:'',experience:'1-3 years',knowledge:'Basic',safety:'Basic',preferred:'',skills:new Set(),tools:new Set()};
const ONB_EXP=['Fresher','0-1 years','1-3 years','3-5 years','5-10 years','10+ years'];
const ONB_LEVEL=['No knowledge','Basic','Good','Expert'];
const onbOpts=()=>ENTRY_OPTIONS[normDept(onbState.trade)];
function onbVisibility(){const r=onbState.role,admin=r==='Company Admin',lab=r==='Labour';
 const show=(id,v)=>{const el=$(id);if(el)el.classList.toggle('hidden',!v)};
 show('#onbDeptField',!admin);show('#onbDesigField',!admin);show('#onbDesigChipsField',!admin);
 show('#onbIdPhoneField',!admin);show('#onbInviteField',!admin);
 show('#onbExpField',!admin);show('#onbKnowField',!admin);
 show('#onbSkillField',lab);show('#onbToolField',lab);show('#onbSafetyField',lab);show('#onbPrefField',lab);
 const inv=$('#onboardingForm')?.inviteCode;if(inv)inv.required=!admin;}
function renderOnbChips(){onbVisibility();
 const mk=(id,items,key)=>{const box=$(id);box.innerHTML='';items.forEach(x=>{const b=document.createElement('button');b.type='button';b.className='opt-chip'+(onbState[key]===x?' selected':'');b.textContent=x;b.onclick=()=>{onbState[key]=x;renderOnbChips()};box.append(b)})};
 mk('#onbRoleChips',ONB_ROLES,'role');const tb=$('#onbTradeChips');tb.innerHTML='';ONB_TRADES.forEach(x=>{const b=document.createElement('button');b.type='button';b.className='opt-chip'+(onbState.trade===x?' selected':'');b.textContent=x;b.onclick=()=>{onbState.trade=x;onbState.skills.clear();onbState.tools.clear();onbState.preferred='';onbState.designation='';const di=$('#onbDesignation');if(di)di.value='';renderOnbChips()};tb.append(b)});
 const dc=$('#onbDesigChips');if(dc){dc.innerHTML='';(DESIGNATIONS[normDept(onbState.trade)]||[]).forEach(x=>{const b=document.createElement('button');b.type='button';b.className='opt-chip'+(onbState.designation===x?' selected':'');b.textContent=x;b.onclick=()=>{onbState.designation=x;const inp=$('#onbDesignation');if(inp)inp.value=x;renderOnbChips()};dc.append(b)})}
 mk('#onbExpChips',ONB_EXP,'experience');mk('#onbKnowChips',ONB_LEVEL,'knowledge');mk('#onbSafetyChips',ONB_LEVEL,'safety');
 const multi=(id,items,set,customId)=>{const box=$(id);box.innerHTML='';items.forEach(x=>{const b=document.createElement('button');b.type='button';b.className='opt-chip'+(set.has(x)?' selected':'');b.textContent=x;b.onclick=()=>{set.has(x)?set.delete(x):set.add(x);renderOnbChips()};box.append(b)});
  const o=document.createElement('button');o.type='button';o.className='opt-chip other'+(set.has('Other')?' selected':'');o.textContent='Other';o.onclick=()=>{set.has('Other')?set.delete('Other'):set.add('Other');$(customId).classList.toggle('hidden',!set.has('Other'));renderOnbChips()};box.append(o)};
 multi('#onbSkillChips',onbOpts().skills,onbState.skills,'#onbSkillCustom');
 multi('#onbToolChips',onbOpts().tools,onbState.tools,'#onbToolCustom');
 const pref=$('#onbPrefChips');pref.innerHTML='';[...onbOpts().pref,'Other'].forEach(x=>{const b=document.createElement('button');b.type='button';b.className='opt-chip'+(onbState.preferred===x?' selected':'')+(x==='Other'?' other':'');b.textContent=x;b.onclick=()=>{onbState.preferred=x;$('#onbPrefCustom').classList.toggle('hidden',x!=='Other');renderOnbChips()};pref.append(b)});
}
window.openOnboarding=(fromSettings=false)=>{
 const saved=PREVIEW?JSON.parse(localStorage.getItem('worklyra_onboarding')||'{}'):{};
 const f=$('#onboardingForm');
 f.name.value=saved.name||me?.full_name||'';f.company.value=saved.company||me?.company_name||company?.name||'';
 f.site.value=saved.site||me?.site_name||data.sites[0]?.name||'';f.employeeId.value=saved.employeeId||me?.employee_id||'';
 f.phone.value=saved.phone||me?.phone||'';
 const _pf=pendingFlow()||{};onbState.role=saved.role||_pf.role||me?.job_role||'Site Engineer';onbState.designation=saved.designation||_pf.designation||me?.designation||'';const _di=$('#onbDesignation');if(_di)_di.value=onbState.designation;onbState.trade=normDept(saved.trade||_pf.dept||me?.trade||'General');
 onbState.experience=saved.experience||me?.experience_years||'1-3 years';onbState.knowledge=saved.knowledge||me?.work_knowledge||'Basic';
 onbState.safety=saved.safety||me?.safety_knowledge||'Basic';onbState.preferred=saved.preferred||me?.preferred_work||'';
 onbState.skills=new Set(saved.skills||me?.skills||[]);onbState.tools=new Set(saved.tools||me?.tools_known||[]);
 f.inviteCode.value=saved.inviteCode||_pf.shareId||me?.company_invite_code||'';
 renderOnbChips();$('#onboardingBack').classList.toggle('hidden',!fromSettings);show('onboardingView');
};
$('#onboardingBack').onclick=()=>show('appView');
$('#onboardingForm').addEventListener('submit',async e=>{
 e.preventDefault();const f=new FormData(e.target);
 const details={name:String(f.get('name')||'').trim(),role:onbState.role,trade:onbState.trade,designation:($('#onbDesignation')?.value||onbState.designation||'').trim(),
  company:String(f.get('company')||'').trim(),site:String(f.get('site')||'').trim(),
  employeeId:String(f.get('employeeId')||'').trim(),phone:String(f.get('phone')||'').trim(),
  inviteCode:String(f.get('inviteCode')||'').trim().toUpperCase(),experience:onbState.experience,knowledge:onbState.knowledge,
  safety:onbState.safety,preferred:onbState.preferred==='Other'?$('#onbPrefCustom').value.trim():onbState.preferred,
  skills:[...onbState.skills].filter(x=>x!=='Other').concat(onbState.skills.has('Other')&&$('#onbSkillCustom').value.trim()?[$('#onbSkillCustom').value.trim()]:[]),
  tools:[...onbState.tools].filter(x=>x!=='Other').concat(onbState.tools.has('Other')&&$('#onbToolCustom').value.trim()?[$('#onbToolCustom').value.trim()]:[])};
 if(!details.name)return toast('Enter your name');
 const _admin=details.role==='Company Admin',_lab=details.role==='Labour';
 if(_admin&&!details.company)return toast('Enter company name');
 if(!_admin&&!details.inviteCode)return toast('Invite code is required');
 if(_admin){details.trade=null;details.designation='Company Admin';details.employeeId='';details.phone='';details.inviteCode='';details.experience=null;details.knowledge=null;details.safety=null;details.preferred=null;details.skills=[];details.tools=[]}
 else if(!_lab){details.safety=null;details.preferred=null;details.skills=[];details.tools=[]}
 if(PREVIEW){localStorage.setItem('worklyra_onboarding',JSON.stringify(details));
  Object.assign(me,{full_name:details.name,job_role:details.role,trade:details.trade,designation:details.designation,company_name:details.company,site_name:details.site,employee_id:details.employeeId,phone:details.phone,company_invite_code:details.inviteCode,experience_years:details.experience,work_knowledge:details.knowledge,skills:details.skills,tools_known:details.tools,safety_knowledge:details.safety,preferred_work:details.preferred,onboarding_completed:true});
  toast('Basic details saved');renderApp();show('appView');switchTab('settings');return}
 try{
  await rest(`/profiles?id=eq.${me.id}`,{method:'PATCH',body:JSON.stringify({
   full_name:details.name,employee_id:details.employeeId||null,phone:details.phone||null,
   job_role:details.role,trade:details.trade,designation:details.designation||null,company_name:details.company||null,site_name:details.site||null,
   company_invite_code:details.inviteCode||null,experience_years:details.experience,work_knowledge:details.knowledge,
   skills:details.skills,tools_known:details.tools,safety_knowledge:details.safety,preferred_work:details.preferred||null,
   onboarding_completed:true,onboarding_completed_at:new Date().toISOString()})});
  Object.assign(me,{full_name:details.name,employee_id:details.employeeId,phone:details.phone,job_role:details.role,trade:details.trade,designation:details.designation,company_name:details.company,site_name:details.site,company_invite_code:details.inviteCode,experience_years:details.experience,work_knowledge:details.knowledge,skills:details.skills,tools_known:details.tools,safety_knowledge:details.safety,preferred_work:details.preferred,onboarding_completed:true});
  toast('Basic details saved');
/* Role Preview: sample data only, writes blocked, exit restores Admin */
window.startRolePreview=label=>{
 const dept=$('#previewDept')?.value||'Electrical';
 if(!savedReal)savedReal={me,membership,company,data,currentPage};
 loadDemo();
 const perm=label==='Company Admin'?'admin':label==='Labour'?'worker':'supervisor';
 const uid=label==='Labour'?'demo-w2':label==='Company Admin'?'demo-admin':'demo-w1';
 me={...me,id:uid,job_role:label,trade:label==='Company Admin'?null:dept,designation:label,full_name:savedReal.me.full_name,email:savedReal.me.email};
 membership={id:'preview-m',user_id:uid,role:perm,status:'approved',job_role:label};
 rolePreview={label,dept};
 const b=$('#rolePreviewBanner');b.classList.remove('hidden');
 $('#rolePreviewText').textContent='Preview: '+label+(label==='Company Admin'?'':' · '+dept)+' · sample data';
 rendered.clear();renderApp();switchTab('attendance');toast('Previewing as '+label);
};
window.exitRolePreview=async()=>{
 rolePreview=null;$('#rolePreviewBanner').classList.add('hidden');
 if(savedReal){({me,membership,company,data}=savedReal);savedReal=null}
 if(PREVIEW){loadDemo();rendered.clear();renderApp();switchTab('settings')}
 else{try{await loadData()}catch{} rendered.clear();renderApp();switchTab('settings')}
 toast('Back to Company Admin');
};
boot();
 }catch(err){toast(/onboarding|job_role|trade|phone|company_name|site_name|column/i.test(err.message)?'Database setup pending: run onboarding.sql in Supabase SQL Editor':err.message)}
});
/* Entry form: options first for every site trade, typing only for Other/custom */
const ENTRY_OPTIONS={
 Electrical:{activities:['Conduit laying','Wiring','Cable laying','DB fixing','DB dressing','Switch / socket fixing','Light fixing','Fan fixing','Earthing','Testing / charging','Fault repair','Measurement / checking'],
  materials:['Tube light','DB','1-way switch','2-way switch','Socket','Wire','Cable','Conduit pipe','MCB','RCCB','Ceiling fan','Exhaust fan','Ceiling rose','Module plate','Bell push','Lugs / glands','Insulation tape','Extension rod'],
  machines:['Drill machine','Hammer drill','Multimeter','Crimping tool','Cutter / grinder','Ladder','Scaffold','Megger','Fish tape'],
  needs:['Wire','Cable','Switch / socket','MCB','Light fitting','Fan','Ladder','Scaffold','Labour'],
  remarks:['Circuit tested OK','DB charged','Power not available','Material shortage','Waiting for drawing','Inspection pending','Fault found','No remarks'],
  units:['Nos','Mtr','Coil','Box','Set','Point','Loop'],
  skills:['Wiring','DB work','Light fixing','Fan fixing','Conduit laying','Earthing','Testing','Fault repair','Helper work'],
  tools:['Multimeter','Megger','Crimping tool','Drill machine','Hammer drill','Ladder','Fish tape'],
  pref:['Wiring','Light fixing','DB work','Testing','Helper work','Supervision']},
 Plumbing:{activities:['Pipe laying','Pipe jointing','Drainage work','Water supply line','Sanitary fixing','Tap / valve fixing','Pump installation','Leak repair','Pressure testing','Cleaning / flushing','Measurement / marking'],
  materials:['CPVC pipe','UPVC pipe','CPVC fittings','Ball valve','Bib tap','Sanitaryware','Solvent cement','Teflon tape','Clamps','Water tank'],
  machines:['Pipe cutter','Threading machine','Drill machine','Heat gun','Pressure pump','Ladder','Wrench set'],
  needs:['Pipe','Fittings','Valve','Tap','Sanitary items','Pump','Labour','Scaffold'],
  remarks:['Pressure test OK','Leak found','Water not available','Material shortage','Waiting for drawing','Inspection pending','No remarks'],
  units:['Nos','Mtr','Set','Box','Ltr','Point'],
  skills:['Pipe fitting','Drainage','Sanitary fixing','Pump work','Leak repair','Helper work'],
  tools:['Pipe cutter','Threading machine','Wrench set','Heat gun','Pressure pump','Drill machine'],
  pref:['Pipe fitting','Sanitary fixing','Drainage','Helper work','Supervision']},
 HVAC:{activities:['Duct installation','Duct insulation','Copper piping','AC indoor fixing','AC outdoor fixing','AHU / FCU installation','Ventilation work','Chilled water piping','Testing / commissioning','Maintenance / repair','Measurement / marking'],
  materials:['GI duct sheet','Duct insulation','Copper pipe','Refrigerant gas','GI pipe','Valve','Flange','Supports / clamps','Air filter','Grille / diffuser'],
  machines:['Duct cutter','Welding machine','Drill machine','Vacuum pump','Pressure gauge','Ladder','Scaffold','Chain pulley'],
  needs:['Duct material','Insulation','Copper pipe','Gas','Valve','Filter','Scaffold','Labour'],
  remarks:['Cooling tested OK','Gas charging pending','Power not available','Material shortage','Waiting for drawing','Inspection pending','No remarks'],
  units:['Nos','Mtr','Sq.m','Kg','Set','Box'],
  skills:['Duct work','AC work','Copper piping','Insulation','Commissioning','Helper work'],
  tools:['Vacuum pump','Pressure gauge','Duct cutter','Welding machine','Drill machine','Ladder'],
  pref:['Duct work','AC work','Insulation','Helper work','Supervision']},
 Fire:{activities:['Fire pipe laying','Sprinkler fixing','Hydrant installation','Hose reel fixing','Fire pump work','Alarm device fixing','Detector fixing','Extinguisher checking','Pressure testing','Inspection / testing','Measurement / marking'],
  materials:['GI pipe','Sprinkler','Hydrant valve','Hose reel','Fire extinguisher','Smoke detector','Alarm panel','Valve','Flange','Supports / clamps'],
  machines:['Threading machine','Welding machine','Drill machine','Pressure pump','Ladder','Scaffold','Grooving machine'],
  needs:['GI pipe','Sprinkler','Valve','Extinguisher','Detector','Scaffold','Labour'],
  remarks:['Pressure test OK','Leak found','Material shortage','Waiting for drawing','Inspection pending','Approval pending','No remarks'],
  units:['Nos','Mtr','Set','Box','Point'],
  skills:['Fire pipe work','Sprinkler fixing','Hydrant work','Alarm work','Testing','Helper work'],
  tools:['Threading machine','Grooving machine','Welding machine','Pressure pump','Drill machine','Ladder'],
  pref:['Fire pipe work','Sprinkler fixing','Testing','Helper work','Supervision']},
 Civil:{activities:['Excavation','PCC / RCC concreting','Concrete design / mix checking','Shuttering','Steel fixing','Block / brick work','Plastering','Waterproofing','Flooring / tiling','Measurement / marking','Level checking','Curing','Cleaning / shifting'],
  materials:['Cement','M-Sand','Aggregate','TMT steel','AAC block / brick','Tiles','Waterproofing chemical','Plywood','Screws / nails','Binding wire','Admixture'],
  machines:['Concrete mixer','Vibrator','Tower crane','JCB / excavator','Cutting machine','Drill machine','Ladder','Scaffold','Wheelbarrow','Level machine'],
  needs:['Cement','Sand','Aggregate','Steel','Blocks','Tiles','Water','Labour','Scaffold','Shuttering material'],
  remarks:['Concrete cube taken','Level checked','Curing ongoing','Material shortage','Weather issue','Waiting for drawing','Inspection pending','No remarks'],
  units:['Nos','Bag','Kg','Cu.m','Sq.m','Sq.ft','Mtr','Load','Cft'],
  skills:['Concreting','Block work','Plastering','Tiling','Steel fixing','Shuttering','Measurement','Helper work'],
  tools:['Concrete mixer','Vibrator','Cutting machine','Level machine','Scaffold','Wheelbarrow','Hand tools'],
  pref:['Concreting','Block work','Plastering','Measurement','Helper work','Supervision']},
 Mechanical:{activities:['Fabrication','Welding','Cutting / grinding','Pipe fitting','Equipment erection','Alignment','Bolt tightening','Painting / coating','Testing / commissioning','Maintenance / repair','Measurement / marking'],
  materials:['MS plate','MS angle / channel','Welding rod','Bolts / nuts','Gasket','Paint','Cutting disc','Grinding disc','MS pipe','MS flange'],
  machines:['Welding machine','Angle grinder','Gas cutter','Drill machine','Chain pulley','Crane / hydra','Air compressor','Measuring tools'],
  needs:['Welding rod','Cutting disc','Bolts','Gas cylinder','Crane','Scaffold','Labour','Spare parts'],
  remarks:['Alignment checked','Welding tested','Material shortage','Crane waiting','Inspection pending','No remarks'],
  units:['Nos','Kg','Mtr','Set','Box','Ltr'],
  skills:['Welding','Fabrication','Fitting','Alignment','Maintenance','Helper work'],
  tools:['Welding machine','Angle grinder','Gas cutter','Chain pulley','Drill machine','Measuring tools'],
  pref:['Welding','Fabrication','Fitting','Helper work','Supervision']},
 Finishing:{activities:['Painting','Putty work','Tiling','Flooring','False ceiling','Carpentry','Door / window fixing','Glass work','Polishing','Cleaning','Measurement / marking'],
  materials:['Paint','Wall putty','Floor tile','Tile adhesive','Gypsum board','Plywood','Laminate','Glass','Screws / nails','Primer'],
  machines:['Drill machine','Cutter / grinder','Sander','Ladder','Scaffold','Paint sprayer'],
  needs:['Paint','Putty','Tiles','Adhesive','Plywood','Glass','Labour','Scaffold'],
  remarks:['Finish checked','Touch-up pending','Material shortage','Colour approval pending','Inspection pending','No remarks'],
  units:['Nos','Sq.ft','Sq.m','Ltr','Kg','Box','Set'],
  skills:['Painting','Putty work','Tiling','Carpentry','False ceiling','Helper work'],
  tools:['Sander','Paint sprayer','Cutter / grinder','Drill machine','Ladder','Scaffold'],
  pref:['Painting','Tiling','Carpentry','Helper work','Supervision']},
 Safety:{activities:['Safety inspection','Toolbox talk','Barricading','Scaffold inspection','Housekeeping','PPE checking','Fire extinguisher checking','Sign board fixing','Incident follow-up','Safety training'],
  materials:['Safety net','Barricade tape','Safety sign board','Safety helmet / shoes','Fire extinguisher','Safety rope','Cones','First aid items'],
  machines:['Ladder','Scaffold','Measuring tape','Camera / phone'],
  needs:['PPE','Safety net','Sign board','Barricade','Fire extinguisher','Labour'],
  remarks:['Unsafe act corrected','PPE shortage','Inspection done','Training completed','Follow-up pending','No remarks'],
  units:['Nos','Set','Box','Mtr'],
  skills:['Safety inspection','Toolbox talk','PPE checking','Housekeeping','Training','Helper work'],
  tools:['Measuring tape','Camera / phone','Ladder','Scaffold'],
  pref:['Safety inspection','Toolbox talk','Housekeeping','Helper work','Supervision']},
 Administration:{activities:['Attendance checking','Material record','Bill / invoice work','Document filing','Site office work','Purchase follow-up','Worker record','Report preparation','Meeting / coordination','Store record'],
  materials:['Stationery set','A4 paper','Box file / folder','Register book','ID card','Printer toner'],
  machines:['Computer / laptop','Printer','Phone','Calculator'],
  needs:['Stationery','Print paper','File / folder','Approval','Signature','Transport'],
  remarks:['Approval pending','Bill submitted','Report sent','Document pending','Follow-up pending','No remarks'],
  units:['Nos','Set','Box','Page','File'],
  skills:['Record keeping','Billing','Documentation','Computer work','Coordination','Helper work'],
  tools:['Computer / laptop','Printer','Phone','Calculator'],
  pref:['Documentation','Billing','Record keeping','Coordination','Supervision']},
 ELV:{activities:['CCTV installation','Access control work','Fire alarm device fixing','Data / network cabling','PA system work','BMS work','Testing / commissioning','Fault repair','Measurement / marking'],
  materials:['Cat6 cable','CCTV camera','Access reader','Smoke detector','Speaker','Patch panel','Conduit pipe','Junction box'],
  machines:['Drill machine','Cable tester','Multimeter','Crimping tool','Ladder','Scaffold'],
  needs:['Cat6 cable','Camera','Detector','Reader','Ladder','Scaffold','Labour'],
  remarks:['System tested OK','Device not responding','Material shortage','Waiting for drawing','Inspection pending','No remarks'],
  units:['Nos','Mtr','Box','Set','Point'],
  skills:['CCTV work','Access control','Network cabling','Alarm work','Testing','Helper work'],
  tools:['Cable tester','Multimeter','Crimping tool','Drill machine','Ladder'],
  pref:['CCTV work','Network cabling','Testing','Helper work','Supervision']},
 MEP:{activities:['MEP coordination','Sleeve / opening marking','MEP inspection','Testing / commissioning','Snag rectification','Drawing coordination','Measurement / checking'],
  materials:['Sleeve pipe','Supports / clamps','Sealant','Fire sealant','Tag / label'],
  machines:['Drill machine','Ladder','Scaffold','Measuring tape','Camera / phone'],
  needs:['Approval','Drawing','Scaffold','Labour','Inspection'],
  remarks:['Coordination done','Clash found','Approval pending','Inspection pending','No remarks'],
  units:['Nos','Mtr','Set','Point'],
  skills:['Coordination','Inspection','Commissioning','Drawing reading','Supervision'],
  tools:['Measuring tape','Camera / phone','Ladder','Scaffold'],
  pref:['Coordination','Inspection','Commissioning','Supervision']},
 Interior:{activities:['Partition work','False ceiling','Wardrobe / cabinet work','Wall panelling','Flooring','Painting / polishing','Glass work','Furniture fixing','Measurement / marking'],
  materials:['Gypsum board','Plywood','Laminate sheet','Toughened glass','Paint','Wood adhesive','Hinges / hardware','Screws / nails'],
  machines:['Drill machine','Cutter / grinder','Sander','Ladder','Scaffold'],
  needs:['Plywood','Laminate','Glass','Hardware','Paint','Labour','Scaffold'],
  remarks:['Finish checked','Design approval pending','Material shortage','Touch-up pending','No remarks'],
  units:['Nos','Sq.ft','Sq.m','Sheet','Set','Box'],
  skills:['Carpentry','False ceiling','Panelling','Polishing','Measurement','Helper work'],
  tools:['Drill machine','Cutter / grinder','Sander','Ladder'],
  pref:['Carpentry','False ceiling','Panelling','Helper work','Supervision']},
 Survey:{activities:['Setting out','Level checking','Grid line marking','Benchmark transfer','Boundary survey','As-built survey','Measurement checking','Contour survey'],
  materials:['Marking paint','Survey peg','String line','Survey marker','Battery'],
  machines:['Total station','Auto level','GPS / DGPS','Measuring tape','Prism pole','Tripod'],
  needs:['Marking paint','Pegs','Battery','Helper','Drawing','Approval'],
  remarks:['Level verified','Benchmark shifted','Drawing mismatch','Re-survey needed','Inspection pending','No remarks'],
  units:['Nos','Mtr','Point','Sq.m','Acre'],
  skills:['Total station','Auto level','Setting out','Level checking','As-built survey','Helper work'],
  tools:['Total station','Auto level','GPS / DGPS','Prism pole','Measuring tape'],
  pref:['Setting out','Level checking','As-built survey','Helper work','Supervision']},
 'QA/QC':{activities:['Material inspection','Concrete cube testing','Steel checking','Work inspection','NCR follow-up','Test report preparation','Calibration checking','Snag inspection'],
  materials:['Cube mould','Test sample','Checklist','Sample label','Sample seal'],
  machines:['Compression testing machine','Slump cone','Rebound hammer','Measuring tape','Camera / phone'],
  needs:['Test report','Approval','Labour','Sample','Calibration'],
  remarks:['Test passed','Test failed','NCR raised','Report pending','Inspection pending','No remarks'],
  units:['Nos','Set','Sample','Report'],
  skills:['Inspection','Concrete testing','Documentation','NCR follow-up','Helper work'],
  tools:['Slump cone','Rebound hammer','Measuring tape','Camera / phone'],
  pref:['Inspection','Testing','Documentation','Supervision']},
 Planning:{activities:['Schedule update','Progress report','Billing measurement','Quantity take-off','BOQ preparation','Drawing register','Delay analysis','Resource planning'],
  materials:['A4 paper','Stationery set','Box file / folder'],
  machines:['Computer / laptop','Printer','Phone','Calculator'],
  needs:['Drawing','Approval','Measurement','Signature','Print paper'],
  remarks:['Report submitted','Approval pending','Measurement pending','Delay recorded','No remarks'],
  units:['Nos','Page','File','Report','Sq.m'],
  skills:['Planning','Billing','Quantity survey','Documentation','Computer work'],
  tools:['Computer / laptop','Printer','Calculator','Phone'],
  pref:['Planning','Billing','Quantity survey','Documentation']},
 Store:{activities:['Material receiving','Material issue','Stock checking','GRN preparation','Material shifting','Damage checking','Store cleaning','Record update'],
  materials:['Stock register','Bin label','Packing material','Stationery set'],
  machines:['Weighing scale','Trolley','Forklift','Computer / laptop','Phone'],
  needs:['Labour','Transport','Approval','Packing items','Register book'],
  remarks:['Stock verified','Shortage found','Damage found','GRN pending','No remarks'],
  units:['Nos','Kg','Bag','Box','Load','Set'],
  skills:['Store keeping','Stock checking','Record keeping','Material issue','Helper work'],
  tools:['Weighing scale','Trolley','Computer / laptop','Phone'],
  pref:['Store keeping','Stock checking','Material issue','Helper work']},
 General:{activities:['Material shifting','Loading / unloading','Cleaning','Site preparation','Measurement / marking','Inspection','Supervision','Repair work','Other work'],
  materials:['Cleaning material','Screws / nails','Rope','Tarpaulin sheet','Packing material'],
  machines:['Ladder','Scaffold','Crane / hydra','JCB / excavator','Wheelbarrow','Hand tools'],
  needs:['Labour','Crane','Scaffold','Ladder','Water','Power','Transport'],
  remarks:['Work completed','Work in progress','Labour shortage','Weather issue','Inspection pending','No remarks'],
  units:['Nos','Kg','Mtr','Set','Box','Load'],
  skills:['Helper work','Material shifting','Cleaning','Supervision','Measurement'],
  tools:['Hand tools','Ladder','Scaffold','Wheelbarrow'],
  pref:['Helper work','Material shifting','Cleaning','Supervision','Any work']}
};
const AREAS=['Ground floor','1st floor','2nd floor','3rd floor','4th floor','Terrace','Basement','Room','Passage','Toilet','Kitchen','Hall','Staircase','Lift area','Outside','Parking','Other'];
const BLOCKS=['A Block','B Block','C Block','Main Block','TQ Block','Hostel Block','Office Block','Other'];
const STATUSES=['Ongoing','Completed','Pending','Blocked'];
const REMARKS=['Work completed','Work in progress','Material shortage','Labour shortage','Waiting for approval','Waiting for drawing','Power / water issue','Weather issue','Safety issue','Inspection pending','No remarks','Other'];
const entryState={trade:'General',activity:'',lastMaterialItem:'',status:'Ongoing',manpower:2,siteId:'',block:'A Block',area:'Ground floor',workers:new Set(),materials:new Set(),machines:new Set(),needs:new Set(),remarks:new Set()};
function chip(label,selected,fn,other=false){const b=document.createElement('button');b.type='button';b.className='opt-chip'+(selected?' selected':'')+(other?' other':'');b.textContent=label;b.onclick=fn;return b}
function renderChips(id,items,isSel,onPick,otherLabel='Other'){const box=$(id);box.innerHTML='';items.forEach(x=>box.append(chip(x,isSel(x),()=>onPick(x))));if(otherLabel)box.append(chip(otherLabel,isSel('Other'),()=>onPick('Other'),true))}
function toggleSet(set,x){set.has(x)?set.delete(x):set.add(x)}

/* Item -> sub-types: tube 10W/20W/40W, DB 4/6/8/12-way, 1-way switch 6A/10A...
   Options always from exact stock first; standard sub-type stock-il illെങ്കil
   "Stock-il illa" aayi kanikkum, touch cheythaal aa exact name row-il varum. */
const SMART_RULES=[
 [/tube/i,'Which tube used? 10W / 20W / 40W — exact stock touch cheyyu',/tube/i,['Tube Light 10W','Tube Light 20W','Tube Light 40W']],
 [/1\s*-?\s*way|one\s*way/i,'Which 1-way switch used? Exact stock touch cheyyu',/1\s*-?\s*way|one\s*way/i,['1-way Switch 6A','1-way Switch 10A','1-way Switch 16A']],
 [/2\s*-?\s*way|two\s*way/i,'Which 2-way switch used? Exact stock touch cheyyu',/2\s*-?\s*way|two\s*way/i,['2-way Switch 6A','2-way Switch 10A']],
 [/\bdb\b|distribution board/i,'Which DB used? Exact DB stock touch cheyyu',/\bdb\b|distribution/i,['4-way SPN DB','6-way SPN DB','12-way SPN DB','4-way TPN DB','6-way TPN DB','8-way TPN DB','12-way TPN DB']],
 [/socket/i,'Which socket used? Exact stock touch cheyyu',/socket/i,['6A Socket','16A Socket','6/16A Socket']],
 [/switch/i,'Which switch used? Exact stock touch cheyyu',/switch/i,['1-way Switch 6A','1-way Switch 10A','2-way Switch 6A','2-way Switch 10A']],
 [/plate|module/i,'Which plate used? Exact stock touch cheyyu',/plate/i,['1 Module Plate','2 Module Plate','3 Module Plate','4 Module Plate','6 Module Plate','8 Module Plate','12 Module Plate']],
 [/exhaust/i,'Which exhaust fan used? Exact stock touch cheyyu',/exhaust/i,['Exhaust Fan']],
 [/fan/i,'Which fan used? Exact stock touch cheyyu',/fan/i,['Ceiling Fan','Exhaust Fan','Wall Fan']],
 [/light|batten|bulb|downlight/i,'Which light used? Exact stock touch cheyyu',/tube|light|batten|downlight|bulb/i,['Tube Light 10W','Tube Light 20W','Tube Light 40W']],
 [/wire|wiring/i,'Which wire used? Size touch cheyyu, metre count chodikkum',/wire/i,['1.0 Sq.mm Wire','1.5 Sq.mm Wire','2.5 Sq.mm Wire','4 Sq.mm Wire','6 Sq.mm Wire']],
 [/cable/i,'Which cable used? Exact stock touch cheyyu, metre count chodikkum',/cable/i,[]],
 [/conduit/i,'Which conduit / fitting used? Exact stock touch cheyyu',/conduit|bend|adapter|bush|saddle/i,['20mm Conduit Pipe','25mm Conduit Pipe','32mm Conduit Pipe']],
 [/earth/i,'Which earthing material used? Exact stock touch cheyyu',/earth|rod|strip|pit/i,[]],
 [/rccb|rcbo/i,'Which RCCB used? Exact stock touch cheyyu',/rccb|rcbo/i,['25A RCCB','40A RCCB','63A RCCB']],
 [/mcb|breaker/i,'Which MCB used? Exact stock touch cheyyu',/mcb|breaker/i,['6A MCB','10A MCB','16A MCB','20A MCB','25A MCB','32A MCB']],
 [/rose/i,'Which ceiling rose used? Exact stock touch cheyyu',/rose/i,['Ceiling Rose']],
 [/bell/i,'Which bell push used? Exact stock touch cheyyu',/bell/i,['Bell Push']],
 [/pipe|plumbing/i,'Which pipe / fitting used? Exact stock touch cheyyu',/pipe|elbow|tee|valve|tap/i,[]],
 [/cement|concrete/i,'Which material used? Exact stock touch cheyyu',/cement|sand|aggregate|concrete/i,[]],
 [/tile/i,'Which tile / adhesive used? Exact stock touch cheyyu',/tile|adhesive/i,[]],
 [/paint/i,'Which paint used? Exact stock touch cheyyu',/paint|primer|putty/i,[]],
];
function subTypeSort(a,b){const nums=x=>(String(x.name||x).match(/\d+(\.\d+)?/g)||[]).map(Number);
 const na=nums(a),nb=nums(b);for(let i=0;i<Math.max(na.length,nb.length);i++){const d=(na[i]||0)-(nb[i]||0);if(d)return d}
 return String(a.name||a).localeCompare(String(b.name||b))}
function smartStockOptions(){
 const act=entryState.activity==='Other'?($('#activityCustom')?.value||''):entryState.activity;
 /* Typed/chip item names trigger sub-types; digits included (1-way, 2.5 wire).
    Row already exact stock select cheythittundെങ്കil aa row trigger alla. */
 const typed=[...document.querySelectorAll('.mat-name')].filter(x=>x.value.trim()&&!x.dataset.id).map(x=>x.value.trim());
 const chipItems=[...entryState.materials].filter(x=>x!=='Other');
 const sources=[entryState.lastMaterialItem,...typed.reverse(),...chipItems.reverse()].filter(Boolean);
 let rule=null;
 for(const src of sources){rule=SMART_RULES.find(r=>r[0].test(src));if(rule)break}
 if(!rule&&act)rule=SMART_RULES.find(r=>r[0].test(act));
 if(!rule)return null;
 const opts=data.materials.filter(m=>rule[2].test(m.name)).sort(subTypeSort);
 const norm=x=>String(x).toLowerCase().replace(/[^a-z0-9]/g,'');
 const stdPresent=std=>{const keys=[...(std.match(/\d+(\.\d+)?\s*(sq\.?mm|way|module|mm|w|a)?/gi)||[]).map(norm),
   ...(std.match(/tpn|spn|exhaust|ceiling|wall/gi)||[]).map(norm)];
  return opts.some(m=>keys.length?keys.every(k=>norm(m.name).includes(k)):norm(m.name)===norm(std))};
 const missing=(rule[3]||[]).filter(std=>!stdPresent(std));
 return{question:rule[1],opts,missing};
}

function removeGenericRows(selectedName){
 const rule=SMART_RULES.find(r=>r[0].test(selectedName));if(!rule)return;
 $$('.material-row').forEach(r=>{const n=r.querySelector('.mat-name');
  if(n.value.trim()&&n.value.trim()!==selectedName&&!n.dataset.id&&!r.querySelector('.mat-qty').value&&rule[0].test(n.value))r.remove()});
}
function addExactMaterial(stock){
 let row=[...$$('.material-row')].find(r=>r.querySelector('.mat-name').dataset.id===String(stock.id));
 if(!row){const empty=[...$$('.material-row')].find(r=>r.querySelector('.mat-name').value.trim()&&!r.querySelector('.mat-name').dataset.id&&SMART_RULES.some(rl=>rl[0].test(r.querySelector('.mat-name').value)))||[...$$('.material-row')].find(r=>!r.querySelector('.mat-name').value.trim());row=materialRow(stock.name,stock);if(empty)empty.replaceWith(row);else $('#materialRows').append(row)}
 removeGenericRows(stock.name);
 row.querySelector('.mat-qty').focus();row.querySelector('.mat-qty').select();
 renderSmartMaterial();
}
function addStandardMaterial(name){
 let row=[...$$('.material-row')].find(r=>r.querySelector('.mat-name').value.trim()===name);
 if(!row){const empty=[...$$('.material-row')].find(r=>r.querySelector('.mat-name').value.trim()&&!r.querySelector('.mat-name').dataset.id&&SMART_RULES.some(rl=>rl[0].test(r.querySelector('.mat-name').value)))||[...$$('.material-row')].find(r=>!r.querySelector('.mat-name').value.trim());row=materialRow(name);if(empty)empty.replaceWith(row);else $('#materialRows').append(row)}
 removeGenericRows(name);
 row.querySelector('.mat-qty').focus();row.querySelector('.mat-qty').select();
 renderSmartMaterial();
}
function renderSmartMaterial(){
 const box=$('#smartMaterial');if(!box)return;
 const smart=smartStockOptions();
 if(!smart){box.innerHTML='';return}
 const selected=new Set($$('.material-row').map(r=>r.querySelector('.mat-name').dataset.id));
 const chosenNames=new Set($$('.material-row').map(r=>r.querySelector('.mat-name').value.trim()));
 box.innerHTML=`<div class="smart-box"><h4>${esc(smart.question)}</h4><p>Stock-il ulla exact type touch cheyyu, pinne quantity kodukku.</p><div class="smart-grid">${smart.opts.map(m=>`<button type="button" class="smart-opt ${selected.has(String(m.id))?'selected':''}" data-smart-id="${esc(m.id)}">${esc(m.name)}<small>Stock: ${esc(m.balance??0)} ${esc(m.unit||'Nos')}</small></button>`).join('')}${(smart.missing||[]).map(n=>`<button type="button" class="smart-opt missing ${chosenNames.has(n)?'selected':''}" data-smart-name="${esc(n)}">${esc(n)}<small>Stock-il illa · new aayi add aavum</small></button>`).join('')}${!smart.opts.length&&!(smart.missing||[]).length?'<p>Stock-il matching material illa. Below type cheythu add cheyyaam.</p>':''}</div></div>`;
 box.querySelectorAll('[data-smart-id]').forEach(b=>b.onclick=()=>{const m=data.materials.find(x=>String(x.id)===b.dataset.smartId);if(m)addExactMaterial(m)});
 box.querySelectorAll('[data-smart-name]').forEach(b=>b.onclick=()=>addStandardMaterial(b.dataset.smartName));
}
const STD_MATERIALS={
 Electrical:['4-way SPN DB|Nos','6-way SPN DB|Nos','12-way SPN DB|Nos','4-way TPN DB|Nos','6-way TPN DB|Nos','8-way TPN DB|Nos','12-way TPN DB|Nos','Ceiling Rose|Nos','Ceiling Fan|Nos','Exhaust Fan|Nos','Tube Light 10W|Nos','Tube Light 20W|Nos','Tube Light 40W|Nos','LED Bulb 9W|Nos','LED Panel Light 12W|Nos','LED Panel Light 18W|Nos','1.0 Sq.mm Wire|Mtr','1.5 Sq.mm Wire|Mtr','2.5 Sq.mm Wire|Mtr','4 Sq.mm Wire|Mtr','6 Sq.mm Wire|Mtr','XLPE Armoured Cable|Mtr','1-way Switch 6A|Nos','1-way Switch 10A|Nos','1-way Switch 16A|Nos','2-way Switch 6A|Nos','2-way Switch 10A|Nos','6A Socket|Nos','16A Socket|Nos','6/16A Socket|Nos','Bell Push|Nos','1 Module Plate|Nos','2 Module Plate|Nos','3 Module Plate|Nos','4 Module Plate|Nos','6 Module Plate|Nos','8 Module Plate|Nos','12 Module Plate|Nos','6A MCB|Nos','10A MCB|Nos','16A MCB|Nos','20A MCB|Nos','25A MCB|Nos','32A MCB|Nos','25A RCCB|Nos','40A RCCB|Nos','63A RCCB|Nos','20mm Conduit Pipe|Mtr','25mm Conduit Pipe|Mtr','32mm Conduit Pipe|Mtr','Conduit Bend|Nos','Conduit Coupler|Nos','PVC Junction Box|Nos','GI Modular Metal Box|Nos','Earthing Rod|Nos','GI Earth Strip|Mtr','Insulation Tape|Nos','Fan Extension Rod|Nos','Cable Lug|Nos','Cable Gland|Nos','Cable Tray|Mtr','5A Strip Connector|Nos'],
 Civil:['Cement OPC 53|Bag','Cement PPC|Bag','M-Sand|Cu.m','River Sand|Cu.m','20mm Aggregate|Cu.m','12mm Aggregate|Cu.m','40mm Aggregate|Cu.m','Ready Mix Concrete|Cu.m','TMT Steel 8mm|Kg','TMT Steel 10mm|Kg','TMT Steel 12mm|Kg','TMT Steel 16mm|Kg','TMT Steel 20mm|Kg','Binding Wire|Kg','Clay Brick|Nos','AAC Block 100mm|Nos','AAC Block 200mm|Nos','Concrete Block|Nos','Laterite Stone|Nos','Shuttering Plywood 12mm|Sheet','Shuttering Plate|Sq.m','MS Prop / Jack|Nos','Scaffolding Pipe|Mtr','Waterproofing Compound|Ltr','Curing Compound|Ltr','Admixture|Ltr','Anti-termite Chemical|Ltr','Hessian Cloth|Sq.m','Cover Block|Nos','Chair Spacer|Nos','Nails|Kg','GI Wire|Kg','PVC Waterstop|Mtr','Expansion Joint Filler|Sq.m','Plaster Sand|Cu.m','Stone Dust|Cu.m','Rubble Stone|Cu.m','Filling Soil|Cu.m','DPC Membrane Sheet|Sq.m','Bitumen|Kg'],
 Plumbing:['15mm CPVC Pipe|Mtr','20mm CPVC Pipe|Mtr','25mm CPVC Pipe|Mtr','32mm CPVC Pipe|Mtr','40mm UPVC Pipe|Mtr','50mm UPVC Pipe|Mtr','75mm SWR Pipe|Mtr','110mm SWR Pipe|Mtr','160mm SWR Pipe|Mtr','15mm GI Pipe|Mtr','20mm GI Pipe|Mtr','25mm GI Pipe|Mtr','25mm PPR Pipe|Mtr','CPVC Elbow|Nos','CPVC Tee|Nos','CPVC Coupler|Nos','CPVC Reducer|Nos','CPVC End Cap|Nos','Ball Valve|Nos','Gate Valve|Nos','Check Valve|Nos','Angle Valve|Nos','Bib Tap|Nos','Pillar Tap|Nos','Mixer Tap|Nos','Shower Set|Set','Health Faucet|Nos','EWC (Western Closet)|Nos','Indian Closet|Nos','Wash Basin|Nos','Kitchen Sink|Nos','Concealed Cistern|Nos','Flush Tank|Nos','Floor Trap|Nos','Nahani Trap|Nos','P-Trap / S-Trap|Nos','Bottle Trap|Nos','Floor Drain Jali|Nos','Solvent Cement|Ltr','Teflon Tape|Nos','Pipe Clamp|Nos','Water Tank|Nos','Water Pump Set|Set','Water Heater (Geyser)|Nos','Manhole Cover|Nos','Inspection Chamber|Nos','Septic Tank|Nos','Hemp Thread Seal|Kg'],
 Fire:['25mm MS Fire Pipe|Mtr','32mm MS Fire Pipe|Mtr','40mm MS Fire Pipe|Mtr','50mm MS Fire Pipe|Mtr','65mm MS Fire Pipe|Mtr','80mm MS Fire Pipe|Mtr','100mm MS Fire Pipe|Mtr','150mm MS Fire Pipe|Mtr','Sprinkler Head|Nos','Flexible Sprinkler Drop|Nos','Hydrant Valve|Nos','Landing Valve|Nos','Hose Reel Drum|Nos','Fire Hose 15m|Nos','Branch Pipe with Nozzle|Nos','Butterfly Valve|Nos','Fire Gate Valve|Nos','Fire Check Valve|Nos','Pressure Gauge|Nos','Flow Switch|Nos','Alarm Valve|Nos','Fire Extinguisher ABC|Nos','CO2 Extinguisher|Nos','Fire Bucket|Nos','Smoke Detector|Nos','Heat Detector|Nos','Manual Call Point|Nos','Hooter / Sounder|Nos','Fire Alarm Panel|Nos','Fire Cable 2C|Mtr','Grooved Coupling|Nos','Flange Set|Set','Pipe Support / Hanger|Nos','Red Oxide Primer|Ltr','Fire Signage Board|Nos'],
 HVAC:['GI Duct Sheet|Sq.m','Pre-insulated Duct Panel|Sq.m','Duct Insulation|Sq.m','Nitrile Insulation|Sq.m','Copper Pipe 1/4 inch|Mtr','Copper Pipe 3/8 inch|Mtr','Copper Pipe 1/2 inch|Mtr','Copper Pipe 5/8 inch|Mtr','Copper Pipe 3/4 inch|Mtr','Refrigerant Gas R32|Kg','Refrigerant Gas R410A|Kg','Refrigerant Gas R22|Kg','Chilled Water Pipe|Mtr','Chilled Water GI Pipe|Mtr','Butterfly Valve (HVAC)|Nos','Ball Valve (HVAC)|Nos','PICV / Balancing Valve|Nos','Flange Set (HVAC)|Set','Duct Flange / Corner|Nos','Flexible Duct|Mtr','Volume Control Damper|Nos','Fire Damper|Nos','Grille|Nos','Diffuser|Nos','Linear Slot Diffuser|Nos','Air Filter|Nos','AHU|Nos','FCU|Nos','Split AC Indoor|Nos','Split AC Outdoor|Nos','VRF Indoor Unit|Nos','Exhaust Fan (HVAC)|Nos','Fresh Air Fan|Nos','Thermostat|Nos','Drain Pipe AC|Mtr','Support / Thread Rod|Mtr','Duct Sealant|Ltr','Aluminium Tape|Nos'],
 ELV:['Cat6 Cable|Mtr','Cat6A Cable|Mtr','Fibre Optic Cable|Mtr','CCTV Camera Dome|Nos','CCTV Camera Bullet|Nos','PTZ Camera|Nos','NVR / DVR|Nos','Network Switch|Nos','Patch Panel|Nos','IO Faceplate|Nos','RJ45 Connector|Nos','Patch Cord|Nos','Access Reader|Nos','EM Lock|Nos','Exit Switch|Nos','Door Controller|Nos','PA Speaker|Nos','PA Amplifier|Nos','Microphone|Nos','Intercom Handset|Nos','Video Door Phone|Nos','BMS Controller|Nos','DDC Panel|Nos','Temperature Sensor|Nos','Addressable Smoke Detector|Nos','Fire Alarm Cable|Mtr','Speaker Cable|Mtr','Coaxial Cable|Mtr','HDMI Cable|Mtr','Server Rack|Nos','UPS|Nos','SMPS Power Supply|Nos','25mm PVC Conduit (ELV)|Mtr','Cable Tray (ELV)|Mtr','Junction Box (ELV)|Nos'],
 MEP:['Cable Tray|Mtr','Thread Rod|Mtr','Anchor Fastener|Nos','Pipe Support|Nos','Duct Support|Nos','MS Angle|Kg','MS Channel|Kg','Welding Rod|Kg','Cutting Wheel|Nos','Grinding Wheel|Nos','PVC Insulation Tape|Nos','Sealant Tube|Nos','Fire Sealant|Ltr','Sleeve Pipe|Mtr','Diamond Core Bit|Nos','Paint Primer|Ltr','Enamel Paint|Ltr','Thinner|Ltr','GI Binding Wire|Kg','Nut Bolt Set|Set','Washer|Nos','Expansion Bolt|Nos','Clamp Set|Set','Ladder Aluminium|Nos','Scaffold Set|Set'],
 Finishing:['Wall Putty|Kg','Primer|Ltr','Interior Emulsion Paint|Ltr','Exterior Paint|Ltr','Enamel Paint|Ltr','Texture Paint|Ltr','Vitrified Tile|Sq.m','Ceramic Tile|Sq.m','Wall Tile|Sq.m','Tile Adhesive|Kg','Tile Grout|Kg','Granite Slab|Sq.m','Marble Slab|Sq.m','Skirting Tile|Mtr','Gypsum Board|Sq.m','False Ceiling Grid|Sq.m','POP Powder|Kg','Ready Plaster Mix|Bag','Waterproof Coating|Ltr','Wood Polish|Ltr','Melamine Polish|Ltr','Sand Paper|Nos','Masking Tape|Nos','Paint Brush|Nos','Paint Roller|Nos','Silicone Sealant|Nos','Epoxy Flooring|Ltr','Vinyl Flooring|Sq.m','Laminate Sheet|Sq.m','Flush Door|Nos','Door Frame|Nos','UPVC Window|Sq.m','Glass Panel|Sq.m','SS Handrail|Mtr','MS Grill|Sq.m'],
 Interior:['Plywood 18mm|Sq.m','Plywood 12mm|Sq.m','MDF Board|Sq.m','HDHMR Board|Sq.m','Laminate Sheet|Sq.m','Veneer Sheet|Sq.m','Acrylic Sheet|Sq.m','Edge Band Tape|Mtr','Hinge Set|Set','Drawer Channel|Set','Handle / Knob|Nos','Wardrobe Lock|Nos','Mirror|Sq.m','Toughened Glass|Sq.m','Curtain Rod|Mtr','Curtain Fabric|Mtr','Wallpaper|Sq.m','Wall Panel / Louver|Sq.m','Gypsum False Ceiling|Sq.m','LED Profile Light|Mtr','Wardrobe Unit|Nos','Kitchen Cabinet Unit|Nos','TV Unit|Nos','Study Table|Nos','Bed Unit|Nos','Sofa Set|Set','Chair|Nos','Carpet|Sq.m','Screw Box|Box','Wood Adhesive|Ltr'],
 Mechanical:['MS Pipe|Mtr','SS Pipe|Mtr','MS Angle|Kg','MS Channel|Kg','MS Plate|Kg','GI Sheet|Sq.m','Welding Rod E6013|Kg','Cutting Gas Cylinder|Nos','Oxygen Cylinder|Nos','Bearing|Nos','Motor|Nos','Gearbox|Nos','Centrifugal Pump|Nos','Coupling|Nos','MS Flange Set|Set','Gasket Sheet|Sq.m','Nut and Bolt Set|Set','Anchor Bolt|Nos','Chain Pulley Block|Nos','Wire Rope|Mtr','Shackle|Nos','Industrial Gate Valve|Nos','Pressure Gauge|Nos','Lubricant Oil|Ltr','Grease|Kg','Belt / Pulley|Nos','Fan Blade|Nos','GI Duct|Sq.m','Glass Wool Insulation|Sq.m','Enamel Paint (Mechanical)|Ltr'],
 Survey:['Survey Peg / Stake|Nos','Marking Paint|Ltr','Chalk Powder|Kg','Lime Powder|Kg','Measuring Tape 30m|Nos','Ranging Rod|Nos','Prism Pole|Nos','Benchmark Plate|Nos','Boundary Stone|Nos','String Line / Thread|Mtr','Wooden Peg|Nos','MS Nail / Spike|Nos','Marking Spray Paint|Nos','Field Book|Nos','Drawing Print|Nos','AA Battery Set|Set','Tripod Stand|Nos','Level Staff|Nos','Total Station Battery|Nos','GPS Battery|Nos'],
 Safety:['Safety Helmet|Nos','Safety Shoes (Pair)|Pair','Safety Gloves (Pair)|Pair','Safety Goggles|Nos','Ear Plugs (Pair)|Pair','Dust Mask|Nos','N95 Mask|Nos','Reflective Jacket|Nos','Full Body Harness|Nos','Safety Belt|Nos','Safety Net|Sq.m','Barricade Tape Roll|Nos','Caution Board|Nos','Safety Sign Board|Nos','Fire Extinguisher ABC (Safety)|Nos','First Aid Kit|Nos','Eye Wash Bottle|Nos','Welding Shield|Nos','Face Shield|Nos','Gum Boots (Pair)|Pair','Rain Coat|Nos','Hand Sanitizer|Ltr','Drinking Water Can|Nos','Ladder Safety Tag|Nos','Scaffold Tag|Nos','Permit Book|Nos','Toolbox Talk Register|Nos','Safety Cone|Nos','Blinker Light|Nos','Life Buoy|Nos'],
 'QA/QC':['Concrete Cube Mould|Nos','Slump Cone Set|Set','Rebound Hammer|Nos','Moisture Meter|Nos','Cover Meter|Nos','Cube Test Sample|Nos','Steel Test Sample|Nos','Cement Test Sample|Nos','Aggregate Test Sample|Nos','Water Test Sample|Nos','Paint Thickness Gauge|Nos','Vernier Caliper|Nos','Spirit Level|Nos','Plumb Bob|Nos','Straight Edge|Nos','Measuring Tape 5m|Nos','Thermometer|Nos','Sample Bag|Nos','Label / Tag|Nos','Test Report File|Nos','Calibration Sticker|Nos','pH Test Strip|Nos','Chloride Test Kit|Nos'],
 Planning:['Drawing Print A3|Nos','BOQ Print Set|Set','Schedule Chart|Nos','Progress Photo Print|Nos','Stationery Set|Set','A4 Paper Ream|Nos','Printer Toner|Nos','File Folder|Nos','Measurement Book|Nos','Bill Format Print|Nos','Site Diary|Nos','Attendance Register|Nos','Material Register|Nos','Work Order Copy|Nos','RA Bill File|Nos'],
 Store:['Material Issue Slip Book|Nos','Gate Pass Book|Nos','Stock Register|Nos','Bin Card|Nos','Weighing Scale|Nos','Tarpaulin Sheet|Sq.m','Storage Rack|Nos','Pallet|Nos','Lock and Key|Nos','Sealing Tape Roll|Nos','Marker Pen|Nos','Label Sticker Pack|Nos','Empty Gunny Bag|Nos','Drum / Barrel|Nos','Jerry Can|Nos','Tool Issue Register|Nos','Diesel|Ltr','Petrol|Ltr','Engine Oil|Ltr','Grease|Kg'],
 Administration:['A4 Paper|Ream','Printer Toner|Nos','Stationery Set|Set','Box File / Folder|Nos','Attendance Sheet|Nos','ID Card|Nos','Visitor Register|Nos','Courier Cover|Nos','Drinking Water Jar|Nos','Tea / Coffee Pack|Kg','Cleaning Material|Set','Hand Sanitizer|Ltr','Tissue Pack|Nos','Office Chair|Nos','Office Table|Nos','Computer / Laptop|Nos','UPS 600VA|Nos','Extension Board|Nos','Notice Board|Nos','First Aid Kit (Office)|Nos'],
 General:['Diesel|Ltr','Drinking Water|Nos','Tarpaulin Sheet|Sq.m','Rope|Mtr','GI Wire|Kg','Wire Nails|Kg','Screws|Box','Silicone Sealant|Nos','Touch-up Enamel Paint|Ltr','Cleaning Cloth|Nos','Broom|Nos','Bucket|Nos','Mug|Nos','Extension Cable|Mtr','Work Light|Nos','Aluminium Ladder|Nos','Scaffold Set|Set','Tool Kit|Set','First Aid Kit|Nos','Safety Helmet|Nos','Cotton Gloves (Pair)|Pair','Dust Mask|Nos','Permanent Marker|Nos','Packing Tape|Nos']
};
/* Common name: similar stock names (DB 6way TPN, 20W tube, 3MD plate...)
   standard common name aayi kanikkum, duplicate merge aavum.
   Wrong entries-um zero/negative stock-um entry list-il ninnu delete —
   real company stock DB-il delete cheyyilla, Material page-il kanum. */
const JUNK_MATERIAL=/^(test|demo|sample|xxx+|asdf|lorem|material\s*\d*|item\s*\d*|new|old|misc|other|na|n\/a|-+|\d+)$/i;
function commonMaterialName(name,std){
 const raw=String(name||'').trim();if(!raw)return raw;
 const n=' '+raw.toLowerCase().replace(/[^a-z0-9.]+/g,' ').replace(/\s+/g,' ')+' ';
 let m;
 if((m=n.match(/(\d+)\s*way\s*(tpn|spn)/))||(m=n.match(/(tpn|spn)\s*(\d+)\s*way/)&&[m[0],m[2],m[1]]))
  return `${m[1]}-way ${m[2].toUpperCase()} DB`;
 if((m=n.match(/\btube\b[^0-9]*(\d+)\s*w\b/))||(m=n.match(/\b(\d+)\s*w\b[^a-z]*(?:led\s*)?(?:tube|batten)/)))
  return `Tube Light ${m[1]}W`;
 if((m=n.match(/(\d+)\s*(?:md|module|mod)\b[^a-z]*(?:outer\s*)?plate/))||(m=n.match(/(?:outer\s*)?plate[^0-9]*(\d+)\s*(?:md|module|mod)\b/)))
  return `${m[1]} Module Plate`;
 if((m=n.match(/([\d.]+)\s*(?:sq\s*mm|sqmm)\b[^a-z]*wire/))||(m=n.match(/wire[^0-9]*([\d.]+)\s*(?:sq\s*mm|sqmm)\b/)))
  return `${parseFloat(m[1])} Sq.mm Wire`;
 if((m=n.match(/([12])\s*way\s*switch\s*(\d+)\s*a\b/)))return `${m[1]}-way Switch ${m[2]}A`;
 if((m=n.match(/\b(\d+(?:\/\d+)?)\s*a\s*socket\b/)))return `${m[1]}A Socket`;
 if((m=n.match(/\b(\d+)\s*a\s*(mcb|rccb)\b/))||(m=n.match(/\b(mcb|rccb)\s*(\d+)\s*a\b/)&&[m[0],m[2],m[1]]))
  return `${m[1]}A ${m[2].toUpperCase()}`;
 if((m=n.match(/\b(\d+)\s*mm\s*conduit\b/)))return `${m[1]}mm Conduit Pipe`;
 if(/\bceiling\s*rose\b|\brose\b/.test(n)&&!/rose\s*wood/.test(n))return 'Ceiling Rose';
 if(/\bexhaust\s*fan\b/.test(n))return 'Exhaust Fan';
 if(/\bceiling\s*fan\b/.test(n)||/^\s*fan\s*$/.test(n))return 'Ceiling Fan';
 if(/\bbell\s*push\b/.test(n))return 'Bell Push';
 if(/\bstrip\s*connector\b/.test(n))return '5A Strip Connector';
 if(/\bcable\s*gland\b/.test(n))return 'Cable Gland';
 if(/\bextension\s*rod\b/.test(n))return 'Fan Extension Rod';
 /* Generic: standard name-inte ella vaakkum stock name-il undെങ്കil,
    numbers same aanenkil common name thanne. */
 const toks=s=>new Set(String(s).toLowerCase().replace(/[^a-z0-9.]+/g,' ').split(' ').filter(t=>t&&!['nos','pcs','pc','item','material','the','and'].includes(t)));
 const nums=s=>[...String(s).matchAll(/\d+(?:\.\d+)?/g)].map(x=>parseFloat(x[0])).sort((a,b)=>a-b).join(',');
 const nt=toks(raw);let best=null,bestScore=0;
 for(const s of std||[]){const st=toks(s.name);if(!st.size||nums(s.name)!==nums(raw))continue;
  const hit=[...st].filter(t=>nt.has(t)).length,score=hit/st.size;
  if(score===1&&st.size>=2&&score>=bestScore){best=s.name;bestScore=score}}
 return best||raw;
}
function allEntryMaterials(){
 const trade=entryState.trade;
 const stock=(data.materials||[]).filter(m=>materialDept(m)===trade||(trade==='General'&&materialDept(m)==='General'));
 const std=(STD_MATERIALS[trade]||[]).map(x=>{const[n,u]=x.split('|');return{name:n,unit:u||autoUnit(n)}})
  .filter(x=>!JUNK_MATERIAL.test(x.name.trim()));
 const norm=x=>String(x).toLowerCase().replace(/[^a-z0-9]/g,'');
 const byCommon=new Map(),zeroCommon=new Set();
 for(const m of stock){
  if(!m.name||JUNK_MATERIAL.test(String(m.name).trim()))continue; /* wrong entry delete */
  const common=commonMaterialName(m.name,std),bal=Number(m.balance);
  if(!(bal>0)){zeroCommon.add(norm(common));continue} /* zero stock delete from list */
  const item={id:m.id,name:common,unit:m.unit||autoUnit(common),balance:m.balance};
  const prev=byCommon.get(norm(common));
  if(!prev||Number(item.balance)>Number(prev.balance))byCommon.set(norm(common),item); /* similar duplicate merge */
 }
 const seen=new Set([...byCommon.keys(),...zeroCommon]);
 const extra=std.filter(x=>!seen.has(norm(x.name)))
  .map(x=>({id:'',name:x.name,unit:x.unit,balance:null}));
 const order=n=>{const i=std.findIndex(x=>norm(x.name)===norm(n));return i<0?999:i};
 return [...byCommon.values(),...extra]
  .sort((a,b)=>order(a.name)-order(b.name)||a.name.localeCompare(b.name));
}
/* Engineer/Supervisor material list upload cheythaal running app-il
   auto update: poll + app thirichu varumbol + Entry open cheyyumbol. */
let matRefreshBusy=false;
async function refreshMaterials(silent=true){
 if(matRefreshBusy||guestMode||rolePreview||!company||!session)return;
 matRefreshBusy=true;
 try{const rows=await rest(`/materials?company_id=eq.${company.id}&select=*&order=name`);
  const sig=r=>r.map(m=>m.id+':'+m.name+':'+m.balance+':'+(m.department||'')).join('|');
  if(sig(rows)!==sig(data.materials||[])){data.materials=rows;
   if($('#entryDialog')?.open)renderMaterialGrid();
   rendered.delete('material');if(currentPage==='material')renderMaterial();
   if(!silent)toast('Material list updated ✓')}
 }catch{}finally{matRefreshBusy=false}
}
setInterval(()=>refreshMaterials(true),60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshMaterials(true)});
window.addEventListener('focus',()=>refreshMaterials(true));
/* Group items oru column: type options nere select-il.
   DB -> 4/6/8/12-way TPN/SPN, Tube -> 10/20/40W,
   Outer Plate -> 2/3/4/6/8/12 MD, ella department-um same. */
const MAT_GROUPS=[
 [/^(\d+-way (?:TPN|SPN)) DB(?:\s*\(.*\))?$/,'DB',m=>m[1]],
 [/^Tube Light (\d+W)$/,'Tube Light',m=>m[1]],
 [/^(\d+) Module Plate$/,'Outer Plate',m=>m[1]+' MD'],
 [/^([\d.]+) Sq\.mm Wire$/,'Wire',m=>m[1]+' Sq.mm'],
 [/^(\d+A) MCB$/,'MCB',m=>m[1]],[/^(\d+A) RCCB$/,'RCCB',m=>m[1]],
 [/^([12]-way Switch \d+A)$/,'Switch',m=>m[1]],[/^([\d/]+A) Socket$/,'Socket',m=>m[1]],
 [/^(\d+mm) Conduit Pipe$/,'Conduit Pipe',m=>m[1]],
 [/^Cement (.+)$/,'Cement',m=>m[1]],
 [/^(\d+mm) Aggregate$/,'Aggregate',m=>m[1]],
 [/^TMT Steel (\d+mm)$/,'TMT Steel',m=>m[1]],
 [/^AAC Block (\d+mm)$/,'AAC Block',m=>m[1]],
 [/^(\d+mm) (CPVC|UPVC|SWR|GI) Pipe$/,null,(m)=>m[1],m=>m[2]+' Pipe'],
 [/^(\d+mm) MS Fire Pipe$/,'Fire Pipe',m=>m[1]],
 [/^Copper Pipe (.+)$/,'Copper Pipe',m=>m[1]],
 [/^Refrigerant Gas (.+)$/,'Refrigerant Gas',m=>m[1]],
 [/^(Cat6A?) Cable$/,'Network Cable',m=>m[1]],
 [/^CCTV Camera (.+)$/,'CCTV Camera',m=>m[1]],
 [/^(.+) Tile$/,'Tile',m=>m[1]],
 [/^Plywood (\d+mm)$/,'Plywood',m=>m[1]],
 [/^MS (Angle|Channel|Plate)$/,'MS Steel',m=>m[1]],
 [/^LED Panel Light (\d+W)$/,'LED Panel Light',m=>m[1]],
 [/^Safety (Helmet|Gloves Pair|Goggles|Shoes Pair)$/,'Safety PPE',m=>m[1]],
 [/^(.+) Paint(?: \(Mechanical\))?$/,'Paint',m=>m[1]],
 [/^(.+) Pipe$/,'Pipe',m=>m[1]],
];
function matGroup(name){for(const[re,label,typeFn,labelFn]of MAT_GROUPS){const m=String(name).match(re);
 if(m)return{label:labelFn?labelFn(m):label,type:typeFn(m)}}return null}
function renderMaterialGrid(){
 const box=$('#materialGrid');if(!box)return;
 const prev={};box.querySelectorAll('.mat-count').forEach(i=>{if(i.value)prev[i.dataset.name]=i.value});
 const items=allEntryMaterials(),groups=new Map(),singles=[];
 for(const m of items){const g=matGroup(m.name);
  if(g){if(!groups.has(g.label))groups.set(g.label,{label:g.label,opts:[]});
   groups.get(g.label).opts.push({...m,type:g.type})}
  else singles.push(m)}
 const field=m=>`<label class="mat-count-field" data-search="${esc(m.name.toLowerCase())}"><span>${esc(m.name)} <small>(${esc(m.unit)})${m.balance!=null?' · stock '+esc(m.balance):''}</small></span><input class="mat-count" type="number" min="0" step="any" inputmode="decimal" data-name="${esc(m.name)}" data-unit="${esc(m.unit)}" data-id="${esc(m.id||'')}" value="${esc(prev[m.name]||'')}" placeholder="0"></label>`;
 const gfield=g=>{const sel=g.opts.find(o=>prev[o.name])||g.opts[0];
  return `<div class="mat-count-field mat-group-field" data-search="${esc((g.label+' '+g.opts.map(o=>o.name+' '+o.type).join(' ')).toLowerCase())}">
   <span>${esc(g.label)} <small>type select cheyyu</small></span>
   <div class="mat-group-row"><select class="mat-type" aria-label="${esc(g.label)} type">${g.opts.map(o=>`<option value="${esc(o.name)}" data-unit="${esc(o.unit)}" data-id="${esc(o.id||'')}" ${o===sel?'selected':''}>${esc(o.type)}${o.balance!=null?' · stock '+esc(o.balance):''}</option>`).join('')}</select>
   <input class="mat-count" type="number" min="0" step="any" inputmode="decimal" data-name="${esc(sel.name)}" data-unit="${esc(sel.unit)}" data-id="${esc(sel.id||'')}" value="${esc(prev[sel.name]||'')}" placeholder="${esc(sel.unit)}"></div></div>`};
 /* Group order: first appearance in material list */
 const seen=new Set(),html=[];
 for(const m of items){const g=matGroup(m.name);
  if(g&&groups.get(g.label).opts.length>1){if(seen.has(g.label))continue;seen.add(g.label);html.push(gfield(groups.get(g.label)))}
  else html.push(field(m))}
 box.innerHTML=html.join('');
 box.querySelectorAll('.mat-type').forEach(sel=>sel.onchange=()=>{
  const o=sel.selectedOptions[0],inp=sel.closest('.mat-group-field').querySelector('.mat-count');
  inp.dataset.name=o.value;inp.dataset.unit=o.dataset.unit;inp.dataset.id=o.dataset.id;inp.placeholder=o.dataset.unit;inp.focus()});
}
function renderAdditionalRows(){const box=$('#additionalRows');if(!box||box.children.length)return;
 box.innerHTML=[1,2,3,4].map(i=>`<div class="add-entry-row"><input class="add-name" placeholder="Material ${i}"><input class="add-qty" type="number" min="0" step="any" inputmode="decimal" placeholder="Count"><select class="add-unit"><option>Nos</option><option>Mtr</option><option>Box</option><option>Set</option><option>Kg</option><option>Ltr</option><option>Bag</option></select></div>`).join('')}
function renderEntryOptions(){renderMaterialGrid();renderAdditionalRows();renderSmartMaterial()}
function fillAreaSelects(){}

/* Material details chodikkum: Make, Type/Variety, Specification, Count.
   Category anusarichu chips; "Ariyilla" option undu, submit block cheyyilla. */
const SPEC_RULES=[
 [/tube|light|batten|bulb|downlight/i,{makes:['Philips','Wipro','Havells','Crompton','Syska'],variety:['LED batten','Tube rod','Panel light','Bulb','Downlight'],spec:['Cool white','Warm white','Natural white','2 ft','4 ft']}],
 [/\bdb\b|distribution/i,{makes:['L&T','Schneider','Hager','ABB','Siemens','Havells'],variety:['SPN','TPN'],spec:['With RCCB','Without RCCB','Metal','Plastic']}],
 [/switch|socket|plate|bell/i,{makes:['Anchor','Legrand','Schneider','GM','Crabtree','Norisys','Havells'],variety:['Modular','Piano'],spec:['White','Grey','6A','10A','16A']}],
 [/wire|cable/i,{makes:['Polycab','Finolex','Havells','RR Kabel','V-Guard'],variety:['FR','FRLS','ZHFR','Armoured','Unarmoured'],spec:['Red','Black','Green','Blue','Yellow','2 core','3 core','4 core']}],
 [/fan/i,{makes:['Crompton','Orient','Usha','Havells','Atomberg'],variety:['BLDC','Normal','Ceiling','Exhaust','Wall'],spec:['1200mm','1400mm','900mm','White','Brown']}],
 [/mcb|rccb|rcbo|breaker/i,{makes:['L&T','Schneider','Hager','ABB','Siemens'],variety:['C-curve','B-curve','D-curve','RCCB'],spec:['SP','DP','TP','FP','30mA','100mA']}],
 [/conduit|pipe/i,{makes:['Precision','Pressfit','Finolex','Supreme'],variety:['PVC','FR PVC','CPVC','UPVC'],spec:['20mm','25mm','32mm','40mm']}],
 [/rose|lug|gland|tape|rod/i,{makes:['Anchor','GM','Pressfit','Dowells','Steelgrip'],variety:['Normal','Heavy duty'],spec:['White','Black']}],
 [/cement/i,{makes:['UltraTech','ACC','Ambuja','Ramco','Malabar'],variety:['OPC 53','OPC 43','PPC'],spec:['50 Kg bag']}],
 [/paint|primer|putty/i,{makes:['Asian Paints','Berger','Nerolac','Dulux'],variety:['Emulsion','Enamel','Primer','Putty'],spec:['White','1 Ltr','4 Ltr','10 Ltr','20 Ltr']}],
 [/tile/i,{makes:['Kajaria','Somany','Johnson','Nitco'],variety:['Ceramic','Vitrified','Matt','Glossy'],spec:['2x2 ft','2x4 ft','1x1.5 ft']}],
];
function specRuleFor(name){return SPEC_RULES.find(r=>r[0].test(name||''))?.[1]||null}
function renderSpecBox(row){
 const name=row.querySelector('.mat-name').value.trim();
 const box=row.querySelector('.mat-spec');if(!box)return;
 if(!name||!row.querySelector('.mat-name').dataset.id&&(entryState.materials.has(name)||SMART_RULES.some(r=>r[0].test(name))&&!/\d/.test(name))){box.innerHTML='';box.classList.add('hidden');return}
 const rule=specRuleFor(name);
 const groups=rule?[['make','Make (brand) etha?',rule.makes],['variety','Type / variety etha?',rule.variety],['spec','Specification entha?',rule.spec]]
  :[['make','Make (brand) etha?',[]],['spec','Specification entha?',[]]];
 box.classList.remove('hidden');
 box.innerHTML=groups.map(([key,label,opts])=>`<div class="spec-group"><span>${label}</span><div class="spec-chips">${opts.map(o=>`<button type="button" class="spec-chip ${row.dataset[key]===o?'selected':''}" data-spec-key="${key}" data-spec-val="${esc(o)}">${esc(o)}</button>`).join('')}<button type="button" class="spec-chip ${row.dataset[key]==='Ariyilla'?'selected':''}" data-spec-key="${key}" data-spec-val="Ariyilla">Ariyilla</button></div><input class="spec-other" data-spec-other="${key}" placeholder="Vere aanenkil type cheyyu" value="${row.dataset[key]&&row.dataset[key]!=='Ariyilla'&&!opts.includes(row.dataset[key])?esc(row.dataset[key]):''}"></div>`).join('')
  +`<div class="spec-count">Count: mukalil quantity kodukku (${esc(row.querySelector('.mat-unit').value)})</div>`;
 box.querySelectorAll('[data-spec-key]').forEach(b=>b.onclick=()=>{const k=b.dataset.specKey;row.dataset[k]=row.dataset[k]===b.dataset.specVal?'':b.dataset.specVal;renderSpecBox(row)});
 box.querySelectorAll('[data-spec-other]').forEach(inp=>inp.oninput=()=>{row.dataset[inp.dataset.specOther]=inp.value.trim()});
}
function materialDetailName(row){
 const name=row.querySelector('.mat-name').value.trim();
 const parts=[['Make',row.dataset.make],['Type',row.dataset.variety],['Spec',row.dataset.spec]].filter(([,v])=>v&&v!=='Ariyilla').map(([k,v])=>k+': '+v);
 return parts.length?name+' ('+parts.join(', ')+')':name;
}

function autoUnit(name){const n=String(name||'').toLowerCase();
 const stock=matchStock(name);if(stock&&stock.unit)return stock.unit;
 if(/wire|cable|conduit|pipe|duct|copper piping/.test(n))return'Mtr';
 if(/cement/.test(n))return'Bag';
 if(/sand|aggregate|concrete/.test(n))return'Cu.m';
 if(/steel|angle|channel|plate|insulation|refrigerant|gas/.test(n))return'Kg';
 if(/paint|solvent|chemical|admixture/.test(n))return'Ltr';
 if(/tiles|sheet|plywood/.test(n))return'Sq.m';
 return'Nos'}
function materialRow(name='',stockArg=null){const div=document.createElement('div');div.className='material-row';
 const stock=stockArg||exactStock(name);const unit=stock?.unit||autoUnit(name);
 const units=[...new Set([unit,...ENTRY_OPTIONS[entryState.trade].units,'Nos','Mtr'])];
 div.innerHTML=`<input class="mat-name" placeholder="Material type cheyyu — tube, DB, 1way switch..." value="${esc(name)}" data-id="${stock?esc(stock.id):''}" autocomplete="off">
 <input class="mat-qty" type="number" min="0" step="any" value="" aria-label="Quantity" placeholder="${unit==='Mtr'?'How many metres?':'How many? '+unit}">
 <select class="mat-unit" aria-label="Unit (editable)">${units.map(u=>`<option ${unit===u?'selected':''}>${u}</option>`).join('')}</select>
 <button type="button" aria-label="Remove">✕</button><div class="mat-spec hidden"></div><div class="mat-balance">${stock?`Stock: ${esc(stock.balance??0)} ${esc(stock.unit||'Nos')} · exact material selected`:''}</div><div class="mat-suggest hidden"></div>`;
 const nameEl=div.querySelector('.mat-name'),qtyEl=div.querySelector('.mat-qty'),unitEl=div.querySelector('.mat-unit'),sug=div.querySelector('.mat-suggest'),bal=div.querySelector('.mat-balance');
 const choose=m=>{nameEl.value=m.name;nameEl.dataset.id=m.id;unitEl.value=m.unit||autoUnit(m.name);qtyEl.placeholder=unitEl.value==='Mtr'?'How many metres?':'How many? '+unitEl.value;bal.textContent=`Stock: ${m.balance??0} ${m.unit||'Nos'} · exact material selected`;sug.classList.add('hidden');renderSpecBox(div);qtyEl.focus();qtyEl.select();renderSmartMaterial()};
 const showSuggest=()=>{const q=nameEl.value.toLowerCase().trim();
  const smart=smartStockOptions();
  let list=data.materials.filter(m=>!q||m.name.toLowerCase().includes(q)||q.split(/\s+/).every(t=>m.name.toLowerCase().includes(t)));
  if(smart)list.sort((a,b)=>(smart.opts.includes(b)-smart.opts.includes(a))||Number(b.balance||0)-Number(a.balance||0));
  list=list.slice(0,12);
  sug.innerHTML=list.length?list.map(m=>`<button type="button" data-id="${esc(m.id)}"><span>${esc(m.name)}</span><small>${esc(m.balance??0)} ${esc(m.unit||'Nos')}</small></button>`).join(''):'<button type="button" disabled>No stock match — new material aayi add aavum</button>';
  sug.classList.remove('hidden');
  sug.querySelectorAll('[data-id]').forEach(b=>b.onmousedown=e=>{e.preventDefault();const m=data.materials.find(x=>String(x.id)===b.dataset.id);if(m)choose(m)});};
 unitEl.onchange=()=>{unitEl.dataset.manual='1';renderSpecBox(div);qtyEl.placeholder=unitEl.value==='Mtr'?'How many metres?':'How many? '+unitEl.value};
 nameEl.onfocus=showSuggest;
 nameEl.onblur=()=>setTimeout(()=>sug.classList.add('hidden'),180);
 nameEl.oninput=()=>{entryState.lastMaterialItem=nameEl.value.trim();const exact=exactStock(nameEl.value);nameEl.dataset.id=exact?exact.id:'';bal.textContent=exact?`Stock: ${exact.balance??0} ${exact.unit||'Nos'} · exact material selected`:'';
  if(!unitEl.dataset.manual){const u=exact?.unit||autoUnit(nameEl.value);
   if(![...unitEl.options].some(o=>o.value===u))unitEl.add(new Option(u,u));
   unitEl.value=u;qtyEl.placeholder=u==='Mtr'?'How many metres?':'How many? '+u;bal.textContent=exact?bal.textContent:('Count medium suggest: '+u+(u==='Mtr'?' — wire/cable/pipe metre-il':''))}
  renderSpecBox(div);showSuggest();renderSmartMaterial()};
 renderSpecBox(div);
 div.querySelector('button').onclick=()=>{div.remove();renderSmartMaterial()};return div}
function syncMaterialRows(){
 const rows=$$('#materialRows .material-row');
 const byName=new Map(rows.map(r=>[r.querySelector('.mat-name').value,r]));
 $('#materialRows').innerHTML='';
 entryState.materials.forEach(name=>{if(name!=='Other')$('#materialRows').append(byName.get(name)||materialRow(name))});
 rows.forEach(r=>{if(!r.parentNode)$('#materialRows').append(r)});
}
$('#matSearch')?.addEventListener('input',e=>{const q=e.target.value.toLowerCase().trim();$$('#materialGrid .mat-count-field').forEach(f=>f.classList.toggle('hidden',!!q&&!f.dataset.search.includes(q)))});
function workerDetailRow(name='',id=''){const d=document.createElement('div');d.className='grid2 entry-grid2 worker-detail-row';d.innerHTML=`<label>Worker name<input class="wd-name" placeholder="Name" value="${esc(name)}"></label><label>Number / ID<input class="wd-id" placeholder="Number / ID" value="${esc(id)}"></label>`;return d}
$('#addWorkerDetail').onclick=()=>{const r=workerDetailRow();$('#workerDetailRows').append(r);r.querySelector('.wd-name').focus()};
$('#newEntryBtn').onclick=()=>{if(!canCreateEntry())return toast('Admin entry venda — approve cheyyu');const f=$('#entryForm');f.reset();f.date.value=today();f.date.max=today();
 Object.assign(entryState,{trade:isAdmin()?(myDept()||'General'):myDept(),activity:'',status:'Ongoing',manpower:0,siteId:data.sites[0]?.id||'',block:'',area:''});
 entryState.workers.clear();if(me?.id)entryState.workers.add(me.id);
 entryState.materials.clear();entryState.machines.clear();entryState.needs.clear();entryState.remarks.clear();entryState.lastMaterialItem='';
 $('#siteSelect').innerHTML=data.sites.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');
 $('#workerDetailsBox').classList.toggle('hidden',!(isSiteEngineer()||isSupervisorJob()));
 $('#workerDetailRows').innerHTML='';if(isSiteEngineer()||isSupervisorJob()){const ws=data.members.filter(m=>m.role==='worker'&&m.status==='approved');(ws.length?ws.slice(0,6):[null,null,null]).forEach(m=>$('#workerDetailRows').append(workerDetailRow(m?.profiles?.full_name||'',m?(m.employee_id||m.profiles?.employee_id||'') :'')))}
 $('#materialRows').innerHTML='';renderEntryOptions();refreshMaterials(true);
 $('#entryDialog').showModal()};
$('#closeEntry').onclick=()=>$('#entryDialog').close();
$('#addMaterial').onclick=()=>{const r=materialRow('');$('#materialRows').append(r);r.querySelector('.mat-name').focus()};
function collectEntryMaterials(){
 const grid=$$('#materialGrid .mat-count').filter(i=>Number(i.value)>0).map(i=>({material_name:i.dataset.name,qty:Number(i.value),unit:i.dataset.unit,stock_id:i.dataset.id||null}));
 const free=$$('.material-row').map(r=>({material_name:materialDetailName(r),qty:Number(r.querySelector('.mat-qty').value||0),unit:r.querySelector('.mat-unit').value,stock_id:r.querySelector('.mat-name').dataset.id||null})).filter(m=>m.material_name&&m.qty>0);
 const add=$$('#additionalRows .add-entry-row').map(r=>({material_name:r.querySelector('.add-name').value.trim(),qty:Number(r.querySelector('.add-qty').value||0),unit:r.querySelector('.add-unit').value,stock_id:null})).filter(m=>m.material_name&&m.qty>0);
 return [...grid,...free,...add];
}
$('#entryForm').addEventListener('submit',async e=>{e.preventDefault();if(!canCreateEntry())return toast('Admin entry venda — approve cheyyu');const f=new FormData(e.target);
 const activity=$('#workDone').value.trim();
 if(!activity)return toast('എന്ത് പണി ചെയ്തു എന്ന് type cheyyu');
 const bf=$('#blockFloor').value.trim();const block=bf;const area='';
 entryState.status=$('#statusSelect').value;
 const manualWorkers=(isSiteEngineer()||isSupervisorJob())?$$('.worker-detail-row').map(r=>({name:r.querySelector('.wd-name').value.trim(),id:r.querySelector('.wd-id').value.trim()})).filter(w=>w.name||w.id):[];
 const manpower=Number($('#workersCount').value||0)||manualWorkers.length;
 const ambiguous=$$('.material-row').map(r=>r.querySelector('.mat-name')).find(el=>{const n=el.value.trim();return n&&!el.dataset.id&&data.materials.filter(m=>m.name.toLowerCase().includes(n.toLowerCase())).length>1});
 if(ambiguous)return toast('Exact stock material touch cheythu select cheyyu: '+ambiguous.value);
 const noQty=$$('.material-row').find(r=>r.querySelector('.mat-name').value.trim()&&!(Number(r.querySelector('.mat-qty').value)>0));
 if(noQty){noQty.querySelector('.mat-qty').focus();return toast('Count kodukku: '+noQty.querySelector('.mat-name').value.trim()+' — '+noQty.querySelector('.mat-unit').value+' ethra?')}
 const remarks=[...entryState.remarks].filter(x=>x!=='Other'&&x!=='No remarks');
 const workerTag=(manualWorkers.length||entryState.workers.size)?'[workers]'+[...manualWorkers.map(w=>(w.name||'Worker')+'|'+w.id+'|present'),...(manualWorkers.length?[]:[...entryState.workers].map(id=>{const m=data.members.find(x=>x.user_id===id);return (m?.profiles?.full_name||me.full_name)+'|'+(memberEmp(id)||'')+'|present'}))].join(';')+'[/workers]':'';
 if($('#remarkText').value.trim())remarks.push($('#remarkText').value.trim());
 if(guestMode){
  const mats=collectEntryMaterials();
  const macs=[...entryState.machines].filter(x=>x!=='Other');
  if(entryState.machines.has('Other')&&$('#machineCustom').value.trim())macs.push($('#machineCustom').value.trim());
  const needs=[...entryState.needs].filter(x=>x!=='Other');
  if(entryState.needs.has('Other')&&$('#needCustom').value.trim())needs.push($('#needCustom').value.trim());
  const g=guestStore();g.entries=g.entries||[];
  g.entries.unshift({id:'guest-e-'+Date.now(),entry_date:f.get('date'),block,area,work_done:`${entryState.trade} — ${activity}`,
   work_status:entryState.status,manpower,remarks:[workerTag,...remarks,...(needs.length?['Needs: '+needs.join(', ')+(''?' ('+''+')':'')]:[])].join(' · '),
   entry_materials:mats,entry_machines:macs.map(machine_name=>({machine_name}))});
  saveGuestStore(g);guestStockAdjust(mats,-1);loadGuestData();logDate=f.get('date');$('#entryDialog').close();toast('Saved · stock deducted (this phone)');rendered.clear();renderApp();switchTab('log');return;
 }
 try{const rows=await rest('/daily_entries',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({
   company_id:company.id,site_id:f.get('site'),worker_id:me.id,entry_date:f.get('date'),block,area,
   work_done:`${entryState.trade} — ${activity}`,work_status:entryState.status,manpower,remarks:[workerTag,...remarks].filter(Boolean).join(' · '),approval:'pending'})});
  const entry=rows[0];
  const mats=collectEntryMaterials().map(m=>{const stock=data.materials.find(x=>String(x.id)===String(m.stock_id))||exactStock(m.material_name.replace(/ \(Make:.*\)$/,''));return{entry_id:entry.id,material_id:stock?stock.id:null,material_name:m.material_name,qty:m.qty,unit:m.unit}});
  for(const m of mats)if(!m.material_id){try{const created=await rest('/materials?on_conflict=company_id,site_id,name',
    {method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},
     body:JSON.stringify({company_id:company.id,site_id:f.get('site'),name:m.material_name.replace(/ \(Make:.*\)$/,''),unit:m.unit,balance:0,low_threshold:0})});
    if(created&&created[0])m.material_id=created[0].id}catch{}}
  if(mats.length)await rest('/entry_materials',{method:'POST',body:JSON.stringify(mats)});
  if(isAdmin())await rest('/rpc/approve_entry',{method:'POST',body:JSON.stringify({p_entry:entry.id})});
  const macs=[...entryState.machines].filter(x=>x!=='Other');
  if(entryState.machines.has('Other')&&$('#machineCustom').value.trim())macs.push($('#machineCustom').value.trim());
  if(macs.length)await rest('/entry_machines',{method:'POST',body:JSON.stringify(macs.map(machine_name=>({entry_id:entry.id,machine_name})))});
  const needs=[...entryState.needs].filter(x=>x!=='Other');
  if(entryState.needs.has('Other')&&$('#needCustom').value.trim())needs.push($('#needCustom').value.trim());
  for(const item of needs)await rest('/requirements',{method:'POST',body:JSON.stringify({company_id:company.id,site_id:f.get('site'),requested_by:me.id,entry_id:entry.id,item,qty:'',note:`From ${entryState.trade} daily entry`,status:'pending'})});
  logDate=f.get('date');$('#entryDialog').close();toast(isAdmin()?'Entry saved · stock auto deducted':'Entry submitted for admin approval');reload('log');if(window.syncSoon)syncSoon();
 }catch(err){toast(err.message)}});
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){let refreshing=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(refreshing||sessionStorage.getItem('worklyra_sw60'))return;refreshing=true;sessionStorage.setItem('worklyra_sw60','1');location.reload()});navigator.serviceWorker.register('sw.js?v=60',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{})}

/* Role Preview: sample data only, writes blocked, exit restores Admin */
window.startRolePreview=label=>{
 const dept=$('#previewDept')?.value||'Electrical';
 if(!savedReal)savedReal={me,membership,company,data,currentPage};
 loadDemo();
 const perm=label==='Company Admin'?'admin':label==='Labour'?'worker':'supervisor';
 const uid=label==='Labour'?'demo-w2':label==='Company Admin'?'demo-admin':'demo-w1';
 me={...me,id:uid,job_role:label,trade:label==='Company Admin'?null:dept,designation:label,full_name:savedReal.me.full_name,email:savedReal.me.email};
 membership={id:'preview-m',user_id:uid,role:perm,status:'approved',job_role:label};
 rolePreview={label,dept};
 const b=$('#rolePreviewBanner');b.classList.remove('hidden');
 $('#rolePreviewText').textContent='Preview: '+label+(label==='Company Admin'?'':' · '+dept)+' · sample data';
 rendered.clear();renderApp();switchTab('attendance');toast('Previewing as '+label);
};
window.exitRolePreview=async()=>{
 rolePreview=null;$('#rolePreviewBanner').classList.add('hidden');
 if(savedReal){({me,membership,company,data}=savedReal);savedReal=null}
 if(PREVIEW){loadDemo();rendered.clear();renderApp();switchTab('settings')}
 else{try{await loadData()}catch{} rendered.clear();renderApp();switchTab('settings')}
 toast('Back to Company Admin');
};
boot();
