import { IInputs, IOutputs } from "./generated/ManifestTypes";

type Item = { Value?: string; Label?: string; Key?: string; Visible?: boolean; Required?: boolean; Order?: number; Width?: number };
type Settings = { [key: string]: string | number | boolean };
function parse<T>(s: string | null, fallback: T): T { try { return s ? JSON.parse(s) as T : fallback; } catch { return fallback; } }
export class UniversalPopup implements ComponentFramework.StandardControl<IInputs,IOutputs> {
 private root!: HTMLDivElement;
 private notify!: () => void;
 private request = "";
 private closed = false;
 private items: Item[] = [];
 private selected = new Set<string>();
 private query = "";
 private output: IOutputs = {};
 private sequence = 0;
 private ctx!: ComponentFramework.Context<IInputs>;
 private keyHandler = (e: KeyboardEvent): void => { if(e.key === "Escape" && !this.closed && this.ctx.parameters.IsOpen.raw && this.config().CloseOnEscape !== false) this.finish("Cancel"); };
 public init(context: ComponentFramework.Context<IInputs>, notifyOutputChanged: () => void, state: ComponentFramework.Dictionary, container: HTMLDivElement): void {
 this.root=document.createElement("div"); this.root.className="up-root"; container.appendChild(this.root); this.notify=notifyOutputChanged; this.ctx=context; context.mode.trackContainerResize(true); this.root.addEventListener("keydown",this.keyHandler);
 }
 private config(): Settings { return parse(this.ctx.parameters.ConfigurationJSON.raw,{}); }
 private key(i: Item): string { return String(i.Value ?? i.Key ?? ""); }
 private node<K extends keyof HTMLElementTagNameMap>(tag: K, text="", cls=""): HTMLElementTagNameMap[K] { const n=document.createElement(tag); n.textContent=text; n.className=cls; return n; }
 private button(label:string, fn:()=>void, cls=""): HTMLButtonElement { const b=this.node("button",label,cls); b.type="button"; b.onclick=fn; return b; }
 public updateView(context: ComponentFramework.Context<IInputs>): void {
 this.ctx=context; const p=context.parameters; const id=p.RequestID.raw || "";
 if(!p.IsOpen.raw){ this.closed=false; this.request=""; this.root.replaceChildren(); this.root.style.display="none"; return; }
 if(this.request!==id || !this.root.childElementCount && !this.closed){ this.request=id; this.closed=false; this.query=""; const data=parse<Item[] | {Columns:Item[];Options:Item[]}>(p.PopupDataJSON.raw,[]); this.items=(Array.isArray(data)?data:data.Columns || data.Options || []).map(i=>({...i})); const d=parse<{Value?:string;Values?:string[]}>(p.DefaultValueJSON.raw,{}); this.selected=new Set(d.Values || (d.Value!==undefined?[String(d.Value)]:[])); }
 this.render();
 }
 private finish(action:string):void { const p=this.ctx.parameters; const values=Array.from(this.selected); const item=this.items.find(i=>this.key(i)===values[0]); const result={RequestID:this.request,SourceID:p.SourceID.raw||"",PopupType:p.PopupType.raw||"",Action:action,SelectedValue:values[0]||"",SelectedLabel:item?.Label||"",SelectedValues:values,Columns:this.items.map((i,n)=>({...i,Order:n+1}))}; this.output={SelectedValue:result.SelectedValue,SelectedLabel:result.SelectedLabel,SelectedValuesJSON:JSON.stringify(values),ResultJSON:JSON.stringify(result),ActionType:action,ActionSequence:String(++this.sequence),ResponseRequestID:this.request,ResponseSourceID:result.SourceID}; this.closed=true; this.render(); this.notify(); }
 private render():void {
 const p=this.ctx.parameters; this.root.replaceChildren(); this.root.style.display=this.closed?"none":"flex"; if(this.closed)return;
 const dark=p.IsDarkMode.raw; const s=parse<Settings>(p.StyleJSON.raw,{}); const c=this.config(); const type=p.PopupType.raw||"dropdown";
 const vars:Record<string,string>={"--bg":String(s.BackgroundColor||(dark?"#171F2E":"#fff")),"--fg":String(s.TextColor||(dark?"#F1F5FF":"#14213A")),"--muted":String(s.SecondaryTextColor||(dark?"#A8B6CC":"#64748B")),"--border":String(s.BorderColor||(dark?"#303D52":"#DCE3ED")),"--selected":String(s.SelectedFill||(dark?"#354E7E":"#DFEAFF")),"--accent":String(s.AccentColor||(dark?"#9DB8FF":"#3D59DF")),"--width":Number(s.PopupWidth||440)+"px","--radius":Number(s.PopupBorderRadius??16)+"px","--padding":Number(s.PopupPadding??24)+"px","--option":Number(s.OptionHeight||44)+"px"};
 Object.entries(vars).forEach(([k,v])=>this.root.style.setProperty(k,v)); this.root.style.background=String(s.BackdropColor||"rgba(9,15,28,.55)"); this.root.style.fontFamily=String(s.FontFamily||"Lato, sans-serif");
 this.root.onclick=e=>{if(e.target===this.root && c.CloseOnOutsideClick!==false)this.finish("Cancel");};
 const card=this.node("section","","up-card"); card.setAttribute("role","dialog");card.setAttribute("aria-modal","true");card.setAttribute("aria-label",p.PopupTitle.raw||"Popup");card.tabIndex=-1;
 const header=this.node("header","","up-header");header.append(this.node("h2",p.PopupTitle.raw||"Select"),this.button("×",()=>this.finish("Cancel"),"up-close"));card.append(header);
 if(p.PopupDescription.raw)card.append(this.node("p",p.PopupDescription.raw,"up-muted"));
 const body=this.node("div","","up-body");card.append(body);
 if(["dropdown","multiSelect","columns"].includes(type)){
 const search=this.node("input");search.type="search";search.placeholder="Search...";search.value=this.query;card.insertBefore(search,body);
 const draw=():void=>{body.replaceChildren();this.items.forEach((item,index)=>{if(!String(item.Label||this.key(item)).toLowerCase().includes(this.query.toLowerCase()))return;
 const key=this.key(item);const row=this.node("div","","up-row");
 if(type==="columns"){const check=this.node("input");check.type="checkbox";check.checked=item.Visible!==false;check.disabled=!!item.Required;check.setAttribute("aria-label",item.Label||key);check.onchange=()=>{item.Visible=check.checked;};const label=this.node("span",item.Label||key,"up-grow");const width=this.node("input");width.type="number";width.min="40";width.value=String(item.Width||140);width.className="up-width";width.setAttribute("aria-label","Column width");width.onchange=()=>{item.Width=Math.max(40,Number(width.value)||140);};const move=(delta:number):void=>{const target=index+delta;if(target<0||target>=this.items.length)return;[this.items[index],this.items[target]]=[this.items[target],this.items[index]];draw();};const up=this.button("↑",()=>move(-1));up.disabled=index===0;const down=this.button("↓",()=>move(1));down.disabled=index===this.items.length-1;row.append(check,label,width,up,down);
 }else{const b=this.button((item.Label||key)+(this.selected.has(key)?"  ✓":""),()=>{if(type==="dropdown"){this.selected.clear();this.selected.add(key);}else if(this.selected.has(key))this.selected.delete(key);else this.selected.add(key);draw();},"up-option"+(this.selected.has(key)?" up-selected":""));b.setAttribute("aria-pressed",String(this.selected.has(key)));row.append(b);}body.append(row);});};
 search.oninput=()=>{this.query=search.value;draw();};draw();
 }else if(type!=="confirmation"&&type!=="information"){body.append(this.node("p","Unsupported popup type: "+type));}
 if(p.ErrorMessage.raw)card.append(this.node("p",p.ErrorMessage.raw,"up-error"));
 const footer=this.node("footer","","up-footer");if(type!=="information")footer.append(this.button("Cancel",()=>this.finish("Cancel")));const ok=this.button(p.IsLoading.raw?"Please wait…":type==="columns"?"Save changes":type==="information"?"Close":type==="confirmation"?"Confirm":"Done",()=>this.finish(type==="columns"?"Save":type==="information"?"Close":"Confirm"),"up-primary");ok.disabled=!!p.IsLoading.raw;footer.append(ok);card.append(footer);this.root.append(card);card.focus();
 }
 public getOutputs():IOutputs{return this.output;}
 public destroy():void{this.root.removeEventListener("keydown",this.keyHandler);this.root.remove();}
}
