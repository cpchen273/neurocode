// NeuroCode | standalone Apps Script, V8. Editor-only functions end in _.
const props_=()=>PropertiesService.getScriptProperties(), cache_=()=>CacheService.getScriptCache();
function cfg_(k){const x=props_().getProperty(k);if(!x)throw Error('Missing property '+k);return x.trim()}
function lock_(fn){const l=LockService.getScriptLock();l.waitLock(15000);try{return fn()}finally{l.releaseLock()}}
function random_(){return (Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'')}
function hash_(s){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s)).replace(/=+$/,'')}
function role_(email){
 const a=cfg_('R1_EMAIL').toLowerCase(),b=cfg_('R2_EMAIL').toLowerCase();
 if(a===b)throw Error('Reviewers must differ');
 if(email===a)return 'Reviewer 1';
 if(email===b)return 'Reviewer 2';
 throw Error('Access denied');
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
 lock_(()=>{const k='SUB_'+role.slice(-1),old=props_().getProperty(k);if(old&&old!==user.sub)throw Error();if(!old)props_().setProperty(k,user.sub)});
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
 const secretKey=lock_(()=>{const k='LOCAL_KEY_'+a.role.slice(-1);if(!props_().getProperty(k))props_().setProperty(k,random_());return props_().getProperty(k)});
 return {id,cacheId:hash_(secretKey+a.sub+cfg_('SHEET_ID')),cacheKey:Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,secretKey+a.sub).map(x=>x&255),...loadReview(id)}
}
function session_(id){
 const a=JSON.parse(cache_().get('session'+hash_(id))||'null');
 if(!a||role_(a.email)!==a.role||props_().getProperty('SUB_'+a.role.slice(-1))!==a.sub)throw Error('SESSION_EXPIRED');
 return a.role
}
function logout(id){cache_().remove('session'+hash_(id))}
function db_(){return SpreadsheetApp.openById(cfg_('SHEET_ID'))}
const columns_=['stroke_id','original_no','reviewer','assessment','icd_code_1','icd_code_2','icd_code_3','notes','status','created_at_utc','updated_at_utc','completed_at_utc','revision','request_id'];
function setup_(){
 lock_(()=>{
 const db=db_(),[rows,codes]=seed_();
 if(rows.length!==134||Object.keys(codes).length!==124)throw Error('Check seed');
 const tabs=['Reports','Codebook','Annotations','Audit_Log','Dashboard'];
 if(tabs.some(n=>db.getSheetByName(n)))throw Error('Existing study tabs: setup stopped');
 const add=(name,values)=>{const t=db.insertSheet(name);t.getRange(1,1,values.length,values[0].length).setValues(values);t.setFrozenRows(1);t.getRange(1,1,1,values[0].length).setBackground('#11354a').setFontColor('white').setFontWeight('bold');return t};
 const rt=add('Reports',[['stroke_id','original_no','modality','translation'],...rows.map(r=>[r.id,r.no,r.mod,r.text.startsWith('=')?"'"+r.text:r.text])]);rt.setColumnWidth(4,540);rt.getRange('D2:D135').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);rt.setRowHeightsForced(2,134,25);
 add('Codebook',[['code','description'],...Object.entries(codes)]).setColumnWidth(2,540);
 const t=add('Annotations',[columns_,...['Reviewer 1','Reviewer 2'].flatMap(r=>rows.map(x=>[x.id,x.no,r,'','','','','','Pending','','','',0,'']))]);
 t.setColumnWidths(9,4,190);add('Audit_Log',[columns_]);
 const dash=add('Dashboard',[['Reviewer','Total','Completed','Draft','Flagged','Pending','Progress'],...[2,3].map(i=>['Reviewer '+(i-1),'=COUNTIF(Annotations!C:C,A'+i+')',...['C','D','E','F'].map(c=>'=COUNTIFS(Annotations!C:C,A'+i+',Annotations!I:I,'+c+'1)'),'=IFERROR(C'+i+'/B'+i+',0)'])]);
 dash.getRange('G2:G3').setNumberFormat('0.0%');dash.setColumnWidths(1,7,120);SpreadsheetApp.flush()
 })
}
function offset_(r){return r==='Reviewer 1'?2:136}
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
