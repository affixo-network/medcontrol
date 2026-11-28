'use strict';
const {test,expect}=require('@playwright/test');
const {setup,BASE,PASS}=require('./functional-p1-fixture.cjs');
const {button}=require('./functional-p1-course-helpers.cjs');
const cases=[
 {code:'fy',unit:'suppository',source:'суппозиторий'},
 {code:'ha',unit:'suppository',source:'суппозиторий'},
 {code:'hmn',unit:'unit',source:'единица'},
 {code:'hmn',unit:'ampoule',source:'ампула'},
 {code:'hmn',unit:'tablet',contentUnit:'unit',source:'ед.'},
 {code:'ig',unit:'suppository',source:'суппозиторий'},
 {code:'ig',unit:'patch',source:'пластырь'},
 {code:'xh',unit:'patch',source:'пластырь'}
];
for(const [index,c]of cases.entries())test('reviewed rare dosage unit persists through four sections '+c.code+' '+index,async({page},info)=>{
 const h=await setup(page,c.code),name='SYNTHETIC-LAST8-'+c.code+'-'+index;
 await page.locator('#create_name').fill(name);await page.locator('#create_manufacturer').fill('Synthetic Factory');
 await page.locator('#create_contentValue').fill('2');await page.locator('#create_contentUnit').selectOption(c.contentUnit||'mg');
 await page.locator('#create_intakeQuantity').fill('3');await page.locator('#create_intakeUnit').selectOption(c.unit);
 const option=page.locator(c.contentUnit?'#create_contentUnit option:checked':'#create_intakeUnit option:checked');await expect(option).toHaveText(h.t(c.source));
 if(c.code==='hmn'&&c.unit==='unit')expect(h.t(c.source)).not.toMatch(/^ib(?:\s|$)/);
 if(c.code==='hmn'&&c.contentUnit==='unit')expect(h.t(c.source)).not.toBe(h.t('МЕ'));
 await page.locator('#create_details').fill('Synthetic data only');await page.locator('#create_timeHour').selectOption('13');await page.locator('#create_timeMinute').selectOption('00');await page.locator('[data-med-sequence-action="add-time"]').click();
 await page.locator('#create_startDate').fill('2026-11-24');await page.locator('#create_endDate').fill('2026-11-25');
 await page.locator('#createMedicationButton').click();await expect(page.locator('#medicationConfirmDialog')).toBeVisible();await expect(page.locator('#medicationConfirmContent')).toContainText(h.t(c.source));await h.surface('rare-unit-confirm');
 await page.locator('#medicationConfirmDialog button[onclick="proceedMedicationCreateConfirmation()"]').click();await page.locator('#medicationSaveDialog button[onclick="confirmMedicationCreate()"]').click();await expect(page.locator('#medicationSaveDialog')).toBeHidden();
 const med=(await h.medical()).medications.find(m=>m.name===name);expect(med).toBeDefined();expect(med.intakeUnit).toBe(c.unit);expect(med.contentUnit).toBe(c.contentUnit||'mg');expect(Number(med.intakeQuantity)).toBe(3);expect(Number(med.contentValue)).toBe(2);const id=med.id;
 const intakeSource=c.contentUnit?'таблетка':c.source;await page.clock.setFixedTime(new Date('2026-11-24T14:00:00Z'));await h.navigate('action');
 const actionRow=page.locator('tbody tr').filter({hasText:name}).first();await expect(actionRow.locator('td').nth(2)).toHaveText('3 '+h.t(intakeSource));
 await page.locator('button[onclick^="markTaken(\''+id+'\'"]').first().click();await expect.poll(async()=>(await h.medical()).intakeLogs.length).toBe(1);
 await h.navigate('dashboard');const board=page.locator('tbody tr').filter({hasText:name}).first();await expect(board.locator('td').nth(2)).toHaveText('3');await expect(board.locator('td').nth(3)).toHaveText(h.t(intakeSource));
 await h.navigate('input');await button(page,'openEditMedication',id).click();h.answers.push(true,true,true);await page.locator('[data-medication-cancel]').click();await expect.poll(async()=>(await h.medical()).medications.find(m=>m.id===id).cancelled).toBe(true);
 await h.navigate('archive');await button(page,'showArchiveMedicationHistory',id).click();await expect(page.locator('#archiveHistoryDialog')).toBeVisible();await h.surface('rare-unit-archive-history');await page.locator('#archiveHistoryDialog button[onclick*=".close()"]').click();const before=await h.medical();
 await page.locator('[data-medcontrol-logout]').click();await page.locator('#password').fill(PASS);await page.locator('#unlock').click();await expect(page).toHaveURL(BASE+'/input.html');await page.waitForFunction(()=>typeof getState==='function'&&window.MedControlModular3ProtectedSession?.isEntryAuthorized()===true);
 expect(await h.medical()).toEqual(before);expect(before.intakeLogs).toHaveLength(1);await h.finish(info);
});
