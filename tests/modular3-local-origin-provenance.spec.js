'use strict';
const {test,expect,chromium}=require('@playwright/test');
const {setup,BASE,PASS}=require('./functional-p1-fixture.cjs');
const {create,button}=require('./functional-p1-course-helpers.cjs');
const CIPHER='medcontrol_modular3_protected_state_v1',CREDENTIAL='medcontrol_modular3_local_credential_v1';
const PROOF='medcontrol_modular3_local_cycle_origin_v1';
async function archiveSynthetic(page,h,name){
 const id=await create(page,h,name);await button(page,'openEditMedication',id).click();h.answers.push(true,true,true);await page.locator('[data-medication-cancel]').click();await expect.poll(async()=>(await h.medical()).medications.find(m=>m.id===id)?.archivedCompleted).toBe(true);return id;
}
async function rawPair(page){return page.evaluate(([a,b])=>({cipher:localStorage.getItem(a),credential:localStorage.getItem(b)}),[CIPHER,CREDENTIAL]);}
async function attemptReset(page,h){
 h.dialogs.length=0;h.answers.push(true);await page.locator('button[onclick="manualMedControlCycleReset()"]').click();
 await expect.poll(async()=> (await h.medical()).medications.length===0||h.dialogs.some(x=>x.type==='alert')).toBe(true);
}
test('preserved encrypted snapshot imported in a fresh profile cannot inherit local reset bypass',async({browser},info)=>{
 const contextA=await browser.newContext(),pageA=await contextA.newPage();let contextB;
 try{
  const h=await setup(pageA,'en');await archiveSynthetic(pageA,h,'SYNTHETIC-PROVENANCE-A');const medical=await h.medical();
  const carried=await pageA.evaluate(async password=>{
   const s=MedControlModular3ProtectedSession.read();const incoming={...s,medications:[],intakeLogs:[],intakeCorrections:[],archiveHistory:[],archivedCourses:[],timeHistory:[]};
   const raw=JSON.stringify({format:'medcontrol-encrypted-transfer-v1',encrypted:await MedControlModular3EncryptedVault.seal(incoming,password)});
   const plan=await MedControlModular3CopyMigration.previewExistingImport(raw,password);const result=await MedControlModular3CopyMigration.commitExistingImport(plan);
   return{key:result.backupKey,backup:localStorage.getItem(result.backupKey),transfer:MedControlModular3CopyMigration.exportPreservedBackup(result.backupKey),active:localStorage.getItem('medcontrol_modular3_protected_state_v1'),localReceipt:localStorage.getItem('medcontrol_modular3_local_cycle_origin_v1')};
  },PASS);
  contextB=await browser.newContext();const pageB=await contextB.newPage();const dialogs=[];
  await contextB.route('**/*',route=>new URL(route.request().url()).origin===BASE?route.continue():route.abort());
  pageB.on('dialog',async d=>{dialogs.push({type:d.type(),message:d.message()});await d.accept();});await pageB.clock.setFixedTime(new Date('2026-11-24T08:00:00Z'));
  await pageB.goto(BASE+'/modular3-protected.html');await pageB.waitForFunction(()=>window.medcontrolProtectedWorkspaceReady===true);
  await pageB.locator('#password').fill(PASS);await pageB.locator('#legacy-backup').setInputFiles({name:'synthetic-preserved.json',mimeType:'application/json',buffer:Buffer.from(carried.transfer)});await pageB.locator('#import-backup').click();
  await expect(pageB.locator('#import-backup')).toBeEnabled();if(await pageB.locator('#entry-language-step').isVisible()){await pageB.locator('#entry-language').selectOption('en');await pageB.locator('#confirm-entry-language').click();}
  await pageB.locator('#unlock').click();await expect(pageB).toHaveURL(BASE+'/input.html');await expect(pageB.locator('.topbar .nav a.active')).toHaveAttribute('href','input.html');await pageB.waitForFunction(()=>typeof window.getState==='function'&&MedControlModular3ProtectedSession.isEntryAuthorized());
  const read=()=>pageB.evaluate(()=>{const s=getState();return Object.fromEntries(['medications','intakeLogs','intakeCorrections','archiveHistory','archivedCourses','timeHistory'].map(k=>[k,s[k]||[]]));});
  expect(await read()).toEqual(medical);const pair=await rawPair(pageB);dialogs.length=0;
  await pageB.locator('button[onclick="manualMedControlCycleReset()"]').click();await expect.poll(async()=> (await read()).medications.length===0||dialogs.some(x=>x.type==='alert')).toBe(true);
  await info.attach('import-origin-observation',{body:Buffer.from(JSON.stringify({dialogs,medicalAfter:await read(),sourceBackupUnchanged:await pageA.evaluate(x=>localStorage.getItem(x.key)===x.backup,carried)},null,2)),contentType:'application/json'});
  expect(await read(),'Imported origin must retain its medical history on an unverifiable reset').toEqual(medical);expect(await rawPair(pageB)).toEqual(pair);
  // Even copying A's local receipt cannot bless B's freshly enrolled credential.
  await pageB.evaluate(([key,value])=>localStorage.setItem(key,value),[PROOF,carried.localReceipt]);dialogs.length=0;
  await pageB.locator('button[onclick="manualMedControlCycleReset()"]').click();await expect.poll(()=>dialogs.some(x=>x.type==='alert')).toBe(true);expect(await read()).toEqual(medical);expect(await rawPair(pageB)).toEqual(pair);
  expect(await pageA.evaluate(x=>({backup:localStorage.getItem(x.key),active:localStorage.getItem('medcontrol_modular3_protected_state_v1')}),carried)).toEqual({backup:carried.backup,active:carried.active});
 }finally{if(contextB)await contextB.close();await contextA.close();}
});
test('missing or mismatched local enrollment proof denies destructive reset without changing the accessible pair',async({page},info)=>{
 const h=await setup(page,'en');await archiveSynthetic(page,h,'SYNTHETIC-MISSING-PROOF');const medical=await h.medical(),pair=await rawPair(page);
 const salt=JSON.parse(pair.credential).salt;
 for(const value of [null,'{',JSON.stringify({version:2,credentialSalt:salt}),JSON.stringify({version:1,credentialSalt:'f'.repeat(32)})]){
  await page.evaluate(([key,value])=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value),[PROOF,value]);await attemptReset(page,h);expect(await h.medical()).toEqual(medical);expect(await rawPair(page)).toEqual(pair);
 }
 await h.finish(info);
});
test('optional provenance write failure before persistence preserves enrollment, login and history and denies bypass',async({page},info)=>{
 await page.addInitScript(key=>{const native=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key)throw Error('SYNTHETIC-ORIGIN-BEFORE');return native.call(this,k,v);};},PROOF);
 const h=await setup(page,'en');await archiveSynthetic(page,h,'SYNTHETIC-PROOF-WRITE-FAIL');const medical=await h.medical(),pair=await rawPair(page);
 await attemptReset(page,h);expect(await h.medical()).toEqual(medical);expect(await rawPair(page)).toEqual(pair);
 await page.locator('[data-medcontrol-logout]').click();await page.locator('#password').fill(PASS);await page.locator('#unlock').click();await expect(page).toHaveURL(BASE+'/input.html');await page.waitForFunction(()=>typeof getState==='function'&&window.MedControlModular3ProtectedSession?.isEntryAuthorized()===true);await expect(page.locator('.topbar .nav a.active')).toHaveAttribute('href','input.html');expect(await h.medical()).toEqual(medical);expect(await rawPair(page)).toEqual(pair);await h.finish(info);
});
test('a provenance write error after actual persistence never damages the already created accessible pair',async({page},info)=>{
 await page.addInitScript(key=>{const native=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){const result=native.call(this,k,v);if(k===key)throw Error('SYNTHETIC-ORIGIN-AFTER');return result;};},PROOF);
 const h=await setup(page,'en');await archiveSynthetic(page,h,'SYNTHETIC-PROOF-AFTER-WRITE');const medical=await h.medical(),pair=await rawPair(page);
 await page.locator('[data-medcontrol-logout]').click();await page.locator('#password').fill(PASS);await page.locator('#unlock').click();await expect(page).toHaveURL(BASE+'/input.html');await page.waitForFunction(()=>typeof getState==='function'&&window.MedControlModular3ProtectedSession?.isEntryAuthorized()===true);await expect(page.locator('.topbar .nav a.active')).toHaveAttribute('href','input.html');expect(await h.medical()).toEqual(medical);expect(await rawPair(page)).toEqual(pair);
 const receipt=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),PROOF);expect(receipt).toEqual({version:1,credentialSalt:JSON.parse(pair.credential).salt});
 await attemptReset(page,h);for(const records of Object.values(await h.medical()))expect(records).toEqual([]);expect((await rawPair(page)).credential).toBe(pair.credential);await h.finish(info);
});
test('clean local reset eligibility survives a complete browser-process restart with the same profile',async({},info)=>{
 const profile=info.outputPath('synthetic-origin-profile');const options={...(info.project.use.launchOptions||{}),headless:true,serviceWorkers:'block'};let context;
 try{
  context=await chromium.launchPersistentContext(profile,options);let page=await context.newPage();const h=await setup(page,'en');await archiveSynthetic(page,h,'SYNTHETIC-LOCAL-RESTART');const before=await h.medical(),pair=await rawPair(page);await context.close();
  context=await chromium.launchPersistentContext(profile,options);await context.route('**/*',route=>new URL(route.request().url()).origin===BASE?route.continue():route.abort());page=await context.newPage();await page.clock.setFixedTime(new Date('2026-11-24T08:00:00Z'));page.on('dialog',d=>d.accept());
  await page.goto(BASE+'/modular3-protected.html');await page.locator('#password').fill(PASS);await page.locator('#unlock').click();await expect(page.locator('.topbar .nav a.active')).toHaveAttribute('href','input.html');
  const read=()=>page.evaluate(()=>{const s=getState();return Object.fromEntries(['medications','intakeLogs','intakeCorrections','archiveHistory','archivedCourses','timeHistory'].map(k=>[k,s[k]||[]]));});
  expect(await read()).toEqual(before);expect(await rawPair(page)).toEqual(pair);await page.locator('button[onclick="manualMedControlCycleReset()"]').click();await expect.poll(async()=>(await read()).medications.length).toBe(0);
  for(const values of Object.values(await read()))expect(values).toEqual([]);expect((await rawPair(page)).credential).toBe(pair.credential);
 }finally{if(context)await context.close();}
});
