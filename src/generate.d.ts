import type { Journey } from './schema.js';
export type HostAdapter = {imports?:string;beforeSteps?:string;afterSteps?:string;frameLocator?:(root:string,index:number)=>string;fixtures?:Record<string,string>};
export function generatePlaywrightSpec(journey:Journey, options?:{adapter?:HostAdapter;fixtures?:Record<string,string>;preferAria?:boolean;allowFragile?:boolean;allowPlaceholders?:boolean}):string;
export function writePlaywrightSpec(path:string,content:string,options?:{force?:boolean}):void;
