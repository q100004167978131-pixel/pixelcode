export const emptyConfig=()=>({version:1,texts:{},blocks:{},orders:{}});
export const BLOCK_IDS=['header','intro','mechanisms','import','history','results','workspace','code','scene','videos','bottom','concept','application','footer'];
export const isEditableBlockId=id=>typeof id==='string'&&(BLOCK_IDS.includes(id)||/^auto:[A-Za-z0-9_-]{1,100}$/.test(id));
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const color=v=>v==='transparent'||/^#[0-9a-f]{6}$/i.test(v);
export function validateConfig(input){
 if(!object(input)||input.version!==1||!object(input.texts)||!object(input.blocks)||!object(input.orders))throw new Error('版面檔案格式不正確。');
 const out=emptyConfig();if(Object.keys(input.texts).length>500)throw new Error('文字修改數量過多。');
 for(const [key,value]of Object.entries(input.texts)){
  if(key.length>200||['__proto__','constructor','prototype'].includes(key)||!object(value))throw new Error('文字設定不正確。');const v={};
  if(value.text!==undefined){if(typeof value.text!=='string'||value.text.length>10000)throw new Error('單段文字最多 10,000 字元。');v.text=value.text;}
  if(value.size!==undefined){if(!Number.isFinite(value.size)||value.size<12||value.size>72)throw new Error('字級須介於 12 與 72。');v.size=value.size;}
  if(value.align!==undefined){if(!['left','center','right'].includes(value.align))throw new Error('對齊方式不正確。');v.align=value.align;}
  for(const prop of ['color','background'])if(value[prop]!==undefined){if(typeof value[prop]!=='string'||!color(value[prop]))throw new Error('顏色格式不正確。');v[prop]=value[prop];}
  if(value.hidden!==undefined){if(typeof value.hidden!=='boolean')throw new Error('顯示設定不正確。');v.hidden=value.hidden;}out.texts[key]=v;
 }
 for(const [key,value]of Object.entries(input.blocks)){
  if(!isEditableBlockId(key)||!object(value))throw new Error('區塊設定不正確。');const v={};
  if(value.width!==undefined){if(!['auto','full','half'].includes(value.width))throw new Error('區塊寬度不正確。');v.width=value.width;}
  if(value.gap!==undefined){if(!Number.isFinite(value.gap)||value.gap<0||value.gap>100)throw new Error('間距須介於 0 與 100。');v.gap=value.gap;}
  if(value.padding!==undefined){if(!Number.isFinite(value.padding)||value.padding<0||value.padding>64)throw new Error('內距須介於 0 與 64。');v.padding=value.padding;}
  if(value.hidden!==undefined){if(typeof value.hidden!=='boolean')throw new Error('顯示設定不正確。');v.hidden=value.hidden;}out.blocks[key]=v;
 }
 const parents={main:['intro','mechanisms','import','history','results','workspace','videos','bottom','footer'],workspace:['code','scene'],bottom:['concept','application']};
 for(const [key,list]of Object.entries(input.orders)){const fixed=Object.hasOwn(parents,key);if((!fixed&&!/^auto:parent-[A-Za-z0-9_-]{1,93}$/.test(key))||!Array.isArray(list)||list.length>100||new Set(list).size!==list.length||list.some(id=>!isEditableBlockId(id)||(fixed&&!parents[key].includes(id)&&!id.startsWith('auto:'))))throw new Error('區塊順序不正確。');out.orders[key]=list.slice();}
 return out;
}
export class EditHistory{
 constructor(initial){this.items=[structuredClone(initial)];this.index=0;}
 push(value){if(JSON.stringify(this.items[this.index])===JSON.stringify(value))return false;this.items=this.items.slice(0,this.index+1);this.items.push(structuredClone(value));if(this.items.length>60)this.items.shift();this.index=this.items.length-1;return true;}
 undo(){if(this.index>0)return structuredClone(this.items[--this.index]);return null;}
 redo(){if(this.index<this.items.length-1)return structuredClone(this.items[++this.index]);return null;}
 get canUndo(){return this.index>0;}get canRedo(){return this.index<this.items.length-1;}
}
