/* Reviewed UI wording regressions, not a substitute for medical/native-language approval. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const fixture=require('./modular3-semantic-reviewed-corrections.json');
const sourceBytes=fs.readFileSync(path.join(root,'locales/source-ru.json'));
assert.equal(crypto.createHash('sha256').update(sourceBytes).digest('hex'),fixture.referenceSha256,'Russian reference must remain unchanged');
assert.equal(fixture.humanClinicalApproval,false,'AI review cannot confer clinical approval');
const source=JSON.parse(sourceBytes);
const manifest=JSON.parse(fs.readFileSync(path.join(root,'locales/manifest.json')));
const tokens=s=>[...s.matchAll(/⟦\d+⟧/g)].map(x=>x[0]).sort();
const catalogs={};
for(const {code} of manifest){
 if(code==='ru')continue;
 const messages=JSON.parse(fs.readFileSync(path.join(root,'locales/catalogs',code+'.json'))).messages;
 assert.deepEqual(Object.keys(messages).sort(),Object.keys(source).sort(),code+' key coverage');
 for(const [key,{source:text}]of Object.entries(source)){
  assert.equal(typeof messages[key],'string',code+':'+key);
  assert.ok(messages[key].trim(),code+':'+key+' empty');
  assert.deepEqual(tokens(messages[key]),tokens(text),code+':'+key+' placeholders');
 }
 catalogs[code]=messages;
}
const failures=[];
for(const row of fixture.corrections){
 assert.equal(row.source,source[row.key].source,'fixture source identity');
 assert.notEqual(row.before,row.after,'no cosmetic empty patches');
 if(catalogs[row.code][row.key]!==row.after)failures.push(row.code+':'+row.key);
}
assert.deepEqual(failures,[],'Reviewed semantic corrections absent: '+failures.length);
console.log('PASS: '+fixture.corrections.length+' reviewed wording regressions; 95 × 639 keys/placeholders; Russian hash unchanged. Human clinical approval: NOT DOCUMENTED.');
