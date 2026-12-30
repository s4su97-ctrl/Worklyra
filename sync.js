/* Worklyra <-> Google Sheet two-way sync (Company Admin, cloud mode).
   Auth: Supabase Google OAuth with Sheets scope; provider_token is used
   directly against Sheets API v4. Token lives ~1h; reconnect when expired
   (Google refresh needs client secret, so no silent refresh in browser).
   Conflict rule: compare both sides with last-synced snapshot; the side
   that changed wins; if both changed, sheet wins and conflict is counted. */
const SYNC_KEY='worklyra_sheet_sync_v1';
const SYNC_DEFAULT='https://docs.google.com/spreadsheets/d/1z7OlOfB6BzOdGdQLRcKcZ2d-tOr-cDVXVOHD1KWIytE/edit';
function syncCfg(){try{return JSON.parse(localStorage.getItem(SYNC_KEY))||{}}catch{return{}}}
function syncSave(c){localStorage.setItem(SYNC_KEY,JSON.stringify(c))}
const syncEsc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const syncId=v=>{const m=String(v||'').match(/spreadsheets\/d\/([\w-]+)/);return m?m[1]:String(v||'').trim()};
const SYNC_TOKEN_KEY='worklyra_google_sheets_token';
const SYNC_SCOPE='https://www.googleapis.com/auth/spreadsheets';
function syncClearToken(){try{localStorage.removeItem(SYNC_TOKEN_KEY)}catch{}
 if(typeof session!=='undefined'&&session&&session.provider_token){delete session.provider_token;
  try{localStorage.setItem('worklyra_session',JSON.stringify(session))}catch{}}}
function syncToken(){try{const t=JSON.parse(localStorage.getItem(SYNC_TOKEN_KEY));
  /* Only a token granted for Sheets sync counts. Normal Google login
     provider_token has no spreadsheets scope and must NOT show Connected. */
  if(t&&t.token&&t.exp>Date.now()+60000&&String(t.scope||'').includes('auth/spreadsheets'))return t.token;
  if(t)syncClearToken()}catch{}
 return null}
function syncSaveToken(token,expiresIn,scope){try{localStorage.setItem(SYNC_TOKEN_KEY,
  JSON.stringify({token,exp:Date.now()+Number(expiresIn||3600)*1000,scope:scope||SYNC_SCOPE}))}catch{}}
const syncHash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return String(h)};
window.syncHtml=function(){
 if(typeof guestMode!=='undefined'&&guestMode)return'';
 if(typeof rolePreview!=='undefined'&&rolePreview)return'';
 if(!(typeof isAdmin==='function'&&isAdmin()))return'';
 const c=syncCfg(),connected=!!syncToken();
 return `<div class="card compact" id="syncCard"><h3>Google Sheet sync</h3>
 <p class="meta">Daily Progress Log sheet-um app-um two-way sync. Sheet-il update cheythaal app-il varum, app-il entry ittaal sheet-ilum varum. Duplicate varilla.</p>
 <label>Google Sheet link<input id="syncLink" value="${syncEsc(c.link||SYNC_DEFAULT)}"></label>
 <div class="setting-row"><span>Google Sheets access</span><b>${connected?'Connected':'Not connected'}</b></div>
 <div class="setting-row"><span>Auto sync (app open aayirikkumbol)</span><button class="small-btn ${c.auto?'primary':''}" onclick="syncToggleAuto()">${c.auto?'On':'Off'}</button></div>
 <div class="row wrap">
  <button class="small-btn" onclick="syncConnect()">${connected?'Reconnect Google':'Connect Google Sheet'}</button>
  <button class="primary small-btn" onclick="syncNow(true)">Sync now</button>
 </div>
 <p class="meta" id="syncStatus">${syncEsc(c.lastStatus||'Connect cheythu Sync now tap cheyyu. First sync-il sheet-ile log/stock app-ilekku, app-ile puthiya entries sheet-ilekku pokum.')}</p></div>`};
window.syncToggleAuto=()=>{const c=syncCfg();c.auto=!c.auto;c.link=document.querySelector('#syncLink')?.value||c.link;syncSave(c);renderSettings();if(c.auto)syncNow(false)};
window.syncConnect=()=>{
 const link=document.querySelector('#syncLink')?.value||SYNC_DEFAULT;
 syncClearToken(); /* reconnect always drops the old/bad token first */
 const c=syncCfg();c.link=link;c.pending=true;c.lastStatus='Google permission open aavunnu…';syncSave(c);
 const st=document.querySelector('#syncStatus');if(st)st.textContent=c.lastStatus;
 const done=tok=>{syncSaveToken(tok.access_token,tok.expires_in,tok.scope);
  const cc=syncCfg();cc.pending=false;cc.lastStatus='Connected ✓ Sync cheyyunnu…';syncSave(cc);
  if(typeof renderSettings==='function')renderSettings();
  if(typeof toast==='function')toast('Google Sheet connected ✓');
  syncNow(true)};
 const fallback=()=>{const redirect=location.origin+location.pathname;
  const qp=encodeURIComponent(JSON.stringify({access_type:'offline',prompt:'consent'}));
  location.href=SB+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(redirect)
   +'&scopes='+encodeURIComponent('https://www.googleapis.com/auth/spreadsheets')+'&query_params='+qp};
 /* GIS token popup stays inside iOS PWA — no restart, token lands here.
    Supabase redirect opened Safari with separate storage, losing token. */
 const start=()=>{try{
   const client=google.accounts.oauth2.initTokenClient({
    client_id:'446473177137-qlmrpail6bh3ne8i77m517chh1viquda.apps.googleusercontent.com',
    scope:SYNC_SCOPE,
    callback:r=>{if(r&&r.access_token&&String(r.scope||SYNC_SCOPE).includes('auth/spreadsheets'))done(r);
     else{syncClearToken();const cc=syncCfg();cc.pending=false;
      cc.lastStatus='Sheets permission kittiyilla — Reconnect cheythu permission allow cheyyu';syncSave(cc);
      if(typeof renderSettings==='function')renderSettings();
      if(typeof toast==='function')toast('Sheets permission allow cheyyanam')}},
    error_callback:e=>{if(e&&e.type==='popup_closed'){if(typeof toast==='function')toast('Google permission close aayi — veendum tap cheyyu')}else fallback()}});
   client.requestAccessToken({prompt:'consent'});
  }catch(e){fallback()}};
 if(window.google&&google.accounts&&google.accounts.oauth2)start();
 else{const sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';
  sc.onload=start;sc.onerror=fallback;document.head.appendChild(sc)}};
const syncSleep=ms=>new Promise(r=>setTimeout(r,ms));
let _sheetLastWrite=0;
async function sheetsApi(path,opts={},attempt=0){
 const tok=syncToken();
 if(!tok)throw new Error('Google Sheet connect cheyyanam (Settings → Connect Google Sheet)');
 const isWrite=opts.method&&opts.method!=='GET';
 if(isWrite){ /* throttle writes: Sheets quota is per-minute per user */
  const wait=Math.max(0,1100-(Date.now()-_sheetLastWrite));
  if(wait)await syncSleep(wait);
  _sheetLastWrite=Date.now()}
 const r=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+path,
  {...opts,headers:{Authorization:'Bearer '+tok,'Content-Type':'application/json',...(opts.headers||{})}});
 const txt=await r.text();let body=null;try{body=txt?JSON.parse(txt):null}catch{body=txt}
 if(r.status===429&&attempt<3){ /* quota: back off and retry same request */
  const ra=Number(r.headers?.get?.('Retry-After'));
  await syncSleep(ra>0?ra*1000:[5000,15000,30000][attempt]);
  return sheetsApi(path,opts,attempt+1)}
 if(!r.ok){const detail=body?.error?.message||('Sheets error '+r.status);
  const reason=JSON.stringify(body?.error?.details||[])+' '+(body?.error?.status||'');
  const e=new Error(detail);e.status=r.status;
  if(/SERVICE_DISABLED|has not been used|is disabled/i.test(reason+' '+detail))
   e.message='Google Sheets API enable cheythittilla — Google Cloud project worklyra-il Sheets API enable cheyyanam. ('+detail+')';
  else if(r.status===401||/ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient.*scope/i.test(reason+' '+detail)){
   syncClearToken();
   e.message='Sheets permission illa/expired — Reconnect Google tap cheythu permission allow cheyyu. ('+detail+')'}
  else if(r.status===429)
   e.message='Google Sheet quota kazhinju — 1 minute kazhinju Sync now veendum tap cheyyu.';
  else if(r.status===403)
   e.message='Sheet access permission illa — ee Google account-inu sheet edit permission undo ennu nokku. ('+detail+')';
  throw e}
 return body}
const qTab=t=>"'"+String(t).replace(/'/g,"''")+"'";
async function sheetValues(id,range){const r=await sheetsApi(`${id}/values/${encodeURIComponent(range)}`);return r.values||[]}
/* ONE batchGet for every tab instead of a read per tab. */
async function sheetBatchGet(id,ranges){
 const qs=ranges.map(r=>'ranges='+encodeURIComponent(r)).join('&');
 const r=await sheetsApi(`${id}/values:batchGet?${qs}`);
 const out={};(r.valueRanges||[]).forEach((v,i)=>{out[ranges[i]]=v.values||[]});return out}
/* ALL row/cell writes go through values:batchUpdate — 100 ranges per
   request, never one write request per row (that blew the per-minute
   write quota). Returns how many write requests were made. */
async function sheetBatchWrite(id,updates){
 let made=0;
 for(let i=0;i<updates.length;i+=100){
  await sheetsApi(`${id}/values:batchUpdate`,{method:'POST',
   body:JSON.stringify({valueInputOption:'USER_ENTERED',data:updates.slice(i,i+100)})});
  made++}
 return made}
async function sheetAppend(id,tab,values){
 return sheetsApi(`${id}/values/${encodeURIComponent(qTab(tab)+'!A:H')}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
  {method:'POST',body:JSON.stringify({values})})}
const normS=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const entryKey=(date,work,area)=>date+'|'+normS(work)+'|'+normS(area);
function matsText(mats){return(mats||[]).filter(m=>Number(m.qty)>0)
 .map(m=>`${m.material_name} ${Number(m.qty)} ${m.unit||'Nos'}`).join(', ')}
function workersOf(e){const m=String(e.remarks||'').match(/\[workers\]([^\[]*)\[\/workers\]/);
 if(!m)return[];return m[1].split(';').map(x=>x.trim()).filter(Boolean)
  .map(x=>{const p=x.split('|');return{name:p[0]||'',id:p[1]||'',mark:p[2]||'present'}})}
function workersText(e){return workersOf(e).map(w=>w.name+(w.mark==='half'?' (half)':'')).join(', ')}
function setWorkersRemark(remarks,names){
 const clean=String(remarks||'').replace(/\[workers\][^\[]*\[\/workers\]\s*·?\s*/,'').trim();
 if(!names.length)return clean;
 const enc='[workers]'+names.map(n=>{const half=/\(half\)/i.test(n);
  return n.replace(/\(half\)/i,'').trim()+'||'+(half?'half':'present')}).join('; ')+'[/workers]';
 return enc+(clean?' · '+clean:'')}
let _syncing=false,_syncTimer=null;
window.syncSoon=()=>{const c=syncCfg();if(!c.auto)return;
 clearTimeout(_syncTimer);_syncTimer=setTimeout(()=>syncNow(false),4000)};
window.syncNow=async manual=>{
 if(_syncing||guestMode||rolePreview||!isAdmin())return;
 const c=syncCfg();const link=document.querySelector('#syncLink')?.value||c.link||SYNC_DEFAULT;
 const id=syncId(link);const statusEl=document.querySelector('#syncStatus');
 const say=m=>{if(statusEl)statusEl.textContent=m;const cc=syncCfg();cc.lastStatus=m;syncSave(cc)};
 if(!id){say('Sheet link sheriyalla');return}
 _syncing=true;if(manual)say('Syncing…');
 try{
  const meta=await sheetsApi(id+'?fields=sheets.properties.title');
  const tabs=(meta.sheets||[]).map(s=>s.properties.title);
  /* one batchGet reads every tab (log + stock) in a single request */
  const tabRanges=tabs.map(t=>qTab(t)+'!A1:H2000');
  const tabData=await sheetBatchGet(id,tabRanges);
  const rowsOf=t=>tabData[qTab(t)+'!A1:H2000']||[];
  /* find log tab by header */
  let logTab=null,logRows=[];
  for(const t of tabs){if(/stock|requirement/i.test(t))continue;
   const rows=rowsOf(t);
   const head=(rows[0]||[]).map(normS);
   if(head.includes('date')&&(head.includes('whatwork')||head.includes('workdone'))){logTab=t;logRows=rows;break}}
  if(!logTab)throw new Error('Log tab kandilla (Date / What work header venam)');
  const head=logRows[0].map(normS);
  const col=(...ks)=>{for(const k of ks){const i=head.indexOf(k);if(i>=0)return i}return-1};
  const cDate=col('date'),cWork=col('workerscount','workers','manpower'),
   cStatus=col('howsthework','status','workstatus'),cWhat=col('whatwork','workdone','work'),
   cArea=col('sitearea','area','site'),cMat=col('usedmaterials','materialsused','materials');
  let cAtt=col('myattendance','attendance','shameemattendance'),cNames=col('workernames','workersnames');
  /* add sync columns G/H only if missing — existing A:F untouched */
  const sheetUpdates=[]; /* every sheet write queues here, flushed as batch */
  const headRow=logRows[0].slice();
  if(cAtt<0){cAtt=Math.max(headRow.length,6);headRow[cAtt]='My attendance'}
  if(cNames<0){cNames=Math.max(headRow.length,cAtt+1);headRow[cNames]='Worker names'}
  if(headRow.length>logRows[0].length||headRow.some((v,i)=>v!==logRows[0][i]))
   sheetUpdates.push({range:`${qTab(logTab)}!A1:${String.fromCharCode(65+headRow.length-1)}1`,values:[headRow]});
  const snap=c.snap||{};const newSnap={};
  let toApp=0,toSheet=0,conflicts=0,attApp=0,attSheet=0;
  const siteId=data.sites[0]?.id;if(!siteId)throw new Error('Aadyam oru site add cheyyu');
  const appByKey=new Map();
  for(const e of data.entries||[]){
   if(/^(Imported tab:|Workers attendance$)/.test(e.work_done||''))continue;
   appByKey.set(entryKey(e.entry_date,e.work_done,e.area),e)}
  const sheetKeys=new Set();const appends=[];
  const myAtt={};for(const a of data.attendance||[])if(a.worker_id===me.id)myAtt[a.att_date]=a;
  const attByDateRow={};
  for(let i=1;i<logRows.length;i++){
   const r=logRows[i].slice();const date=String(r[cDate]||'').slice(0,10);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
   const work=String(r[cWhat]||'').trim();if(!work)continue;
   attByDateRow[date]=i+1;
   const area=cArea>=0?String(r[cArea]||'').trim():'';
   const key=entryKey(date,work,area);sheetKeys.add(key);
   const man=cWork>=0?(parseInt(r[cWork])||0):0;
   const stRaw=cStatus>=0?String(r[cStatus]||'').trim():'';
   const status=/complete|done|finish/i.test(stRaw)?'Completed':/block|hold/i.test(stRaw)?'Blocked':
    /no work/i.test(stRaw)?'Pending':'Ongoing';
   const matTxt=cMat>=0?String(r[cMat]||'').trim():'';
   const names=cNames>=0?String(r[cNames]||'').split(',').map(x=>x.trim()).filter(Boolean):[];
   const sheetVal=[date,man,status,work,area,matTxt==='-'?'':matTxt,names.join(', ')].join('|');
   const e=appByKey.get(key);
   if(!e){
    /* sheet -> app new entry */
    const mats=typeof impMaterials==='function'?impMaterials(matTxt).filter(m=>m.qty>0):[];
    const rows=await rest('/daily_entries',{method:'POST',headers:{Prefer:'return=representation'},
     body:JSON.stringify({company_id:company.id,site_id:siteId,worker_id:me.id,entry_date:date,
      area,work_done:work,work_status:status,manpower:man,
      remarks:setWorkersRemark('Synced from Google Sheet',names),
      approval:'approved',stock_deducted:true,approved_by:me.id,approved_at:new Date().toISOString()})});
    if(mats.length)await rest('/entry_materials',{method:'POST',body:JSON.stringify(mats.map(m=>{
     const s=data.materials.find(x=>x.name.toLowerCase()===m.material_name.toLowerCase());
     return{entry_id:rows[0].id,material_id:s?s.id:null,material_name:m.material_name,qty:m.qty,unit:m.unit}}))});
    toApp++;newSnap[key]=syncHash(sheetVal);continue}
   const appVal=[e.entry_date,e.manpower||0,e.work_status,e.work_done,e.area||'',
    matsText(e.entry_materials),workersText(e)].join('|');
   const sHash=syncHash(sheetVal),aHash=syncHash(appVal),prev=snap[key];
   if(sHash===aHash||(prev&&sHash===prev&&aHash===prev)){newSnap[key]=sHash;continue}
   const sheetChanged=!prev||sHash!==prev,appChanged=!prev||aHash!==prev;
   if(sheetChanged&&(!appChanged||prev)){
    if(sheetChanged&&appChanged&&prev)conflicts++;
    /* sheet wins */
    await rest(`/daily_entries?id=eq.${e.id}`,{method:'PATCH',body:JSON.stringify({
     work_status:status,manpower:man,
     remarks:setWorkersRemark(String(e.remarks||'').replace(/Synced from Google Sheet/g,'').trim()||'Synced from Google Sheet',names)})});
    const mats=typeof impMaterials==='function'?impMaterials(matTxt).filter(m=>m.qty>0):[];
    if(matsText(mats)!==matsText(e.entry_materials)){
     await rest(`/entry_materials?entry_id=eq.${e.id}`,{method:'DELETE'});
     if(mats.length)await rest('/entry_materials',{method:'POST',body:JSON.stringify(mats.map(m=>{
      const s=data.materials.find(x=>x.name.toLowerCase()===m.material_name.toLowerCase());
      return{entry_id:e.id,material_id:s?s.id:null,material_name:m.material_name,qty:m.qty,unit:m.unit}}))})}
    toApp++;newSnap[key]=sHash;
   }else{
    /* app changed only -> sheet row update */
    const row=r.slice();while(row.length<=cNames)row.push('');
    row[cDate]=e.entry_date;if(cWork>=0)row[cWork]=e.manpower||0;
    if(cStatus>=0)row[cStatus]=e.work_status==='Ongoing'?'On going':e.work_status;
    row[cWhat]=e.work_done;if(cArea>=0)row[cArea]=e.area||'';
    if(cMat>=0)row[cMat]=matsText(e.entry_materials);
    row[cNames]=workersText(e);
    sheetUpdates.push({range:`${qTab(logTab)}!A${i+1}:${String.fromCharCode(65+row.length-1)}${i+1}`,values:[row]});
    toSheet++;newSnap[key]=aHash}}
  /* app entries missing in sheet -> append (same date separate row, no dup) */
  for(const[key,e]of appByKey){
   if(sheetKeys.has(key))continue;
   const row=[];row[cDate]=e.entry_date;if(cWork>=0)row[cWork]=e.manpower||0;
   if(cStatus>=0)row[cStatus]=e.work_status==='Ongoing'?'On going':e.work_status;
   row[cWhat]=e.work_done;if(cArea>=0)row[cArea]=e.area||'';
   if(cMat>=0)row[cMat]=matsText(e.entry_materials);
   row[cAtt]=myAtt[e.entry_date]?myAtt[e.entry_date].mark:'';
   row[cNames]=workersText(e);
   for(let i=0;i<row.length;i++)if(row[i]===undefined)row[i]='';
   appends.push(row);toSheet++;
   newSnap[key]=syncHash([e.entry_date,e.manpower||0,e.work_status,e.work_done,e.area||'',
    matsText(e.entry_materials),workersText(e)].join('|'))}
  if(appends.length)await sheetAppend(id,logTab,appends);
  /* attendance two-way via My attendance column */
  for(let i=1;i<logRows.length;i++){
   const r=logRows[i];const date=String(r[cDate]||'').slice(0,10);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
   const cell=String(r[cAtt]||'').trim().toLowerCase();
   const mark=/present|p$/.test(cell)?'present':/half/.test(cell)?'half':/absent|leave/.test(cell)?'absent':null;
   const mine=myAtt[date];
   if(mark&&(!mine||mine.mark!==mark)){
    await rest('/attendance?on_conflict=company_id,worker_id,att_date',{method:'POST',
     headers:{Prefer:'resolution=merge-duplicates,return=representation'},
     body:JSON.stringify({company_id:company.id,site_id:siteId,worker_id:me.id,
      att_date:date,mark,status:'approved',area:'Google Sheet sync'})});
    attApp++;myAtt[date]={mark};
   }else if(!mark&&mine){
    const row=r.slice();while(row.length<=cAtt)row.push('');row[cAtt]=mine.mark;
    sheetUpdates.push({range:`${qTab(logTab)}!${String.fromCharCode(65+cAtt)}${i+1}`,values:[[mine.mark]]});
    attSheet++}}
  /* stock two-way: Balance Stock balance column <-> app materials */
  let stockApp=0,stockSheet=0;
  const stockTab=tabs.find(t=>/balance stock/i.test(t))||tabs.find(t=>/stock/i.test(t)&&!/copy/i.test(t));
  if(stockTab){
   const rows=rowsOf(stockTab);
   const sh=(rows[0]||[]).map(normS);
   const iItem=sh.indexOf('item'),iBal=sh.findIndex(h=>h.includes('balancestock'));
   if(iItem>=0&&iBal>=0){
    const balCol=String.fromCharCode(65+iBal);
    for(let i=1;i<rows.length;i++){
     const name=String(rows[i][iItem]||'').trim();if(!name)continue;
     const bal=parseFloat(String(rows[i][iBal]||'').replace(/,/g,''));
     if(isNaN(bal))continue;
     const m=data.materials.find(x=>x.name.toLowerCase()===name.toLowerCase());
     const k='stock|'+normS(name),prev=snap[k];
     if(!m){
      await rest('/materials?on_conflict=company_id,site_id,name',{method:'POST',
       headers:{Prefer:'resolution=merge-duplicates,return=representation'},
       body:JSON.stringify({company_id:company.id,site_id:siteId,name,
        unit:/wire|cable/i.test(name)?'m':'Nos',balance:bal,low_threshold:0})});
      stockApp++;newSnap[k]=syncHash(String(bal));continue}
     const sH=syncHash(String(bal)),aH=syncHash(String(Number(m.balance)));
     if(sH===aH){newSnap[k]=sH;continue}
     if(!prev||sH!==prev){ /* sheet changed (or first sync: sheet is source) */
      if(prev&&aH!==prev)conflicts++;
      await rest(`/materials?id=eq.${m.id}`,{method:'PATCH',body:JSON.stringify({balance:bal})});
      stockApp++;newSnap[k]=sH;
     }else{
      sheetUpdates.push({range:`${qTab(stockTab)}!${balCol}${i+1}`,values:[[Number(m.balance)]]});
      stockSheet++;newSnap[k]=aH}}}}
  /* flush ALL queued writes (header/log/attendance/stock) as batchUpdate:
     normally a single write request for the whole sync */
  await sheetBatchWrite(id,sheetUpdates);
  const cc=syncCfg();cc.link=link;cc.snap=newSnap;cc.pending=false;
  cc.lastSync=new Date().toISOString();syncSave(cc);
  await loadData();rendered.clear();renderApp();if(currentPage==='settings')switchTab('settings');
  const msg=`Synced ✓ ${new Date().toLocaleTimeString()} · Sheet→App ${toApp} log, ${attApp} attendance, ${stockApp} stock · App→Sheet ${toSheet} log, ${attSheet} attendance, ${stockSheet} stock${conflicts?` · ${conflicts} conflict (sheet value eduthu)`:''}`;
  say(msg);if(manual)toast('Google Sheet sync done');
 }catch(e){say('Sync failed: '+e.message);if(manual)toast(e.message)}
 finally{_syncing=false}};
/* auto sync: on open (after boot data load) + every 5 min while open */
setInterval(()=>{const c=syncCfg();if(c.auto&&!guestMode&&isAdmin()&&syncToken())syncNow(false)},5*60*1000);
setTimeout(()=>{const c=syncCfg();
 if(c.pending&&syncToken()){c.pending=false;c.lastStatus='Connected ✓ Sync cheyyunnu…';syncSave(c);
  if(typeof toast==='function')toast('Google Sheet connected ✓');
  if(typeof switchTab==='function')switchTab('settings');syncNow(true);return}
 if(c.auto&&!guestMode&&typeof isAdmin==='function'&&isAdmin()&&syncToken())syncNow(false)},6000);
