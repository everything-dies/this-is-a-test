import type { Journey, Manifest } from './schema.js';
export function convertChromeRecording(recording:unknown, options?:{id?:string;app?:string;buildId?:string;manifest?:Manifest;allowFragile?:boolean}):{journey:Journey;warnings:string[];markdown:string};
export function renderJourneyMarkdown(journey:Journey):string;

export function placementDescription(within?: import('./schema.mjs').Within): string;
