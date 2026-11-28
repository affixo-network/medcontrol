'use strict';
// Draft automation must never regenerate/publish catalogs as a side effect of a reviewed commit.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
for(const name of ['modular3-language-drafts.yml','modular3-import-language-drafts.yml']){
 const text=fs.readFileSync(path.join(root,'.github/workflows',name),'utf8');
 assert.match(text,/^on:\n  workflow_dispatch:/m,name+' must require explicit manual invocation');
 assert.doesNotMatch(text,/^  (?:push|workflow_run|pull_request|schedule):/m,name+' may not run as a reviewed-commit side effect');
 assert.doesNotMatch(text,/^  contents: write\s*$/m,name+' must not obtain repository write permission');
 assert.doesNotMatch(text,/\bgit\s+push\b/,name+' must not publish regenerated catalogs');
}
const importer=fs.readFileSync(path.join(root,'.github/workflows/modular3-import-language-drafts.yml'),'utf8');
assert.match(importer,/persist-credentials: false/,'candidate checkout must not persist push credentials');
assert.match(importer,/actions\/upload-artifact@/,'manual draft candidate must be reviewable as an artifact');
assert.match(importer,/run-id: \$\{\{ inputs.source_run_id \}\}/,'manual preparation must use its explicit source run');
console.log('PASS: draft generation is explicit; candidate preparation has no repository write/push authority; reviewed catalogs cannot be automatically overwritten.');
