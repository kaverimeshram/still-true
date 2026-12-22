
import {attach} from './cdp.mjs';
const [id, expr]=process.argv.slice(2);
const c=await attach(9396,id);
const v=await c.ev(expr); console.log(typeof v==='string'?v:JSON.stringify(v,null,1)); c.close();
