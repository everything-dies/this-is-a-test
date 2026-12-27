export * from './schema.js';
export * from './adapter.js';
export * from './drift.js';
export * from './rehydrate.js';
export * from './generate.js';

export * from './privacy.js';
import type { Journey } from './schema.js';
export type TiatExporter = {id:string; label:string; export(journey:Journey, summary:string):Promise<unknown>|unknown};
export function registerExporter(exporter:TiatExporter): () => void;
export function getExporters(): TiatExporter[];
