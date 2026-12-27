import type { Journey, Manifest } from './schema.js';
export type DriftResult = {ok:boolean;errors:{code:string;message:string;source:string}[];warnings:{code:string;message:string;source:string}[];infos:{code:string;message:string;source:string}[];summary:{journeys:number;specs:number;errors:number;warnings:number;infos:number}};
export function checkDrift(options:{journeys?:Journey[];specs?:(string|{path?:string;content:string})[];manifest:Manifest;previousManifest?:Manifest}):DriftResult;
export function checkJourneyDrift(journeys:Journey|Journey[],manifest:Manifest,previousManifest?:Manifest):DriftResult;
export function checkSpecDrift(specs:string|string[],manifest:Manifest,previousManifest?:Manifest):DriftResult;
export function formatDriftReport(result:DriftResult):string;
