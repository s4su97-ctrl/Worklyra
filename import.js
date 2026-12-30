/* Worklyra sheet import: CSV / XLSX (all tabs) / Google Sheet link.
   Preview first, duplicate check, nothing overwritten silently.
   Log rows -> daily_entries + entry_materials; stock rows -> materials;
   attendance column -> attendance; unmapped tabs/columns preserved raw. */
let importPlan=null;
const impEsc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
window.importHtml=function(){
 if(typeof rolePreview!=='undefined'&&rolePreview)return'';
 const cloud=typeof guestMode!=='undefined'&&!guestMode;
 if(cloud&&!(typeof isAdmin==='function'&&isAdmin()))return'';
 return `<div class="card compact" id="importCard"><h3>Import sheet</h3>
 <p class="meta">Daily log / stock sheet import cheyyam. CSV, XLSX (ella tabs-um) or Google Sheet link. Preview kandittu mathram import aavum — duplicate rows skip cheyyum, onnum overwrite cheyyilla.</p>
 <label>Sheet file (CSV / XLSX)<input type="file" id="impFile" accept=".csv,.xlsx,.xls,text/csv"></label>
 <label>Google Sheet link<input id="impLink" placeholder="https://docs.google.com/spreadsheets/d/… (link sharing ON venam)"></label>
 <div class="row wrap"><button class="primary small-btn" onclick="impPreview()">Preview</button></div>
 <p class="meta">Attendance: ninte peru / employee ID column-il ninnu mathram. Workers/manpower count vechu attendance mark cheyyilla.</p>
 <div id="impOut"></div></div>`};
function impCsv(text){
 const rows=[];let row=[],cell='',q=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
  else if(c==='"')q=true;
  else if(c===','){row.push(cell);cell=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(x=>x.trim()))rows.push(row);row=[]}
  else cell+=c}
 row.push(cell);if(row.some(x=>x.trim()))rows.push(row);return rows}
/* Minimal XLSX reader: zip + sharedStrings + worksheet XML, no library. */
async function impUnzip(buf){
 const dv=new DataView(buf),u8=new Uint8Array(buf),files={};
 let eocd=-1;for(let i=u8.length-22;i>=0;i--){if(dv.getUint32(i,true)===0x06054b50){eocd=i;break}}
 if(eocd<0)throw new Error('Not a valid XLSX file');
 let off=dv.getUint32(eocd+16,true);const count=dv.getUint16(eocd+10,true);
 for(let n=0;n<count;n++){
  const method=dv.getUint16(off+10,true),csize=dv.getUint32(off+20,true),
   nlen=dv.getUint16(off+28,true),elen=dv.getUint16(off+30,true),clen=dv.getUint16(off+32,true),
   lho=dv.getUint32(off+42,true),name=new TextDecoder().decode(u8.slice(off+46,off+46+nlen));
  const lnlen=dv.getUint16(lho+26,true),lelen=dv.getUint16(lho+28,true),start=lho+30+lnlen+lelen;
  const comp=u8.slice(start,start+csize);
  if(method===0)files[name]=comp;
  else if(method===8){const ds=new DecompressionStream('deflate-raw');
   files[name]=new Uint8Array(await new Response(new Blob([comp]).stream().pipeThrough(ds)).arrayBuffer())}
  off+=46+nlen+elen+clen}
 return files}
async function impXlsx(buf){
 const files=await impUnzip(buf),dec=new TextDecoder(),dom=new DOMParser();
 const xml=n=>files[n]?dom.parseFromString(dec.decode(files[n]),'text/xml'):null;
 const ss=[];const sdoc=xml('xl/sharedStrings.xml');
 if(sdoc)[...sdoc.getElementsByTagName('si')].forEach(si=>ss.push([...si.getElementsByTagName('t')].map(t=>t.textContent).join('')));
 const wb=xml('xl/workbook.xml'),rels=xml('xl/_rels/workbook.xml.rels'),relMap={};
 if(rels)[...rels.getElementsByTagName('Relationship')].forEach(r=>relMap[r.getAttribute('Id')]=r.getAttribute('Target'));
 const tabs=[];
 for(const sh of wb.getElementsByTagName('sheet')){
  const name=sh.getAttribute('name'),rid=sh.getAttribute('r:id')||sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  let target=(relMap[rid]||'').replace(/^\//,'');if(!target.startsWith('xl/'))target='xl/'+target;
  const doc=xml(target);if(!doc)continue;const rows=[];
  for(const r of doc.getElementsByTagName('row')){const cells=[];
   for(const c of r.getElementsByTagName('c')){
    const ref=c.getAttribute('r')||'',col=ref.replace(/[0-9]/g,'');
    let idx=0;for(const ch of col)idx=idx*26+(ch.charCodeAt(0)-64);idx--;
    const t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0]?.textContent??'';
    let val=t==='s'?ss[Number(v)]||'':t==='inlineStr'?[...c.getElementsByTagName('t')].map(x=>x.textContent).join(''):v;
    if(t!=='s'&&t!=='inlineStr'&&val!==''&&!isNaN(Number(val))){
     const style=c.getAttribute('s'); /* Excel date serials: 40000..60000 with date-ish style unknown -> keep number, date parser handles serial */
     val=String(val)}
    cells[idx]=val}
   if(cells.some(x=>String(x||'').trim()))rows.push(cells.map(x=>x??''))}
  tabs.push({name,rows})}
 return tabs}
const impNorm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
/* Own attendance ONLY from a column naming the signed-in person (name or
   employee ID), a plain Attendance/Mark column, or a names list containing
   them. Workers/manpower count is NEVER own attendance. */
function impOwnKeys(){const keys=[];
 const id=(typeof me!=='undefined'&&me&&(me.employee_id||''))||(typeof membership!=='undefined'&&membership&&membership.employee_id)||'';
 if(String(id).trim())keys.push(impNorm(id));
 const name=(typeof me!=='undefined'&&me&&me.full_name)||'';
 if(name){keys.push(impNorm(name));const first=impNorm(String(name).split(/\s+/)[0]);if(first.length>2)keys.push(first)}
 return[...new Set(keys.filter(Boolean))]}
function impAttCol(head,norm){
 const keys=impOwnKeys();
 for(const k of keys){const i=norm.findIndex(h=>h&&h.includes(k));if(i>=0)return{idx:i,source:head[i]}}
 let i=norm.findIndex(h=>['attendance','attendancemark','mark','presentabsent'].includes(h));
 if(i>=0)return{idx:i,source:head[i]};
 i=norm.findIndex(h=>h.includes('attendance')&&!h.includes('worker')&&!h.includes('manpower'));
 if(i>=0)return{idx:i,source:head[i]};
 return{idx:-1,source:''}}
function impMark(v){
 const raw=String(v??'').trim();if(!raw)return'';
 const n=impNorm(raw),keys=impOwnKeys();
 if(keys.some(k=>n.includes(k)))return'present';
 if(/half/.test(n))return'half';
 if(/^(present|p|yes|y|true|1)$/.test(n)||/^[✓✔]$/.test(raw))return'present';
 if(/^(absent|a|no|n|false|0|leave|off)$/.test(n))return'absent';
 return''}
function impDate(v){
 v=String(v||'').trim();if(!v)return'';
 let m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
 m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);if(m)return`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
 if(/^\d{5}(\.\d+)?$/.test(v)){const d=new Date(Date.UTC(1899,11,30)+Number(v)*864e5);
  if(d.getUTCFullYear()>2015&&d.getUTCFullYear()<2100)return d.toISOString().slice(0,10)}
 const d=new Date(v);return isNaN(d)?'':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
const impNum=v=>{const m=String(v??'').replace(/,/g,'').match(/-?\d+(\.\d+)?/);return m?Number(m[0]):null};
function impMaterials(text){
 const out=[];if(!text||String(text).trim()==='-')return out;
 const parts=String(text).split(/;|,(?![^()]*\))/).map(x=>x.trim()).filter(Boolean);
 for(const p of parts){
  let wm=p.match(/^([\d.]+\s*sq\.?\s*mm\s+.+?)\s+(\d+(?:\.\d+)?)\s*(m|mtr|nos?|points?|loops?)\b/i);
  if(wm){out.push({material_name:wm[1].trim(),qty:Number(wm[2]),unit:wm[3],raw:p});continue}
  let m=p.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*(nos?|pcs?|m|mtr|metres?|meters?|kg|bags?|points?|loops?|sets?|rolls?|ltrs?|litres?)?\b(.*)$/i);
  if(m&&!/^\d/.test(m[1])){out.push({material_name:m[1].trim(),qty:Number(m[2]),unit:(m[3]||'Nos').replace(/^no$/i,'Nos').replace(/^mtr$/i,'m'),raw:p});continue}
  m=p.match(/^(\d+(?:\.\d+)?)\s*(nos?|pcs?|m|kg|bags?)?\s+(.+)$/i);
  if(m){out.push({material_name:m[3].trim(),qty:Number(m[1]),unit:m[2]||'Nos',raw:p});continue}
  out.push({material_name:p,qty:0,unit:'Nos',raw:p,unparsed:true})}
 return out}
function impHeader(rows){
 for(let i=0;i<Math.min(rows.length,6);i++){
  const h=rows[i].map(impNorm);
  if(h.some(x=>['date','item','material','dbtypespec','work','whatwork'].includes(x))||h.filter(Boolean).length>=3&&h.some(x=>x.includes('stock')||x.includes('material')))
   return i}
 return 0}
function impMapTab(tab){
 const rows=tab.rows;if(!rows.length)return{kind:'empty',name:tab.name};
 const hi=impHeader(rows),head=rows[hi].map(h=>String(h||'').trim()),norm=head.map(impNorm);
 const col=(...keys)=>{for(const k of keys){const i=norm.findIndex(h=>h===k);if(i>=0)return i}
  for(const k of keys){const i=norm.findIndex(h=>h.includes(k));if(i>=0)return i}return-1};
 const body=rows.slice(hi+1).filter(r=>r.some(c=>String(c||'').trim()));
 const rawRow=r=>head.map((h,i)=>h&&String(r[i]??'').trim()?`${h}: ${r[i]}`:'').filter(Boolean).join(' | ')||r.join(' | ');
 const dateC=col('date'),workC=col('whatwork','workdone','work','activity','description');
 const att=impAttCol(head,norm);
 if(dateC>=0&&(workC>=0||col('usedmaterials','materials')>=0||att.idx>=0)){
  const manC=col('workerscount','workers','manpower','labour','labor'),stC=col('howsthework','status','workstatus'),
   areaC=col('sitearea','area','site','block','location'),matC=col('usedmaterials','materialsused','material','materials'),
   attC=att.idx,remC=col('remarks','remark','notes','note');
  const entries=[],attendance=[];
  for(const r of body){const date=impDate(r[dateC]);if(!date)continue;
   const work=String(r[workC]||'').trim(),area=areaC>=0?String(r[areaC]||'').trim():'',
    man=manC>=0?impNum(r[manC]):null,stRaw=stC>=0?String(r[stC]||'').trim():'';
   const status=/complete|done|finish/i.test(stRaw)?'Completed':/block|hold|stop/i.test(stRaw)?'Blocked':/pend/i.test(stRaw)?'Pending':'Ongoing';
   const mats=matC>=0?impMaterials(r[matC]):[];
   const extra=[];if(stRaw&&status==='Ongoing'&&!/on ?going/i.test(stRaw))extra.push(stRaw);
   if(manC>=0&&String(r[manC]).trim()&&String(r[manC]).trim()!==String(man))extra.push('Workers: '+r[manC]);
   if(remC>=0&&String(r[remC]).trim())extra.push(String(r[remC]).trim());
   if(workC>=0||matC>=0)entries.push({entry_date:date,block:'',area,work_done:work||'(no work text)',work_status:status,
    manpower:man||0,remarks:[...extra,'Imported from '+tab.name,'Raw: '+rawRow(r)].join(' · '),
    entry_materials:mats.filter(m=>m.qty>0),raw:rawRow(r),tab:tab.name});
   if(attC>=0){const mark=impMark(r[attC]);
    if(mark)attendance.push({att_date:date,mark,area})}}
  return{kind:entries.length?'log':'attendance',name:tab.name,entries,attendance,headers:head,attSource:att.source}}
 const itemC=col('item','material','dbtypespec','name','description');
 const balC=col('balancestocknow','availablestock29dec','availablestock','stockleft','balance','stock','qty','quantity');
 if(itemC>=0&&balC>=0){
  const unitC=col('unit','uom'),lowC=col('lowbelow','lowthreshold','minimum');
  const materials=[];
  for(const r of body){const name=String(r[itemC]||'').trim();if(!name||/^(total|sl ?no)$/i.test(name))continue;
   const bal=impNum(r[balC]);if(bal===null)continue;
   const unit=unitC>=0&&String(r[unitC]).trim()?String(r[unitC]).trim():(/\bwire\b|\bcable\b/i.test(name)?'m':'Nos');
   materials.push({name,unit,balance:bal,low_threshold:lowC>=0?(impNum(r[lowC])||0):0,raw:rawRow(r),tab:tab.name})}
  return{kind:'stock',name:tab.name,materials,headers:head}}
 return{kind:'raw',name:tab.name,headers:head,rawRows:body.map(rawRow)}}
async function impLoadTabs(){
 const file=document.querySelector('#impFile')?.files?.[0],link=document.querySelector('#impLink')?.value.trim();
 if(file){
  if(/\.xlsx$/i.test(file.name))return impXlsx(await file.arrayBuffer());
  if(/\.xls$/i.test(file.name))throw new Error('Old .xls format — Google Sheets-il open cheythu XLSX/CSV download cheyyu');
  return[{name:file.name,rows:impCsv(await file.text())}]}
 if(link){
  const id=(link.match(/spreadsheets\/d\/([\w-]+)/)||[])[1];
  if(!id)throw new Error('Google Sheet link alla');
  const gid=(link.match(/[#&?]gid=(\d+)/)||[])[1]||'0';
  const r=await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`);
  if(!r.ok)throw new Error('Sheet open aayilla — Share → Anyone with link (Viewer) ON cheyyu, allenkil CSV/XLSX download cheythu file select cheyyu');
  return[{name:'Google Sheet',rows:impCsv(await r.text())}]}
 throw new Error('File select cheyyu allenkil Google Sheet link kodukku')}
window.impPreview=async()=>{
 const out=document.querySelector('#impOut');out.innerHTML='<p class="meta">Reading…</p>';
 try{
  const tabs=await impLoadTabs(),mapped=tabs.map(impMapTab);
  const entries=[],attendance=[],matMap=new Map(),rawTabs=[];let matDup=0;
  for(const t of mapped){
   if(t.kind==='log'||t.kind==='attendance'){entries.push(...t.entries);attendance.push(...t.attendance)}
   else if(t.kind==='stock')for(const m of t.materials){
    const k=m.name.toLowerCase();if(matMap.has(k)){matDup++;if(/copy/i.test(m.tab)&&!/copy/i.test(matMap.get(k).tab))continue}matMap.set(k,m)}
   else if(t.kind==='raw'&&t.rawRows.length)rawTabs.push(t)}
  /* duplicate check */
  const eKey=e=>`${e.entry_date}|${e.work_done.toLowerCase()}|${(e.area||'').toLowerCase()}`;
  let existingE=new Set(),existingA=new Set(),existingM=new Set();
  if(guestMode){const g=guestStore();
   existingE=new Set((g.entries||[]).map(eKey));existingA=new Set(Object.keys(g.attendance||{}));
   existingM=new Set((g.materials||[]).map(m=>m.name.toLowerCase()))}
  else{
   try{const all=await rest(`/daily_entries?company_id=eq.${company.id}&select=entry_date,work_done,area&limit=2000`);
    existingE=new Set(all.map(eKey))}catch{existingE=new Set((data.entries||[]).map(eKey))}
   existingA=new Set((data.attendance||[]).filter(a=>a.worker_id===me.id).map(a=>a.att_date));
   existingM=new Set((data.materials||[]).map(m=>m.name.toLowerCase()))}
  const seen=new Set();let dupE=0;
  const newEntries=entries.filter(e=>{const k=eKey(e);
   if(existingE.has(k)||seen.has(k)){dupE++;return false}seen.add(k);return true});
  const seenA=new Set();let dupA=0;
  const newAtt=attendance.filter(a=>{if(existingA.has(a.att_date)||seenA.has(a.att_date)){dupA++;return false}
   seenA.add(a.att_date);return true});
  const materials=[...matMap.values()];
  const matNew=materials.filter(m=>!existingM.has(m.name.toLowerCase())).length;
  const usedCount=newEntries.reduce((s,e)=>s+e.entry_materials.length,0);
  importPlan={entries:newEntries,attendance:newAtt,materials,rawTabs};
  const dates=newEntries.map(e=>e.entry_date).sort();
  out.innerHTML=`<p class="line"><b>Preview</b> · Tabs: ${mapped.map(t=>impEsc(t.name)+' ('+t.kind+')').join(', ')}</p>
   <p class="meta">Work log: <b>${newEntries.length}</b> new${dates.length?` (${dates[0]} → ${dates[dates.length-1]})`:''}, ${dupE} duplicate skip · Used-material lines: <b>${usedCount}</b><br>
   Stock/materials: <b>${materials.length}</b> (${matNew} new, ${materials.length-matNew} balance update${matDup?`, ${matDup} same item vere tab-il — last tab value eduthu`:''})<br>
   Attendance: <b>${newAtt.length}</b> new, ${dupA} duplicate skip${mapped.some(t=>t.attSource)?' (source: '+mapped.filter(t=>t.attSource).map(t=>impEsc(t.attSource)).join(', ')+')':' — <b>own name/ID attendance column kandilla, workers count vechu mark cheythilla</b>'}<br>
   ${rawTabs.length?`Vere tabs (${rawTabs.map(t=>impEsc(t.name)+' '+t.rawRows.length+' rows').join(', ')}) raw notes aayi preserve cheyyum.<br>`:''}
   Full raw row ella entry remarks-ilum undaavum.</p>
   ${newEntries.slice(0,5).map(e=>`<p class="meta">• ${e.entry_date} · ${impEsc(e.area)} · ${impEsc(e.work_done)} · manpower ${e.manpower}${e.entry_materials.length?' · '+e.entry_materials.map(m=>impEsc(m.material_name)+' '+m.qty+m.unit).join(', '):''}</p>`).join('')}
   ${materials.slice(0,5).map(m=>`<p class="meta">▸ ${impEsc(m.name)} — balance ${m.balance} ${impEsc(m.unit)}</p>`).join('')}
   <button class="primary" onclick="impRun()">Import cheyyu (${guestMode?'this phone':'company cloud'})</button>`
 }catch(e){out.innerHTML=`<p class="meta" style="color:#b42318">${impEsc(e.message)}</p>`}};
window.impRun=async()=>{
 if(!importPlan)return;const out=document.querySelector('#impOut');
 const btn=out.querySelector('button');if(btn)btn.disabled=true;
 try{
  if(guestMode){const g=guestStore();g.entries=g.entries||[];g.attendance=g.attendance||{};g.materials=g.materials||[];g.rawImports=g.rawImports||[];
   for(const e of importPlan.entries)g.entries.push({id:'guest-imp-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),...e});
   g.entries.sort((a,b)=>String(b.entry_date).localeCompare(String(a.entry_date)));
   for(const a of importPlan.attendance)if(!g.attendance[a.att_date])g.attendance[a.att_date]={mark:a.mark,note:a.area||'Imported'};
   for(const m of importPlan.materials){const i=g.materials.findIndex(x=>x.name.toLowerCase()===m.name.toLowerCase());
    if(i>=0)g.materials[i]={...g.materials[i],...m};else g.materials.push(m)}
   for(const t of importPlan.rawTabs)g.rawImports.push({tab:t.name,headers:t.headers,rows:t.rawRows,imported:today()});
   saveGuestStore(g);loadGuestData();rendered.clear();renderApp();switchTab('settings');
   toast(`Imported: ${importPlan.entries.length} log, ${importPlan.materials.length} materials, ${importPlan.attendance.length} attendance`)}
  else{
   if(!isAdmin())throw new Error('Company Admin login venam');
   const siteId=data.sites[0]?.id;if(!siteId)throw new Error('Aadyam oru site add cheyyu');
   let okE=0;
   for(const e of importPlan.entries){
    const rows=await rest('/daily_entries',{method:'POST',headers:{Prefer:'return=representation'},
     body:JSON.stringify({company_id:company.id,site_id:siteId,worker_id:me.id,entry_date:e.entry_date,
      block:e.block||null,area:e.area,work_done:e.work_done,work_status:e.work_status,manpower:e.manpower,
      remarks:e.remarks,approval:'approved',approved_by:me.id,approved_at:new Date().toISOString()})});
    const mats=e.entry_materials.map(m=>{const s=data.materials.find(x=>x.name.toLowerCase()===m.material_name.toLowerCase());
     return{entry_id:rows[0].id,material_id:s?s.id:null,material_name:m.material_name,qty:m.qty,unit:m.unit}});
    if(mats.length)await rest('/entry_materials',{method:'POST',body:JSON.stringify(mats)});
    okE++}
   for(const m of importPlan.materials)
    await rest('/materials?on_conflict=company_id,site_id,name',{method:'POST',
     headers:{Prefer:'resolution=merge-duplicates,return=representation'},
     body:JSON.stringify({company_id:company.id,site_id:siteId,name:m.name,unit:m.unit,balance:m.balance,low_threshold:m.low_threshold||0})});
   for(const a of importPlan.attendance)
    await rest('/attendance?on_conflict=company_id,worker_id,att_date',{method:'POST',
     headers:{Prefer:'resolution=ignore-duplicates,return=representation'},
     body:JSON.stringify({company_id:company.id,site_id:siteId,worker_id:me.id,att_date:a.att_date,
      area:a.area||'Imported',mark:a.mark,status:'approved'})});
   for(const t of importPlan.rawTabs){
    const chunks=[];let cur='';
    for(const r of t.rawRows){if((cur+'\n'+r).length>3500){chunks.push(cur);cur=''}cur+=(cur?'\n':'')+r}
    if(cur)chunks.push(cur);
    for(let i=0;i<chunks.length;i++)
     await rest('/daily_entries',{method:'POST',body:JSON.stringify({company_id:company.id,site_id:siteId,worker_id:me.id,
      entry_date:today(),area:'Imported sheet',work_done:`Imported tab: ${t.name}${chunks.length>1?' ('+(i+1)+'/'+chunks.length+')':''}`,
      work_status:'Completed',manpower:0,remarks:chunks[i],approval:'approved',approved_by:me.id,approved_at:new Date().toISOString()})})}
   toast(`Imported: ${okE} log, ${importPlan.materials.length} materials, ${importPlan.attendance.length} attendance`);
   await loadData();rendered.clear();renderApp();switchTab('settings')}
  importPlan=null;
 }catch(e){if(btn)btn.disabled=false;out.innerHTML+=`<p class="meta" style="color:#b42318">${impEsc(e.message)}</p>`}};
