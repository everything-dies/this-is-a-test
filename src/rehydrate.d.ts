import type { Journey, Manifest } from './schema.js';
export function forkJourney(journey:Journey, options:{id:string;title:string;atStep:string;businessNote?:string}):Journey;
export function toChromeRecording(journey:Journey, options:{baseUrl:string;manifest?:Manifest;fixtures?:Record<string,string>}):{title:string;steps:unknown[]};
