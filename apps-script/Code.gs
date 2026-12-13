// NeuroCode v1.2 | standalone Apps Script, V8. Editor-only functions end in _.
const props_=()=>PropertiesService.getScriptProperties(), cache_=()=>CacheService.getScriptCache();
function cfg_(k){const x=props_().getProperty(k);if(!x)throw Error('Missing property '+k);return x.trim()}
function lock_(fn){const l=LockService.getScriptLock();l.waitLock(15000);try{return fn()}finally{l.releaseLock()}}
function random_(){return (Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'')}
function hash_(s){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s)).replace(/=+$/,'')}
// Reviewer numbers are stable. Never compact the list when an email is absent.
const REPORT_COUNT_=134;
function reviewerNumber_(role){
 const match=/^Reviewer ([1-9]\d*)$/.exec(role);
 if(!match||!Number.isSafeInteger(Number(match[1])))throw Error('Invalid reviewer');
 return Number(match[1]);
}
function roster_(){
 const props=props_().getProperties(), members=new Map();
 for(const k of Object.keys(props)){
  const m=/^R([1-9]\d*)_EMAIL$/.exec(k);
  if(!m)continue;
  const email=props[k].trim().toLowerCase();
  if(!email||email.endsWith('@example.invalid'))continue;
  const n=Number(m[1]);
  if(!Number.isSafeInteger(n)||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||email.indexOf('@')!==email.lastIndexOf('@'))throw Error('Check '+k);
  if(members.has(email))throw Error('Duplicate reviewer email');
  members.set(email,n);
 }
 return members;
}
function role_(email){
 const n=roster_().get(email.trim().toLowerCase());
 if(!n)throw Error('Access denied');
 return 'Reviewer '+n;
}
function bindReviewer_(email,role,sub){
 const n=reviewerNumber_(role),k='SUB_'+n,store=props_(),p=store.getProperties();
 if(!sub||role_(email)!==role||(p[k]&&p[k]!==sub))throw Error('Access denied');
 if(Object.keys(p).some(key=>/^SUB_\d+$/.test(key)&&key!==k&&p[key]===sub))throw Error('Account already assigned');
 if(!p[k])store.setProperty(k,sub);
}
function doGet(e){
 const p=e&&e.parameter||{};
 try{
 if(p.error)throw Error();
 if(!p.code){
 const nonce=random_(),state=random_();
 cache_().put('state'+hash_(state),hash_(nonce),600);
 const t=HtmlService.createTemplateFromFile('Login');
 t.secret=nonce;t.state=state;
 t.login='https://accounts.google.com/o/oauth2/v2/auth?'+Object.entries({client_id:cfg_('CLIENT_ID'),redirect_uri:cfg_('WEB_URL'),response_type:'code',scope:'openid email',prompt:'select_account',state:state}).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
 return t.evaluate().setTitle('NeuroCode · Sign in')
 }
 if(!/^[a-f0-9]{64}$/.test(p.state))throw Error();
 const binding=take_('state'+hash_(p.state));
 const token=request_('https://oauth2.googleapis.com/token',{method:'post',payload:{code:p.code,client_id:cfg_('CLIENT_ID'),client_secret:cfg_('CLIENT_SECRET'),redirect_uri:cfg_('WEB_URL'),grant_type:'authorization_code'}});
 const user=request_('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token.access_token}});
 if(user.email_verified!==true||!user.sub)throw Error();
 const email=user.email.toLowerCase(),role=role_(email);
 // Bind the identity to the first verified Google subject, even if the address is reassigned.
 lock_(()=>bindReviewer_(email,role,user.sub));
 const ticket=random_();
 cache_().put('ticket'+hash_(ticket),JSON.stringify({email,role,sub:user.sub,binding}),300);
 const t=HtmlService.createTemplateFromFile('Index');t.ticket=ticket;t.state=p.state;
 return t.evaluate().setTitle('NeuroCode · Stroke review')
 }catch(err){return HtmlService.createHtmlOutput('<h2>Sign-in failed</h2><p>Open the study link again and use your assigned Google account. If this persists, contact the study owner.</p>')}
}
function request_(url,opts){const r=UrlFetchApp.fetch(url,{...opts,muteHttpExceptions:true});if(r.getResponseCode()!==200)throw Error('Google service request failed');return JSON.parse(r.getContentText())}
function take_(k){return lock_(()=>{let x=cache_().get(k);if(!x)throw Error('Expired');cache_().remove(k);return x})}
function begin(ticket,secret){
 const k='ticket'+hash_(ticket),v=cache_().get(k);
 if(!v||JSON.parse(v).binding!==hash_(secret))throw Error('Invalid or expired sign-in');
 const a=JSON.parse(take_(k)),id=random_();cache_().put('session'+hash_(id),JSON.stringify(a),14400);
 const secretKey=lock_(()=>{const k='LOCAL_KEY_'+reviewerNumber_(a.role);if(!props_().getProperty(k))props_().setProperty(k,random_());return props_().getProperty(k)});
 return {id,cacheId:hash_(secretKey+a.sub+cfg_('SHEET_ID')),cacheKey:Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,secretKey+a.sub).map(x=>x&255),...loadReview(id)}
}
function session_(id){
 const a=JSON.parse(cache_().get('session'+hash_(id))||'null');
 if(!a||role_(a.email)!==a.role||props_().getProperty('SUB_'+reviewerNumber_(a.role))!==a.sub)throw Error('SESSION_EXPIRED');
 return a.role
}
function logout(id){cache_().remove('session'+hash_(id))}
function db_(){return SpreadsheetApp.openById(cfg_('SHEET_ID'))}
const columns_=['stroke_id','original_no','reviewer','assessment','icd_code_1','icd_code_2','icd_code_3','notes','status','created_at_utc','updated_at_utc','completed_at_utc','revision','request_id'];
const dashboardHeader_=['Reviewer','Total','Completed','Draft','Flagged','Pending','Progress'];
function blankAnnotation_(id,no,role){
 return [id,no,role,'','','','','','Pending','','','',0,''];
}
function dashboardRow_(role,i){
 return [role,'=COUNTIF(Annotations!C:C,A'+i+')',
  ...['C','D','E','F'].map(c=>'=COUNTIFS(Annotations!C:C,A'+i+',Annotations!I:I,'+c+'1)'),
  '=IFERROR(C'+i+'/B'+i+',0)'];
}
// Preserve the two v1.1 slots, even if only R2_EMAIL is configured.
function newRoles_(count){
 const numbers=Array.from(roster_().values()).filter(n=>n>count).sort((a,b)=>a-b);
 return numbers.map((n,i)=>{
  if(n!==count+i+1)throw Error('Next available slot is R'+(count+i+1)+'_EMAIL. Add new reviewers in order.');
  return 'Reviewer '+n;
 });
}
function initialRoles_(){return ['Reviewer 1','Reviewer 2',...newRoles_(2)]}
function requireHeader_(sheet,expected){
 if(!sheet||sheet.getLastColumn()!==expected.length||
    sheet.getRange(1,1,1,expected.length).getValues()[0].some((v,i)=>v!==expected[i]))
  throw Error('Unexpected sheet structure. No changes made.');
}
// Append only after checking the existing layout, in a single Sheets API batch.
function appendPlan_(requests,sheet,firstRow,rows,summary){
 const sheetId=sheet.getSheetId(),extra=firstRow+rows.length-1-sheet.getMaxRows();
 if(extra>0)requests.push({appendDimension:{sheetId,dimension:'ROWS',length:extra}});
 const values=rows.map(row=>({values:row.map((v,i)=>{
  const field=summary&&i>0?'formulaValue':typeof v==='number'?'numberValue':'stringValue';
  return {userEnteredValue:{[field]:v}};
 })}));
 requests.push({updateCells:{start:{sheetId,rowIndex:firstRow-1,columnIndex:0},rows:values,fields:'userEnteredValue'}});
 if(summary)requests.push({repeatCell:{
  range:{sheetId,startRowIndex:firstRow-1,endRowIndex:firstRow-1+rows.length,startColumnIndex:6,endColumnIndex:7},
  cell:{userEnteredFormat:{numberFormat:{type:'PERCENT',pattern:'0.0%'}}},fields:'userEnteredFormat.numberFormat'}});
}
function syncReviewers_(){
 return lock_(()=>{
  const db=db_(),a=db.getSheetByName('Annotations'),d=db.getSheetByName('Dashboard'),r=db.getSheetByName('Reports');
  requireHeader_(a,columns_);requireHeader_(d,dashboardHeader_);
  requireHeader_(r,['stroke_id','original_no','modality','translation']);
  requireHeader_(db.getSheetByName('Audit_Log'),columns_);
  const count=d.getLastRow()-1;
  if(count<2||a.getLastRow()!==1+count*REPORT_COUNT_||r.getLastRow()!==1+REPORT_COUNT_)
   throw Error('Unexpected study row count. No changes made.');
  const ids=r.getRange(2,1,REPORT_COUNT_,2).getValues();
  const names=d.getRange(2,1,count,1).getValues();
  const old=a.getRange(2,1,count*REPORT_COUNT_,3).getValues();
  old.forEach(([id,no,role],i)=>{
   const j=i%REPORT_COUNT_,n=Math.floor(i/REPORT_COUNT_);
   if(id!==j+1||ids[j][0]!==id||ids[j][1]!==no||role!=='Reviewer '+(n+1)||names[n][0]!==role)
    throw Error('Check existing reviewer and report order. No changes made.');
  });
  const roles=newRoles_(count);
  if(!roles.length){console.log('No new reviewer rows needed. Existing slots: '+count);return}
  const requests=[];
  appendPlan_(requests,a,2+old.length,roles.flatMap(role=>ids.map(([id,no])=>blankAnnotation_(id,no,role))),false);
  appendPlan_(requests,d,count+2,roles.map((role,i)=>dashboardRow_(role,count+2+i)),true);
  Sheets.Spreadsheets.batchUpdate({requests},db.getId());
  console.log('Added '+roles.join(', ')+'. Total slots: '+(count+roles.length));
 });
}

function setup_(){
 lock_(()=>{
 const db=db_(),[rows,codes]=seed_();
 if(rows.length!==134||Object.keys(codes).length!==124)throw Error('Check seed');
 const roles=initialRoles_();
 const tabs=['Reports','Codebook','Annotations','Audit_Log','Dashboard'];
 if(tabs.some(n=>db.getSheetByName(n)))throw Error('Existing study tabs: setup stopped');
 const add=(name,values)=>{const t=db.insertSheet(name);if(values.length>t.getMaxRows())t.insertRowsAfter(t.getMaxRows(),values.length-t.getMaxRows());t.getRange(1,1,values.length,values[0].length).setValues(values);t.setFrozenRows(1);t.getRange(1,1,1,values[0].length).setBackground('#11354a').setFontColor('white').setFontWeight('bold');return t};
 const rt=add('Reports',[['stroke_id','original_no','modality','translation'],...rows.map(r=>[r.id,r.no,r.mod,r.text.startsWith('=')?"'"+r.text:r.text])]);rt.setColumnWidth(4,540);rt.getRange('D2:D135').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);rt.setRowHeightsForced(2,134,25);
 add('Codebook',[['code','description'],...Object.entries(codes)]).setColumnWidth(2,540);
 const t=add('Annotations',[columns_,...roles.flatMap(role=>rows.map(x=>blankAnnotation_(x.id,x.no,role)))]);
 t.setColumnWidths(9,4,190);add('Audit_Log',[columns_]);
 const dash=add('Dashboard',[dashboardHeader_,...roles.map((role,i)=>dashboardRow_(role,i+2))]);
 dash.getRange(2,7,roles.length,1).setNumberFormat('0.0%');dash.setColumnWidths(1,7,120);SpreadsheetApp.flush()
 })
}
function offset_(r){return 2+(reviewerNumber_(r)-1)*REPORT_COUNT_}
function loadReview(id){
 const role=session_(id),db=db_(),answers={};
 const rows=db.getSheetByName('Reports').getRange(2,1,134,4).getValues().map(([id,no,mod,text],i)=>{if(id!==i+1)throw Error('Reports order changed');return {id,no,mod,text}});
 const dict=Object.fromEntries(db.getSheetByName('Codebook').getRange(2,1,124,2).getValues());
 let current=0,last='';
 db.getSheetByName('Annotations').getRange(offset_(role),1,134,14).getValues().forEach((x,i)=>{
 if(x[2]!==role||x[0]!==i+1||x[1]!==rows[i].no)throw Error('Check sheet order');
 if(x[8]==='Pending')return;
 answers[i]={assessment:x[3],codes:x.slice(4,7).filter(Boolean),notes:x[7],status:x[8],updated:String(x[10]),rev:x[12]};
 if(String(x[10])>last){last=String(x[10]);current=i}
 });
 if(answers[current]?.status==='Completed'){let j=rows.findIndex((r,i)=>i>current&&answers[i]?.status!=='Completed');if(j<0)j=rows.findIndex((r,i)=>answers[i]?.status!=='Completed');if(j>=0)current=j}
 return {role,rows,dict,answers,current}
}
function check_(a,allowed){
 if(!a||!Number.isInteger(a.i)||a.i<0||a.i>=134||!Number.isInteger(a.rev)||a.rev<0||! /^(?:[a-f0-9]{32})$/.test(a.req)||typeof a.notes!=='string'||a.notes.length>10000||
 !['Draft','Completed','Flagged'].includes(a.status)||!['','Acute stroke','Old stroke','No stroke','Insufficient evidence'].includes(a.assessment)||
 !Array.isArray(a.codes)||a.codes.length>3||new Set(a.codes).size!==a.codes.length||a.codes.some(c=>!allowed.has(c))||
 (a.assessment!=='Acute stroke'&&a.codes.length)||(a.status==='Completed'&&(!a.assessment||(a.assessment==='Acute stroke'&&!a.codes.length))))throw Error('INVALID_DATA')
}
function commit(id,batch){
 return lock_(()=>{
 const role=session_(id),db=db_(),sheet=db.getSheetByName('Annotations'),audit=db.getSheetByName('Audit_Log'),start=offset_(role);
 if(!Array.isArray(batch)||!batch.length||batch.length>134||new Set(batch.map(a=>a.i)).size!==batch.length)throw Error('INVALID_DATA');
 const allowed=new Set(db.getSheetByName('Codebook').getRange(2,1,124,1).getValues().flat());
 const old=sheet.getRange(start,1,134,14).getValues(),now=new Date().toISOString(),requests=[],log=[],result=[];
 for(const a of batch){
 check_(a,allowed);const x=old[a.i];
 if(x[2]!==role||x[0]!==a.i+1||x[1]!==a.no)throw Error('INVALID_DATA');
 if(x[13]===a.req){result.push({i:a.i,rev:x[12],updated:String(x[10])});continue}
 if(x[12]!==a.rev)throw Error('CONFLICT');
 const line=[x[0],x[1],role,a.assessment,a.codes[0]||'',a.codes[1]||'',a.codes[2]||'',a.notes,a.status,x[9]||now,now,a.status==='Completed'?now:'',a.rev+1,a.req];
 const values=line.map(v=>({userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v)}}));
 requests.push({updateCells:{start:{sheetId:sheet.getSheetId(),rowIndex:start+a.i-1,columnIndex:0},rows:[{values}],fields:'userEnteredValue'}});
 log.push({values});result.push({i:a.i,rev:a.rev+1,updated:now})
 }
 if(log.length){requests.push({appendCells:{sheetId:audit.getSheetId(),rows:log,fields:'userEnteredValue'}});
 Sheets.Spreadsheets.batchUpdate({requests},db.getId())}
 return result
 })
}
