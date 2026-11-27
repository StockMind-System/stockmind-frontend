import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

const directory=await mkdtemp(join(tmpdir(),'stockmind-frontend-tests-'));
try {
  const output=join(directory,'tests.mjs');
  await build({entryPoints:['tests/all.test.ts'],bundle:true,platform:'node',format:'esm',target:'node22',outfile:output,tsconfig:'tsconfig.json'});
  const result=spawnSync(process.execPath,['--test',output],{stdio:'inherit'});
  process.exitCode=result.status??1;
} finally {
  if (!resolve(directory).startsWith(resolve(tmpdir())+sep+'stockmind-frontend-tests-')) throw new Error('Unexpected test directory.');
  await rm(directory,{recursive:true,force:true});
}
