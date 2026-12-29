const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const CFG=window.WORKLYRA_CONFIG||{},SB=(CFG.supabaseUrl||'').replace(/\/$/,''),ANON=CFG.supabaseAnonKey||'';
const today=()=>new Date().toISOString().slice(0,10);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let session=null;try{session=JSON.parse(localStorage.getItem('worklyra_session'))}catch{}
let me=null,company=null,membership=null,data={sites:[],materials:[],entries:[],requirements:[],attendance:[],files:[],members:[]};
const PREVIEW=true; /* Temporary: hide login, demo inside. Set false after Google/email setup. */
let theme=localStorage.getItem('worklyra_theme')||'light';document.body.classList.toggle('dark',theme==='dark');
let currentPage='log',calCursor=new Date(),selectedDate=today(),calPersonId='';
const role=()=>membership?.role||'viewer',isAdmin=()=>role()==='admin',isSuper=()=>['admin','supervisor'].includes(role()),canEdit=()=>['admin','supervisor','worker'].includes(role());
function toast(m){const t=$('#toast');t.textContent=m;t.classList.remove('hidden');setTimeout(()=>t.classList.add('hidden'),6500)}
async function api(path,opts={},base='/rest/v1'){
 if(PREVIEW)throw new Error('Preview mode — changes save aavilla');
 if(!SB||!ANON)throw new Error('Setup pending');
 const r=await fetch(SB+base+path,{...opts,headers:{apikey:ANON,Authorization:'Bearer '+(session?.access_token||ANON),'Content-Type':'application/json',...(opts.headers||{})}});
 const txt=await r.text();let body=null;try{body=txt?JSON.parse(txt):null}catch{body=txt}
 if(!r.ok)throw new Error(body?.message||body?.msg||body?.error_description||body?.error||('Error '+r.status));
 return body;
}
const rest=(p,o)=>api(p,o,'/rest/v1'),auth=(p,o)=>api(p,o,'/auth/v1');
function saveSession(s){session=s;if(s)localStorage.setItem('worklyra_session',JSON.stringify(s));else localStorage.removeItem('worklyra_session')}
(function(){try{const hp=new URLSearchParams(location.hash.slice(1));if(hp.get('access_token')){saveSession({access_token:hp.get('access_token'),refresh_token:hp.get('refresh_token'),expires_in:hp.get('expires_in'),token_type:hp.get('token_type')});history.replaceState(null,'',location.pathname)}else if(hp.get('error_description'))setTimeout(()=>toast(hp.get('error_description')),300)}catch{}})();
async function refreshSession(){
 if(!session?.refresh_token)return false;
 try{const s=await auth('/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})});saveSession(s);return true}catch{saveSession(null);return false}
}
async function ensureProfile(name,employeeId){
 const u=session.user;
 await rest('/profiles?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},
  body:JSON.stringify({id:u.id,email:u.email||(u.phone?u.phone+'@phone.worklyra.local':u.id+'@worklyra.local'),full_name:name||u.user_metadata?.full_name||u.user_metadata?.name||(u.email?u.email.split('@')[0]:u.phone||'Member'),employee_id:employeeId||u.user_metadata?.employee_id||null})});
 const rows=await rest(`/profiles?id=eq.${u.id}&select=*`);me=rows[0];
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
  rest(`/daily_entries?${q}&select=*,entry_materials(*),entry_machines(*),profiles(full_name,employee_id),sites(name)&order=entry_date.desc,created_at.desc&limit=200`),
  rest(`/requirements?${q}&select=*,profiles(full_name,employee_id),sites(name)&order=created_at.desc`),
  rest(`/attendance?${q}&select=*,profiles(full_name,employee_id),sites(name)&order=att_date.desc&limit=1000`),
  rest(`/files?${q}&select=*,file_targets(*),sites(name)&order=created_at.desc`),
  rest(`/memberships?${q}&select=*,profiles(full_name,email,employee_id)&order=created_at.asc`)]);
 data={sites,materials,entries,requirements,attendance,files,members};
}
const memberName=id=>data.members.find(m=>m.user_id===id)?.profiles?.full_name||'';
const memberEmp=id=>data.members.find(m=>m.user_id===id)?.employee_id||data.members.find(m=>m.user_id===id)?.profiles?.employee_id||'';
const idBadge=id=>memberEmp(id)?` <span class="pill">ID ${esc(memberEmp(id))}</span>`:'';
function show(view){['loginView','signupView','otpView','setupView','appView'].forEach(v=>$('#'+v).classList.toggle('hidden',v!==view))}

function loadDemo(){
 const d=n=>{const x=new Date();x.setDate(x.getDate()-n);return x.toISOString().slice(0,10)};
 me={id:'demo-admin',full_name:'Shameem KC',email:'preview@worklyra.local',employee_id:'29491'};
 company={id:'demo-company',name:'Demo Company',invite_code:'DEMO26'};
 membership={id:'demo-m1',user_id:me.id,role:'admin',status:'approved',employee_id:'29491'};
 const members=[
  {id:'demo-m1',user_id:'demo-admin',role:'admin',status:'approved',employee_id:'29491',profiles:{full_name:'Shameem KC',email:'preview@worklyra.local',employee_id:'29491'}},
  {id:'demo-m2',user_id:'demo-w1',role:'supervisor',status:'approved',employee_id:'1002',profiles:{full_name:'Arun Kumar',email:'arun@demo.local',employee_id:'1002'}},
  {id:'demo-m3',user_id:'demo-w2',role:'worker',status:'approved',employee_id:'1003',profiles:{full_name:'Nimal Raj',email:'nimal@demo.local',employee_id:'1003'}},
  {id:'demo-m4',user_id:'demo-w3',role:'worker',status:'approved',employee_id:'1004',profiles:{full_name:'Sourav Das',email:'sourav@demo.local',employee_id:'1004'}},
  {id:'demo-m5',user_id:'demo-w4',role:'worker',status:'pending',employee_id:'1005',profiles:{full_name:'New Worker',email:'new@demo.local',employee_id:'1005'}}];
 const sites=[{id:'demo-site1',name:'GMC Kasaragod',location:'Kasaragod'},{id:'demo-site2',name:'Teachers Quarters',location:'Kasaragod'}];
 const attendance=[];
 for(let i=0;i<12;i++){attendance.push({id:'demo-a'+i,worker_id:'demo-admin',site_id:'demo-site1',att_date:d(i),mark:i===3?'half':i===6?'absent':'present',status:'approved',in_time:'08:30:00',out_time:'17:30:00',area:'Girls Hostel',sites:{name:'GMC Kasaragod'}})}
 attendance.push({id:'demo-ap1',worker_id:'demo-w2',site_id:'demo-site1',att_date:d(0),mark:'present',status:'pending',in_time:'08:40:00',out_time:null,area:'2nd floor',sites:{name:'GMC Kasaragod'}});
 attendance.push({id:'demo-ap2',worker_id:'demo-w3',site_id:'demo-site1',att_date:d(0),mark:'present',status:'approved',in_time:'08:35:00',out_time:null,area:'3rd floor',sites:{name:'GMC Kasaragod'}});
 data={sites,members,attendance,
  materials:[{id:'demo-mat1',name:'Tube Light 20W',unit:'Nos',balance:514,low_threshold:50},{id:'demo-mat2',name:'Ceiling Fan',unit:'Nos',balance:91,low_threshold:20},{id:'demo-mat3',name:'Tube Light 10W',unit:'Nos',balance:2,low_threshold:10},{id:'demo-mat4',name:'2.5 Sq.mm Wire',unit:'Mtr',balance:320,low_threshold:100}],
  entries:[
   {id:'demo-e1',site_id:'demo-site1',worker_id:'demo-w2',entry_date:d(0),block:'A Block',area:'2nd floor',work_done:'Tube light fixing and DB dressing completed in 6 rooms.',work_status:'Ongoing',manpower:4,remarks:'Sample entry',approval:'pending',profiles:{full_name:'Nimal Raj',employee_id:'1003'},sites:{name:'GMC Kasaragod'},entry_materials:[{material_name:'Tube Light 20W',qty:12,unit:'Nos'}],entry_machines:[{machine_name:'Drill machine'},{machine_name:'Ladder'}]},
   {id:'demo-e2',site_id:'demo-site1',worker_id:'demo-admin',entry_date:d(1),block:'B Block',area:'3rd floor',work_done:'Ceiling rose fixing and wiring check completed.',work_status:'Completed',manpower:3,remarks:'',approval:'approved',profiles:{full_name:'Shameem KC',employee_id:'29491'},sites:{name:'GMC Kasaragod'},entry_materials:[{material_name:'Ceiling Rose',qty:16,unit:'Nos'}],entry_machines:[{machine_name:'Multimeter'}]},
   {id:'demo-e3',site_id:'demo-site2',worker_id:'demo-w3',entry_date:d(2),block:'TQ Block',area:'Ground floor',work_done:'DB fixing and cable termination in progress.',work_status:'Ongoing',manpower:2,remarks:'',approval:'approved',profiles:{full_name:'Sourav Das',employee_id:'1004'},sites:{name:'Teachers Quarters'},entry_materials:[{material_name:'2.5 Sq.mm Wire',qty:45,unit:'Mtr'}],entry_machines:[{machine_name:'Crimping tool'}]}],
  requirements:[
   {id:'demo-r1',item:'Extension rod 2m',qty:'17 Nos',note:'For hall fans',status:'pending',profiles:{full_name:'Shameem KC'},sites:{name:'GMC Kasaragod'}},
   {id:'demo-r2',item:'Tube Light 10W',qty:'25 Nos',note:'Stock low',status:'approved',profiles:{full_name:'Arun Kumar'},sites:{name:'GMC Kasaragod'}}],
  files:[
   {id:'demo-f1',title:'Girls Hostel Electrical Drawing',category:'Drawing',file_name:'GH-Electrical-GFC.pdf',size_bytes:2450000,created_at:d(1),expires_at:d(-6),status:'active',sites:{name:'GMC Kasaragod'},file_targets:[{user_id:'demo-w2',downloaded_at:d(0)},{user_id:'demo-w3',downloaded_at:null}]},
   {id:'demo-f2',title:'Safety Instructions',category:'Safety',file_name:'Safety.pdf',size_bytes:320000,created_at:d(3),expires_at:d(-4),status:'erased',erase_reason:'all downloaded',sites:{name:'GMC Kasaragod'},file_targets:[{user_id:'demo-w2',downloaded_at:d(2)}]}]};
 currentPage='attendance';
}
async function boot(){
 if(PREVIEW){loadDemo();renderApp();show('appView');return}
 if(!SB||!ANON){$('#setupNotice').classList.remove('hidden');show('loginView');return}
 if(!session){show('loginView');return}
 try{
  const u=await auth('/user');session.user=u;saveSession(session);
  await ensureProfile();await loadMembership();
  if(!membership||membership.status!=='approved'){
   $('#setupUser').textContent=me.full_name+' · '+me.email+(me.employee_id?' · ID '+me.employee_id:'');
   $('#pendingBox').classList.toggle('hidden',!(membership&&membership.status==='pending'));
   show('setupView');return;
  }
  await loadData();renderApp();show('appView');
 }catch(e){if(await refreshSession())return boot();toast(e.message);show('loginView')}
}
$('#authForm').addEventListener('submit',async e=>{
 e.preventDefault();const f=new FormData(e.target);
 try{const s=await auth('/token?grant_type=password',{method:'POST',body:JSON.stringify({email:String(f.get('email')||'').trim().toLowerCase(),password:f.get('password')})});
  saveSession(s);await ensureProfile();toast('Welcome');boot();
 }catch(err){toast(err.message)}
});
$('#openSignup').onclick=()=>show('signupView');
$('#backToLogin').onclick=()=>show('loginView');
$('#googleLogin').onclick=()=>{location.href=SB+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(location.origin+location.pathname)};
let otpMode='phone';
function openOtp(mode){otpMode=mode;$('#otpTitle').textContent=mode==='phone'?'Phone OTP login':'Email OTP login';$('#otpTargetLabel').firstChild.textContent=mode==='phone'?'Phone number':'Email';const t=$('#otpTarget');t.value='';t.placeholder=mode==='phone'?'+91XXXXXXXXXX':'you@company.com';t.type=mode==='phone'?'tel':'email';$('#otpCode').value='';show('otpView')}
$('#phoneOtpLogin').onclick=()=>openOtp('phone');
$('#emailOtpLogin').onclick=()=>openOtp('email');
$('#otpBack').onclick=()=>show('loginView');
function otpTargetVal(){let v=$('#otpTarget').value.trim();if(otpMode==='phone'){v=v.replace(/[\s-]/g,'');if(/^[6-9]\d{9}$/.test(v))v='+91'+v}return v.toLowerCase()}
$('#sendOtp').onclick=async()=>{const v=otpTargetVal();if(!v)return toast(otpMode==='phone'?'Phone number enter cheyyu':'Email enter cheyyu');
 try{await auth('/otp',{method:'POST',body:JSON.stringify(otpMode==='phone'?{phone:v,create_user:true}:{email:v,create_user:true})});toast('OTP ayachu. Code enter cheyyu.')}
 catch(err){toast(/rate limit/i.test(err.message)?'OTP limit kazhinju. Kurach kazhinju try cheyyu.':/not enabled|provider|unsupported|sms/i.test(err.message)?(otpMode==='phone'?'Phone OTP setup pending aanu. Email login use cheyyu.':'Email OTP setup pending aanu.'):err.message)}};
$('#otpForm').addEventListener('submit',async e=>{e.preventDefault();const v=otpTargetVal(),token=$('#otpCode').value.trim();
 if(!v||!token)return toast('OTP code enter cheyyu');
 try{const s=await auth('/verify',{method:'POST',body:JSON.stringify(otpMode==='phone'?{type:'sms',phone:v,token}:{type:'email',email:v,token})});
  saveSession(s);await ensureProfile();toast('Welcome');boot()}catch(err){toast(err.message)}});
$('#signupForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const f=new FormData(e.target),email=String(f.get('email')||'').trim().toLowerCase(),password=String(f.get('password')||'');
 if(!email||!password)return toast('Email + password enter cheyyu');
 if(password.length<6)return toast('Password minimum 6 characters venam');
 try{const s=await auth('/signup',{method:'POST',body:JSON.stringify({email,password,
   data:{full_name:String(f.get('name')||'').trim(),employee_id:String(f.get('employeeId')||'').trim()}})});
  if(s.access_token){saveSession(s);await ensureProfile(f.get('name'),f.get('employeeId'));toast('Account ready');boot()}
  else{toast('Account created. Email-il confirmation link vannittundu, athu open cheythu login cheyyu.');show('loginView')}
 }catch(err){toast(/rate limit/i.test(err.message)?'Email limit kazhinju. Kurach kazhinju try cheyyu, allenkil admin Supabase-il Confirm email OFF cheyyanam.':err.message)}
});
async function logout(){if(PREVIEW)return toast('Preview mode aanu. Login setup naale.');try{await auth('/logout',{method:'POST'})}catch{}saveSession(null);me=company=membership=null;show('loginView')}
$('#setupLogout').onclick=logout;$('#refreshSetup').onclick=boot;
$('#createCompanyForm').addEventListener('submit',async e=>{
 e.preventDefault();const f=new FormData(e.target);
 try{await rest('/rpc/create_company',{method:'POST',body:JSON.stringify({p_name:f.get('companyName'),p_site_name:f.get('siteName')||null,p_employee_id:me.employee_id||null})});
  toast('Company created · you are admin');boot()}catch(err){toast(err.message)}
});
$('#joinCompanyForm').addEventListener('submit',async e=>{
 e.preventDefault();const f=new FormData(e.target);
 try{await rest('/rpc/join_company',{method:'POST',body:JSON.stringify({p_invite_code:String(f.get('inviteCode')).trim().toUpperCase(),p_role:f.get('role'),p_employee_id:me.employee_id||null})});
  toast('Join request sent · admin approval venam');boot()}catch(err){toast(err.message)}
});
function renderApp(){
 $('#siteLine').textContent=data.sites.length?data.sites[0].name+(data.sites.length>1?' +'+(data.sites.length-1)+' sites':''):'No site yet';
 $('#companyLine').textContent=company.name;
 $('#userName').textContent=me.full_name;$('#userRole').textContent=role().toUpperCase()+(me.employee_id?' · ID '+me.employee_id:'');
 $('#todayLine').textContent=new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 $('#heroSub').textContent=role()==='worker'?'Mark attendance, add today’s work, used materials and requirements.':'Approve entries, watch stock, requirements and working status.';
 $('#newEntryBtn').style.display=canEdit()&&data.sites.length?'':'none';
 renderStats();renderAttendance();renderLog();renderMaterial();renderStatus();renderRequirements();renderApprovals();renderFiles();renderReports();renderAdmin();renderSettings();
 const pending=data.entries.filter(e=>e.approval==='pending').length+data.requirements.filter(r=>r.status==='pending').length+data.members.filter(m=>m.status==='pending').length+data.attendance.filter(a=>a.status==='pending').length;
 $('#approvalBadge').textContent=pending||'';
 $$('#tabs button').forEach(b=>{if(b.dataset.tab==='admin')b.style.display=isAdmin()?'':'none';if(b.dataset.tab==='approvals')b.style.display=isSuper()?'':'none'});
 if(role()==='worker'&&currentPage==='log')currentPage='attendance';
 switchTab(currentPage);
}
async function reload(page){await loadData();renderApp();if(page)switchTab(page)}
function renderStats(){
 const low=data.materials.filter(m=>Number(m.balance)<=Number(m.low_threshold)).length;
 const present=new Set(data.attendance.filter(a=>a.att_date===today()&&a.mark!=='absent').map(a=>a.worker_id)).size;
 $('#stats').innerHTML=[[present,'Present'],[data.entries.filter(e=>e.approval==='pending').length,'Pending'],[low,'Low stock'],[data.requirements.filter(r=>r.status==='pending').length,'Needs']]
 .map(([n,l])=>`<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');
}
const visiblePages=()=>$$('#tabs button').filter(b=>b.style.display!=='none').map(b=>b.dataset.tab);
function switchTab(name){const pages=visiblePages();if(!pages.includes(name))name=pages[0];currentPage=name;
 $$('#tabs button').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));
 $$('.tabpage').forEach(p=>p.style.display=pages.includes(p.dataset.page)?'':'none');
 $('#slidesTrack').style.transform=`translateX(-${pages.indexOf(name)*100}%)`;
 $(`#tabs button[data-tab="${name}"]`)?.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
 $('#slideDots').innerHTML=pages.map((p,i)=>`<button class="${p===name?'active':''}" onclick="switchTab('${p}')"></button>`).join('');
 $('#prevSlide').disabled=pages.indexOf(name)<=0;$('#nextSlide').disabled=pages.indexOf(name)>=pages.length-1;
 const pg=$('#tab-'+name);if(pg)pg.scrollTop=0}
window.switchTab=switchTab;
function slideBy(d){const p=visiblePages(),i=p.indexOf(currentPage)+d;if(i>=0&&i<p.length)switchTab(p[i])}
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)switchTab(b.dataset.tab)});
$('#prevSlide').onclick=()=>slideBy(-1);$('#nextSlide').onclick=()=>slideBy(1);
(()=>{const el=$('#slides');let x0,y0;el.addEventListener('pointerdown',e=>{if(e.target.matches('input,select,textarea'))return;x0=e.clientX;y0=e.clientY});
 el.addEventListener('pointerup',e=>{if(x0==null)return;const dx=e.clientX-x0,dy=e.clientY-y0;x0=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.4)slideBy(dx<0?1:-1)})})();
/* Attendance calendar */
const fmtDate=(y,m,d)=>`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
function renderAttendance(){
 const people=data.members.filter(m=>m.status==='approved'&&m.role!=='viewer');
 if(!calPersonId||(!isSuper()&&calPersonId!==me.id))calPersonId=me.id;
 const y=calCursor.getFullYear(),m=calCursor.getMonth(),first=new Date(y,m,1).getDay(),dim=new Date(y,m+1,0).getDate();
 const byDate={};data.attendance.filter(a=>a.worker_id===calPersonId).forEach(a=>byDate[a.att_date]=a);
 let cells='';for(let i=0;i<first;i++)cells+='<span class="cal-day blank"></span>';
 for(let d=1;d<=dim;d++){const ds=fmtDate(y,m,d),a=byDate[ds];
  cells+=`<button type="button" class="cal-day ${a?a.mark:''} ${a&&a.status==='pending'?'pending':''} ${ds===today()?'today':''} ${ds===selectedDate?'selected':''} ${ds>today()?'future':''}" ${ds>today()?'disabled':''} onclick="selectCalDate('${ds}')">${d}</button>`}
 const sel=byDate[selectedDate],monthRows=data.attendance.filter(a=>a.worker_id===calPersonId&&a.att_date.startsWith(fmtDate(y,m,1).slice(0,7)));
 const cnt=k=>monthRows.filter(a=>a.mark===k&&a.status==='approved').length;
 const canMark=canEdit()&&(isSuper()||calPersonId===me.id);
 const pending=isSuper()?data.attendance.filter(a=>a.status==='pending').slice(0,6):[];
 $('#tab-attendance').innerHTML=`<div class="cal-card"><div class="cal-head">
  <button class="cal-nav" onclick="moveMonth(-1)">‹</button><h3>${calCursor.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</h3><button class="cal-nav" onclick="moveMonth(1)">›</button></div>
  ${isSuper()?`<label class="cal-person">Worker<select onchange="setCalPerson(this.value)">${people.map(p=>`<option value="${p.user_id}" ${p.user_id===calPersonId?'selected':''}>${esc(p.profiles.full_name)}${memberEmp(p.user_id)?' · ID '+esc(memberEmp(p.user_id)):''}</option>`).join('')}</select></label>`
  :`<p class="meta" style="text-align:center"><b>${esc(me.full_name)}</b>${idBadge(me.id)}</p>`}
  <div class="cal-week">${['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>`<span>${d}</span>`).join('')}</div>
  <div class="cal-grid">${cells}</div>
  <div class="cal-legend"><span><i class="dot-present"></i>Present</span><span><i class="dot-half"></i>Half day</span><span><i class="dot-absent"></i>Absent</span><span><i class="dot-pending"></i>Pending</span></div>
  <div class="cal-summary"><div><b>${cnt('present')}</b><span>Present</span></div><div><b>${cnt('half')}</b><span>Half</span></div><div><b>${cnt('absent')}</b><span>Absent</span></div><div><b>${cnt('present')+cnt('half')*0.5}</b><span>Days</span></div></div></div>
  <div class="card"><h3>${selectedDate===today()?'Today':selectedDate} — ${esc(memberName(calPersonId))}${idBadge(calPersonId)}</h3>
  ${sel?`<p><span class="pill ${sel.status}">${sel.mark} · ${sel.status}</span> <span class="meta">In ${esc(sel.in_time?.slice(0,5)||'—')} · Out ${esc(sel.out_time?.slice(0,5)||'—')} · ${esc(sel.sites?.name||'')} · ${esc(sel.area||'')}</span></p>`:'<p class="muted">Not marked</p>'}
  ${canMark?`<div class="cal-actions"><button class="btn-present" onclick="markAttendance('present')">✓ Present</button><button class="btn-half" onclick="markAttendance('half')">Half day</button><button class="btn-absent" onclick="markAttendance('absent')">Absent</button></div>
   <div class="grid2"><label>Site<select id="attSite">${data.sites.map(s=>`<option value="${s.id}" ${sel?.site_id===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>
   <label>Working area<input id="attArea" value="${esc(sel?.area||'')}" placeholder="Block / floor"></label></div>
   <p class="tiny">${isAdmin()?'Admin marking approved directly.':'Marking goes for admin approval.'}</p>`:'<p class="muted">Read-only.</p>'}</div>
  ${isSuper()?`<div class="card"><h3>Approvals (${data.attendance.filter(a=>a.status==='pending').length})</h3>
   ${pending.map(a=>`<p><b>${esc(memberName(a.worker_id))}</b>${idBadge(a.worker_id)} · ${a.mark} · ${a.att_date} ${isAdmin()?`<button class="primary" onclick="decideAttendance('${a.id}','approved')">Approve</button> <button onclick="correctAttendance('${a.id}')">Half day</button> <button class="danger" onclick="decideAttendance('${a.id}','rejected')">Reject</button>`:''}</p>`).join('')||'<p class="muted">None</p>'}</div>`:''}`;
}
window.moveMonth=d=>{calCursor=new Date(calCursor.getFullYear(),calCursor.getMonth()+d,1);renderAttendance()};
window.setCalPerson=id=>{calPersonId=id;renderAttendance()};
window.selectCalDate=ds=>{selectedDate=ds;renderAttendance()};
window.markAttendance=async mark=>{
 try{const now=new Date().toTimeString().slice(0,8);
  await rest('/attendance?on_conflict=company_id,worker_id,att_date',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},
   body:JSON.stringify({company_id:company.id,site_id:$('#attSite')?.value||null,worker_id:calPersonId,att_date:selectedDate,area:$('#attArea')?.value||'',mark,in_time:mark==='absent'?null:now,status:isAdmin()?'approved':'pending'})});
  toast(isAdmin()?'Saved':'Marked · waiting approval');reload('attendance');
 }catch(e){toast(e.message)}};
window.decideAttendance=async(id,status)=>{try{await rest(`/attendance?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({status})});reload('attendance')}catch(e){toast(e.message)}};
window.correctAttendance=async id=>{try{await rest(`/attendance?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({mark:'half',status:'approved'})});reload('attendance')}catch(e){toast(e.message)}};
/* Entries */
function entryCard(e,actions=false){return `<article class="card"><div class="row" style="justify-content:space-between"><h3>${esc(e.sites?.name||'Site')} · ${esc(e.block||'')}</h3><span class="pill ${e.approval}">${e.approval}</span></div>
 <p class="meta">${e.entry_date} · ${esc(e.profiles?.full_name||'')}${e.profiles?.employee_id?' (ID '+esc(e.profiles.employee_id)+')':''} · ${esc(e.area||'')} · Manpower ${e.manpower} · ${esc(e.work_status)}</p><p>${esc(e.work_done)}</p>
 <div class="chips">${(e.entry_materials||[]).map(m=>`<span class="chip">${esc(m.material_name)} · ${m.qty} ${esc(m.unit)}</span>`).join('')}</div>
 <p class="meta"><b>Machines:</b> ${(e.entry_machines||[]).map(m=>esc(m.machine_name)).join(', ')||'—'}${e.remarks?`<br><b>Remarks:</b> ${esc(e.remarks)}`:''}</p>
 ${actions&&e.approval==='pending'&&isAdmin()?`<div class="row"><button class="primary" onclick="decideEntry('${e.id}','approved')">Approve & deduct stock</button><button class="danger" onclick="decideEntry('${e.id}','rejected')">Reject</button></div>`:''}</article>`}
function renderLog(){const rows=role()==='worker'?data.entries.filter(e=>e.worker_id===me.id):data.entries;
 $('#tab-log').innerHTML=`<h3>Log</h3>${rows.length?rows.map(e=>entryCard(e)).join(''):'<div class="card muted">No entries</div>'}`}
window.decideEntry=async(id,decision)=>{try{
 if(decision==='approved')await rest('/rpc/approve_entry',{method:'POST',body:JSON.stringify({p_entry:id})});
 else await rest(`/daily_entries?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({approval:'rejected'})});
 toast(decision==='approved'?'Approved · stock deducted':'Rejected');reload('approvals')}catch(e){toast(e.message)}};
function renderMaterial(){$('#tab-material').innerHTML=`<div class="card"><h3>Material</h3><table><tr><th>Material</th><th>Balance</th><th>Status</th></tr>
 ${data.materials.map(m=>`<tr><td><b>${esc(m.name)}</b><br><span class="meta">${esc(m.unit)}</span></td><td><b>${m.balance}</b> ${esc(m.unit)}</td><td>${Number(m.balance)<=Number(m.low_threshold)?'<span class="pill low">Low stock</span>':'<span class="pill approved">OK</span>'}</td></tr>`).join('')||'<tr><td>No material</td></tr>'}</table>
</div>`}
function renderStatus(){
 const bySite=data.sites.map(s=>{const es=data.entries.filter(e=>e.site_id===s.id&&e.approval==='approved');
  const done=es.filter(e=>e.work_status==='Completed').length,pct=es.length?Math.round(done/es.length*100):0;
  const last=es[0];return {s,pct,last,count:es.length}});
 $('#tab-status').innerHTML=`<h3>Status</h3><div class="grid2">${bySite.map(x=>`<div class="card"><h3>${esc(x.s.name)}</h3>
  <p class="meta">${x.count} entries${x.last?`<br>${esc(x.last.block||'')} · ${esc(x.last.area||'')} · ${esc(x.last.work_status)}`:''}</p>
  <div class="progress"><i style="width:${x.pct}%"></i></div><p><b>${x.pct}%</b> done</p></div>`).join('')||'<div class="card muted">No sites</div>'}</div>`}
function renderRequirements(){$('#tab-requirements').innerHTML=`<h3>Needs</h3>${data.requirements.map(r=>`<div class="card">
 <div class="row" style="justify-content:space-between"><h3>${esc(r.item)}</h3><span class="pill ${r.status}">${r.status}</span></div>
 <p class="meta">${esc(r.profiles?.full_name||'')} · ${esc(r.sites?.name||'')} · Qty ${esc(r.qty||'')}</p><p>${esc(r.note||'')}</p>
 ${isAdmin()&&r.status==='pending'?`<div class="row"><button class="primary" onclick="decideReq('${r.id}','approved')">Approve</button><button class="danger" onclick="decideReq('${r.id}','rejected')">Reject</button></div>`:''}</div>`).join('')||'<div class="card muted">No needs</div>'}`}
window.decideReq=async(id,status)=>{try{await rest(`/requirements?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({status})});reload('requirements')}catch(e){toast(e.message)}};
function renderApprovals(){if(!isSuper()){$('#tab-approvals').innerHTML='';return}
 const pe=data.entries.filter(e=>e.approval==='pending'),pa=data.attendance.filter(a=>a.status==='pending');
 $('#tab-approvals').innerHTML=`<h3><img class="ic" src="icons/badge-check.svg" alt="">Approvals</h3><div class="card"><h3>Attendance (${pa.length})</h3>
 ${pa.map(a=>`<p><b>${esc(memberName(a.worker_id))}</b>${idBadge(a.worker_id)} · ${a.mark} · ${a.att_date} ${isAdmin()?`<button class="primary" onclick="decideAttendance('${a.id}','approved')">Approve</button>`:''}</p>`).join('')||'<p class="muted">None</p>'}</div>
 ${pe.length?pe.map(e=>entryCard(e,true)).join(''):'<div class="card muted">No entries pending</div>'}
 <div class="card"><h3>Needs</h3>${data.requirements.filter(r=>r.status==='pending').map(r=>`<p><b>${esc(r.item)}</b> · ${esc(r.qty||'')}</p>`).join('')||'<p class="muted">None</p>'}</div>
 <div class="card"><h3>Members</h3>${data.members.filter(m=>m.status==='pending').map(m=>`<p><b>${esc(m.profiles.full_name)}</b> · ${esc(m.profiles.email)} · ${esc(m.role)}</p>`).join('')||'<p class="muted">None</p>'}</div>`}
/* Files temporary distribution */
function fileRow(f){const targets=f.file_targets||[],done=targets.filter(t=>t.downloaded_at),pending=targets.filter(t=>!t.downloaded_at);
 const mine=targets.find(t=>t.user_id===me.id),erased=f.status==='erased';
 const nm=t=>`${esc(memberName(t.user_id))}${memberEmp(t.user_id)?' (ID '+esc(memberEmp(t.user_id))+')':''}`;
 let action=mine?.downloaded_at?'<button disabled>Downloaded ✓</button>'
  :erased?'<span class="pill rejected">Erased</span>'
  :mine?`<button class="primary" onclick="downloadFile('${f.id}')">⬇ Download to phone (one-time)</button>`:'';
 return `<div class="card"><div class="row" style="justify-content:space-between"><h3>${esc(f.title)}</h3>
 <span class="pill ${erased?'approved':'pending'}">${erased?'Erased':'Waiting'}</span></div>
 <p class="meta">${esc(f.sites?.name||'Company')} · ${esc(f.category)} · ${esc(f.file_name)} · ${f.size_bytes?Math.round(f.size_bytes/1024)+' KB':''} · ${f.created_at?.slice(0,10)}${erased?` · erased (${esc(f.erase_reason||'')})`:` · expires ${esc(f.expires_at?.slice(0,10)||'')}`}</p>
 <p class="meta"><b>Downloaded ${done.length}/${targets.length}</b>${done.length?': '+done.map(nm).join(', '):''}</p>
 ${isAdmin()&&pending.length?`<p class="meta"><b>Pending:</b> ${pending.map(nm).join(', ')}</p>`:''}
 <div class="row wrap">${action}${isAdmin()&&!erased?`<button class="danger" onclick="eraseFile('${f.id}')">Erase from cloud now</button>`:''}</div></div>`}
function renderFiles(){const approved=data.members.filter(m=>m.status==='approved'&&m.user_id!==me.id);
 $('#tab-files').innerHTML=`<h3><img class="ic" src="icons/folder-open.svg" alt="">Files</h3>
 ${isAdmin()?`<div class="card"><h3>Upload</h3><div class="grid2">
  <label>Title<input id="fileTitle" placeholder="Drawing name"></label>
  <label>Site<select id="fileSite"><option value="">All</option>${data.sites.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
  <label>Category<select id="fileCat">${['Drawing','BOQ','Safety','Photo','Document'].map(c=>`<option>${c}</option>`).join('')}</select></label>
  <label>File<input id="fileInput" type="file" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.dwg"></label>
  <label>Expiry<select id="fileExpiry"><option value="3">3 days</option><option value="7" selected>7 days</option><option value="14">14 days</option><option value="30">30 days</option></select></label></div>
  <p class="meta"><b>Send to</b></p><div class="chips">${approved.map(m=>`<label class="chip"><input type="checkbox" class="file-target" value="${m.user_id}" checked> ${esc(m.profiles.full_name)}${memberEmp(m.user_id)?' · ID '+esc(memberEmp(m.user_id)):''} · ${esc(m.role)}</label>`).join('')||'No members'}</div>
  <button class="primary" onclick="uploadFile()" style="margin-top:10px">Send</button></div>`:''}
 ${data.files.map(fileRow).join('')||'<div class="card muted">No files</div>'}`}
window.uploadFile=async()=>{if(PREVIEW)return toast('Preview mode — upload save aavilla');const file=$('#fileInput').files[0];if(!file)return toast('Choose a file first');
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
window.downloadFile=async id=>{if(PREVIEW)return toast('Preview mode — sample file aanu');try{
 const r=await fetch(SB+'/functions/v1/file-download',{method:'POST',headers:{apikey:ANON,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({file_id:id,action:'download'})});
 if(!r.ok){const b=await r.json().catch(()=>({}));throw new Error(b.error||'Download failed')}
 const blob=await r.blob(),f=data.files.find(x=>x.id===id),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=f?.file_name||'file';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
 toast('Downloaded ✓');
 setTimeout(()=>reload('files'),800)}catch(e){toast(e.message)}};
window.eraseFile=async id=>{try{await fileAction(id,'erase');toast('Erased');reload('files')}catch(e){toast(e.message)}};
/* Reports + backup */
function reportText(){const ap=data.entries.filter(e=>e.approval==='approved');
 return `WORKLYRA REPORT — ${company.name}\nDate: ${today()}\n\nWork done (approved ${ap.length})\n${ap.map(e=>`- ${e.sites?.name||''} · ${e.block||''} · ${e.area||''}: ${e.work_done}`).join('\n')||'- None'}\n\nLow stock\n${data.materials.filter(m=>Number(m.balance)<=Number(m.low_threshold)).map(m=>`- ${m.name}: ${m.balance} ${m.unit}`).join('\n')||'- None'}\n\nPending: ${data.entries.filter(e=>e.approval==='pending').length} entries, ${data.requirements.filter(r=>r.status==='pending').length} requirements, ${data.attendance.filter(a=>a.status==='pending').length} attendance`}
function renderReports(){$('#tab-reports').innerHTML=`<div class="card"><h3>Reports</h3><pre>${esc(reportText())}</pre>
 <div class="row wrap"><button class="primary" onclick="copyReport()">Copy</button><button onclick="window.print()">PDF</button>
 ${isAdmin()?'<button onclick="downloadBackup()"><img class="ic" src="icons/download.svg" alt="">Backup download (JSON)</button>':''}</div>
</div>`}
window.copyReport=async()=>{try{await navigator.clipboard.writeText(reportText());toast('Report copied')}catch{toast('Copy not available')}};
window.downloadBackup=()=>{const blob=new Blob([JSON.stringify({exported_at:new Date().toISOString(),company,...data},null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`worklyra-backup-${today()}.json`;a.click();toast('Backup downloaded')};
/* Admin */
function renderAdmin(){if(!isAdmin()){$('#tab-admin').innerHTML='';return}
 $('#tab-admin').innerHTML=`<div class="card"><h3><img class="ic" src="icons/shield-check.svg" alt="">Admin</h3>
 <p class="meta">Company: <b>${esc(company.name)}</b> · Invite code: <b>${esc(company.invite_code||'')}</b></p>
 <h4>Requests</h4>${data.members.filter(m=>m.status==='pending').map(m=>`<div class="card" style="box-shadow:none"><b>${esc(m.profiles.full_name)}</b>
  <p class="meta">${esc(m.profiles.email)}${memberEmp(m.user_id)?' · ID '+esc(memberEmp(m.user_id)):''}</p>
  <div class="row wrap"><select id="role-${m.id}" style="width:auto;margin:0">${['worker','supervisor','viewer','admin'].map(r=>`<option ${r===m.role?'selected':''}>${r}</option>`).join('')}</select>
  <button class="primary" onclick="approveMember('${m.id}')">Approve</button><button class="danger" onclick="rejectMember('${m.id}')">Reject</button></div></div>`).join('')||'<p class="muted">No requests</p>'}
 <h4>Members</h4><table><tr><th>Name</th><th>ID</th><th>Email</th><th>Role</th></tr>
 ${data.members.filter(m=>m.status==='approved').map(m=>`<tr><td><b>${esc(m.profiles.full_name)}</b></td><td><b>${esc(memberEmp(m.user_id)||'—')}</b></td><td>${esc(m.profiles.email)}</td><td><span class="pill">${esc(m.role)}</span></td></tr>`).join('')}</table></div>
 <div class="card"><h3>Sites</h3>${data.sites.map(s=>`<p><b>${esc(s.name)}</b> <span class="meta">${esc(s.location||'')}</span></p>`).join('')||'<p class="muted">No sites</p>'}
 <div class="grid2"><label>New site<input id="newSite" placeholder="Site name"></label><label>Location<input id="newSiteLoc" placeholder="Place"></label></div>
 <button class="primary" onclick="addSite()">Add site</button></div>
 <div class="card"><h3>Materials</h3><div class="grid2">
 <label>Material<input id="newMat" placeholder="Tube Light 20W"></label><label>Unit<input id="newMatUnit" value="Nos"></label>
 <label>Opening balance<input id="newMatBal" type="number" value="0"></label><label>Low below<input id="newMatLow" type="number" value="10"></label></div>
 <button class="primary" onclick="addMaterial()">Add material</button></div>`}
window.approveMember=async id=>{try{await rest(`/memberships?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({status:'approved',role:$('#role-'+id).value,approved_by:me.id,approved_at:new Date().toISOString()})});toast('Member approved');reload('admin')}catch(e){toast(e.message)}};
window.rejectMember=async id=>{try{await rest(`/memberships?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({status:'rejected'})});reload('admin')}catch(e){toast(e.message)}};
window.addSite=async()=>{try{await rest('/sites',{method:'POST',body:JSON.stringify({company_id:company.id,name:$('#newSite').value.trim(),location:$('#newSiteLoc').value.trim()})});toast('Site added');reload('admin')}catch(e){toast(e.message)}};
window.addMaterial=async()=>{try{await rest('/materials',{method:'POST',body:JSON.stringify({company_id:company.id,name:$('#newMat').value.trim(),unit:$('#newMatUnit').value||'Nos',balance:Number($('#newMatBal').value||0),low_threshold:Number($('#newMatLow').value||0)})});toast('Material added');reload('admin')}catch(e){toast(e.message)}};

/* Settings */
function renderSettings(){
 const dark=document.body.classList.contains('dark');
 $('#tab-settings').innerHTML=`<h3><img class="ic" src="icons/settings.svg" alt="">Settings</h3>
 <div class="card"><h3>Profile</h3>
  <div class="setting-row"><span>Name</span><b>${esc(me.full_name||'—')}</b></div>
  <div class="setting-row"><span>Email</span><b>${esc(me.email||'—')}</b></div>
  <div class="setting-row"><span>ID</span><b>${esc(me.employee_id||'—')}</b></div>
  <div class="setting-row"><span>Role</span><b>${esc(role())}</b></div>
  <div class="setting-row"><span>Company</span><b>${esc(company.name||'—')}</b></div></div>
 <div class="card"><h3>Appearance</h3>
  <div class="setting-row"><span>Dark mode</span><button class="${dark?'primary':''}" onclick="toggleTheme()">${dark?'On':'Off'}</button></div></div>
 <div class="card"><h3><img class="ic" src="icons/folder-open.svg" alt="">Files</h3>
  <div class="setting-row"><span>${data.files.length} files</span><button onclick="switchTab('files')">Open</button></div></div>
 <div class="card"><h3>Privacy & Security</h3>
  <p class="meta">Admin approval · Files erase after download</p>
  <button onclick="resetPassword()">Reset password</button></div>
 <button class="danger big logout-bottom" onclick="logout()"><img class="ic ic-white" src="icons/log-out.svg" alt="">Logout</button>`;
}
window.toggleTheme=()=>{const dark=document.body.classList.toggle('dark');localStorage.setItem('worklyra_theme',dark?'dark':'light');renderSettings()};
window.logout=logout;
window.resetPassword=async()=>{try{await auth('/recover',{method:'POST',body:JSON.stringify({email:me.email})});toast('Reset email sent')}catch(e){toast(e.message)}};
/* Entry form */
const machines=['Drill machine','Ladder','Cutter / grinder','Multimeter','Welding machine','Scaffold','Crimping tool','Hammer drill'];
function materialRow(){const div=document.createElement('div');div.className='material-row';
 div.innerHTML=`<label>Material<select class="mat-name">${data.materials.map(m=>`<option value="${m.id}" data-name="${esc(m.name)}" data-unit="${esc(m.unit)}">${esc(m.name)}</option>`).join('')}</select></label>
 <label>Qty<input class="mat-qty" type="number" min="0" step="any" value="1"></label><label>Unit<input class="mat-unit" value="${esc(data.materials[0]?.unit||'Nos')}"></label><button type="button">✕</button>`;
 div.querySelector('.mat-name').onchange=e=>div.querySelector('.mat-unit').value=e.target.selectedOptions[0].dataset.unit;
 div.querySelector('button').onclick=()=>div.remove();return div}
$('#newEntryBtn').onclick=()=>{const f=$('#entryForm');f.reset();f.date.value=today();
 $('#siteSelect').innerHTML=data.sites.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');
 $('#machineChecks').innerHTML=machines.map(m=>`<label><input type="checkbox" value="${esc(m)}">${esc(m)}</label>`).join('');
 $('#materialRows').innerHTML='';if(data.materials.length)$('#materialRows').append(materialRow());
 $('#entryDialog').showModal()};
$('#closeEntry').onclick=()=>$('#entryDialog').close();
$('#addMaterial').onclick=()=>{if(data.materials.length)$('#materialRows').append(materialRow())};
$('#entryForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);
 try{const rows=await rest('/daily_entries',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({
   company_id:company.id,site_id:f.get('site'),worker_id:me.id,entry_date:f.get('date'),block:f.get('block'),area:f.get('area'),
   work_done:f.get('work'),work_status:f.get('status'),manpower:Number(f.get('manpower')||0),remarks:f.get('remarks'),approval:'pending'})});
  const entry=rows[0];
  const mats=$$('.material-row').map(r=>({entry_id:entry.id,material_id:r.querySelector('.mat-name').value,
    material_name:r.querySelector('.mat-name').selectedOptions[0].dataset.name,qty:Number(r.querySelector('.mat-qty').value||0),unit:r.querySelector('.mat-unit').value})).filter(m=>m.qty>0);
  if(mats.length)await rest('/entry_materials',{method:'POST',body:JSON.stringify(mats)});
  const macs=$$('#machineChecks input:checked').map(x=>({entry_id:entry.id,machine_name:x.value}));
  if(macs.length)await rest('/entry_machines',{method:'POST',body:JSON.stringify(macs)});
  if(String(f.get('reqItem')||'').trim())await rest('/requirements',{method:'POST',body:JSON.stringify({company_id:company.id,site_id:f.get('site'),requested_by:me.id,entry_id:entry.id,item:f.get('reqItem'),qty:f.get('reqQty'),note:'From daily entry',status:'pending'})});
  $('#entryDialog').close();toast('Entry submitted for admin approval');reload('log');
 }catch(err){toast(err.message)}});
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
boot();
