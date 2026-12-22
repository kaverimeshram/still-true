import tl from './vo-timeline.json';
export type L={id:string;text:string;start:number;end:number};
const m:Record<string,L>=Object.fromEntries((tl.lines as L[]).map(l=>[l.id,l]));
export const T=(id:string)=>m[id].start;
export const E=(id:string)=>m[id].end;
export const TXT=(id:string)=>m[id].text;
// absolute time at which the spoken words of a line reach a phrase (proportional to characters)
export const AT=(id:string,phrase:string)=>{const l=m[id];const i=l.text.indexOf(phrase);if(i<0)throw new Error(id+': phrase not in line: '+phrase);return l.start+(l.end-l.start)*(i/l.text.length);};
export const VO_END=(tl as {duration:number}).duration;
