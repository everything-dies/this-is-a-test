import type { Journey } from './schema.js';
export type Finding = {severity:'block'|'warn'; code:string; path:string; message:string};
export function lintExport(journey:Journey, markdown?:string): {ok:boolean; blocking:Finding[]; warnings:Finding[]};
