#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { convertChromeRecording } from './adapter.mjs';
import { generatePlaywrightSpec, writePlaywrightSpec } from './generate.mjs';
import { checkDrift, formatDriftReport } from './drift.mjs';
import { lintExport } from './privacy.mjs';
import { forkJourney, toChromeRecording } from './rehydrate.mjs';
const help = `tiat convert <chrome.json> [--out file] [--md file] [--manifest file] [--build-id sha] [--app name] [--allow-fragile]
tiat generate <journey.json> --out <spec.ts> [--adapter file] [--fixtures file] [--prefer-flow-id] [--force]
tiat check-drift --manifest file [--journeys files...] [--specs files...] [--previous-manifest file] [--strict]
tiat fork <journey.json> --at id --id id --title title --out file [--force]
tiat rehydrate <journey.json> --base-url url --out file [--manifest file] [--fixtures file] [--force]
tiat lint <journey.json>
tiat extension-path`;
const args=process.argv.slice(2), command=args.shift();
const flags = {}, positional=[];
for (let i=0;i<args.length;i++) { const a=args[i]; if (a.startsWith('--')) { const name=a.slice(2); if (['force','strict','prefer-aria','prefer-flow-id','allow-fragile','allow-placeholders','help','version'].includes(name)) flags[name]=true; else if (['journeys','specs'].includes(name)) { flags[name]=[]; while (args[i+1] && !args[i+1].startsWith('--')) flags[name].push(args[++i]); } else { if (!args[i+1] || args[i+1].startsWith('--')) throw new Error(`Missing value for ${a}`); flags[name]=args[++i]; } } else positional.push(a); }
const json = p => JSON.parse(readFileSync(p,'utf8'));
const write = (p, value) => writeFileSync(p, value, {flag:flags.force ? 'w':'wx'});
const required = (v, name) => { if (!v) throw new Error(`Missing ${name}`); return v; };
try {
  if (!command || command === '--help') console.log(help);
  else if (command === '--version') console.log('0.1.0');
  else if (command === 'extension-path') console.log(resolve(dirname(fileURLToPath(import.meta.url)), '../extension'));
  else if (command === 'lint') { const result=lintExport(json(required(positional[0],'input'))); console.log(JSON.stringify(result,null,2)); if (!result.ok) process.exitCode=1; }
  else if (command === 'convert') { const result=convertChromeRecording(readFileSync(required(positional[0],'input'),'utf8'),{manifest:flags.manifest && json(flags.manifest),app:flags.app,buildId:flags['build-id'],allowFragile:flags['allow-fragile']}); const out=JSON.stringify(result.journey,null,2)+'\n'; if (flags.out) write(flags.out,out); else process.stdout.write(out); if (flags.md) write(flags.md,result.markdown); for (const w of result.warnings) console.error(w); }
  else if (command === 'generate') { const adapter=flags.adapter ? (await import(pathToFileURL(resolve(flags.adapter)).href)).default : undefined; const content=generatePlaywrightSpec(json(required(positional[0],'input')),{adapter,fixtures:flags.fixtures && json(flags.fixtures),preferAria:flags['prefer-flow-id'] ? false : true,allowFragile:flags['allow-fragile'],allowPlaceholders:flags['allow-placeholders']}); writePlaywrightSpec(required(flags.out,'--out'),content,{force:flags.force}); }
  else if (command === 'check-drift') { const r=checkDrift({manifest:json(required(flags.manifest,'--manifest')),previousManifest:flags['previous-manifest'] && json(flags['previous-manifest']),journeys:(flags.journeys || []).map(json),specs:(flags.specs || []).map(path => ({path,content:readFileSync(path,'utf8')}))}); console.log(formatDriftReport(r)); if (!r.ok || flags.strict && r.warnings.length) process.exitCode=1; }
  else if (command === 'fork') write(required(flags.out,'--out'),JSON.stringify(forkJourney(json(required(positional[0],'input')),{id:required(flags.id,'--id'),title:required(flags.title,'--title'),atStep:required(flags.at,'--at')}),null,2)+'\n');
  else if (command === 'rehydrate') write(required(flags.out,'--out'),JSON.stringify(toChromeRecording(json(required(positional[0],'input')),{baseUrl:required(flags['base-url'],'--base-url'),manifest:flags.manifest && json(flags.manifest),fixtures:flags.fixtures && json(flags.fixtures)}),null,2)+'\n');
  else throw new Error(`Unknown command: ${command}`);
} catch (error) { console.error(error.message); process.exitCode=1; }
