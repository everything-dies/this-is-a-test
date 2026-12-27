export type TiatFrameworkMeta = { stepId?: string; routePattern?: string; controlId?: string; ops?: {opId:string; method?:string; status?:number; aborted?:boolean}[]; states?: {chartId:string; stateBefore?:string; stateAfter?:string; eventType?:string}[]; signals?: ('dead_click'|'rage_click'|'fault')[] };
export type Within = {list?:string; placement?:'only'|'first'|'last'|'middle'|'empty'; index?:number; count?:number; flowId?:string; aria?:{role?:string;name?:string}; matchTextAlias?:string};
export type TiatPostIt = {text:string; kind?:'why-i-did-this'|'looks-wrong'|'must-work-like-this'|'must-never-happen'; anchor?:{flowId?:string; aria?:{role?:string;name?:string};testId?:string;selector?:string;within?:Within}};
export type Target = { flowId?: string; aria?: {role?: string; name?: string}; testId?: string; nameAttr?: string; within?: Within; fallbackCss?: string; confidence: 'semantic'|'aria'|'testid'|'fragile'; needsReview?: boolean };
export type JourneyStep = {id:string; op:'navigate'|'click'|'fill'|'select'|'press'|'waitFor'; route?:string; routePattern?:string; framework?:TiatFrameworkMeta; postIts?:TiatPostIt[]; queryKeys?:string[]; framePath?:number[]; target?:Target; value?:{mode:'fixture'|'literal'|'redacted';alias?:string;literal?:string;kind?:'text'|'number'|'date'|'key'}; expect?:{kind:'visible'|'hidden'|'text'|'count'|'url'|'note';target?:Target;alias?:string;literal?:string;count?:number;note?:string}};
export type Journey = {schema:'tiat-journey@1';id:string;title:string;criticality?:'critical'|'high'|'normal';businessNote?:string;provenance:{bridge?:'dbatc@1'|'dom-only';app?:string;recordedBuildId?:string;manifestHash?:string;recordedAt?:string;framePath?:number[]};parent?:{fromJourneyId:string;forkedAtStep:string};steps:JourneyStep[]};
export type Manifest = {schema:'tiat-manifest@1';app:string;buildId:string;generatedAt?:string;lists?:Record<string,{route?:string;folder?:string;itemKind?:string;hasEmpty?:boolean}>;routes:Record<string,{folder?:string;title?:string}>;targets:Record<string,{kind:'field'|'action'|'control'|'region'|'row';route?:string;folder?:string;form?:string;field?:string;handler?:string;role?:string;accessibleName?:string;testId?:string;fingerprint:string}>};
export function validateJourney(journey:unknown): Journey;
export function validateManifest(manifest:unknown): Manifest;
export function hashJourney(journey:Journey): string;
export function hashManifest(manifest:Manifest): string;

export type TiatJourney = Journey;
