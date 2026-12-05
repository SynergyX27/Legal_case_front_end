// Retire known prototype-only source and tests left by an overlay upgrade.
// No business records, environment files or production modules are removed.
import {rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const componentNames=['model.ts','day-attendance.tsx','day-attendance-model.ts','work-hours.tsx','work-hours-model.ts','crew-account-fields.tsx','crew-demo-session.ts'];
const testNames=['crew-account-fields.test.tsx','crew-demo-login.test.tsx','day-attendance-model.test.ts','day-attendance.test.tsx','taskboard-model.test.ts','taskboard-prototype.test.tsx','work-hours-model.test.ts','work-hours.test.tsx'];
for(const name of componentNames)rmSync(path.join(root,'src/components/taskboard',name),{force:true});
for(const name of testNames)rmSync(path.join(root,'src/test',name),{force:true});
console.log('Task Board production upgrade: retired obsolete mock-only modules and tests.');
