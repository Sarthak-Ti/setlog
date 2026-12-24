import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChoiceList, Sheet } from './kit';
import { type AppState, activeExercises, fuzzyMatch } from '@/lib/workouts';

export default function WorkoutPicker({state,onClose,onAdd,onCreate}:{state:AppState;onClose:()=>void;onAdd:(templateId:string)=>boolean;onCreate:(name:string,exerciseIds:string[])=>boolean}){
 const [creating,setCreating]=useState(false),[name,setName]=useState(''),[query,setQuery]=useState(''),[selected,setSelected]=useState<string[]>([]);
 if(!creating)return <Sheet tall title="Add workout" description="Goes to the end of your queue." onClose={onClose}><ChoiceList search placeholder="Search, or name a new workout…" items={state.templates.map(t=>({id:t.id,name:t.name,detail:t.focus,kind:t.kind}))} onPick={id=>{if(onAdd(id))onClose();}} create={{label:n=>`Create “${n}”`,detail:'Choose its exercises next',run:n=>{setName(n);setCreating(true);}}}/><p className="hint mt-4">To make a new workout, type its name.</p></Sheet>;
 const toggle=(id:string)=>setSelected(ids=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);
 return <Sheet tall title="New workout" description="Pick exercises in the order you’ll do them. It’s saved to your workouts, ready to add to your queue." onClose={onClose} footer={<><Button variant="outline" onClick={()=>setCreating(false)}><ArrowLeft size={18}/>Back</Button><Button className="flex-1" disabled={!selected.length||!name.trim()} onClick={()=>{if(onCreate(name,selected))onClose();}}>{selected.length?`Save with ${selected.length} ${selected.length===1?'exercise':'exercises'}`:'Save workout'}</Button></>}>
  <div className="grid gap-4"><label><span className="label">Name</span><input className="field" aria-label="New workout name" maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
   <input className="field" aria-label="Filter exercise checklist" placeholder="Search exercises…" value={query} onChange={e=>setQuery(e.target.value)}/>
   <div className="choices">{activeExercises(state).filter(e=>fuzzyMatch(e.name,query)).map(e=>{const at=selected.indexOf(e.id);return <button type="button" role="checkbox" aria-checked={at>=0} aria-label={`Include ${e.name}`} key={e.id} className="choice" disabled={at<0&&selected.length>=100} onClick={()=>toggle(e.id)}><span className="flex-1">{e.name}</span>{at>=0?<span className="num grid place-items-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm">{at+1}</span>:<Check size={18} className="opacity-20 mr-1"/>}</button>;})}</div></div>
 </Sheet>;
}
