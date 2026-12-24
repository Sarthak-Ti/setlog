import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, History, MoreHorizontal, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Stepper } from './exercise-card';
import { ActionSheet, ChoiceList, KindTile, SelectField, Sheet } from './kit';
import { activeExercises, errorText, overallPlan, move, uid, type AppState, type PlanDay, type Session } from '@/lib/workouts';

type Panel={type:'exercise';dayId:string;at:number}|{type:'day';dayId:string}|{type:'addExercise';dayId:string}|{type:'addDay'};
export default function OverallPlan({state,onClose,onSave,onRestart,onSession,onDiscard}:{state:AppState;onDiscard:(run:()=>void)=>void;onClose:()=>void;onSave:(days:PlanDay[],original:PlanDay[])=>Promise<void>;onRestart:(days:PlanDay[],original:PlanDay[],id:string)=>void;onSession:(session:Session)=>void}){
 const [original]=useState(()=>structuredClone(overallPlan(state))),[days,setDays]=useState(()=>structuredClone(overallPlan(state))),[open,setOpen]=useState<string|null>(null),[panel,setPanel]=useState<Panel|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const dirty=JSON.stringify(days)!==JSON.stringify(original),close=()=>{if(busy)return;if(dirty)onDiscard(onClose);else onClose();};
 const update=(id:string,patch:Partial<PlanDay>)=>setDays(all=>all.map(d=>d.id===id?{...d,...patch}:d));
 const template=(id:string)=>state.templates.find(t=>t.id===id)!,nameOf=(id:string)=>state.library.find(e=>e.id===id)!.name;
 const workouts=state.templates.map(t=>({id:t.id,name:t.name,detail:t.focus,kind:t.kind}));
 const save=async()=>{if(busy)return;setBusy(true);setError('');try{if(dirty)await onSave(days,original);onClose();}catch(e){setError(errorText(e));}finally{setBusy(false);}};
 const active=panel&&'dayId' in panel?days.find(d=>d.id===panel.dayId):undefined,dayAt=active?days.indexOf(active):-1;
 const previous=active&&(state.history.find(s=>s.planDayId===active.id&&s.templateId===active.templateId)??state.history.find(s=>s.templateId===active.templateId&&!s.afterWorkoutId));
 return <Sheet tall title="Overall plan" description="Repeats from Day 1. Changes apply the next time each day comes up." onClose={close} footer={<Button disabled={busy} className="flex-1" onClick={save}>{busy?'Saving…':dirty?'Save plan':'Done'}</Button>}>
  <div className="grid gap-2">{days.map((day,index)=>{const routine=template(day.templateId),expanded=open===day.id;return <section key={day.id} className="rounded-2xl bg-[var(--field)]">
   <div className="flex items-center"><button type="button" className="flex items-center gap-3 flex-1 min-w-0 text-left p-3" aria-expanded={expanded} aria-label={`Day ${index+1}: ${routine.name}`} onClick={()=>setOpen(expanded?null:day.id)}><KindTile kind={routine.kind}/><span className="min-w-0 flex-1"><span className="block font-semibold truncate">{routine.name}</span><span className="hint block truncate">Day {index+1}{routine.kind==='strength'?` · ${day.exercises.length} exercises`:''}</span></span><ChevronDown size={18} className={`text-muted-foreground transition-transform ${expanded?'rotate-180':''}`}/></button><button type="button" className="icon-btn mr-1" aria-label={`Options for day ${index+1}`} onClick={()=>setPanel({type:'day',dayId:day.id})}><MoreHorizontal size={20}/></button></div>
   {expanded&&<div className="px-3 pb-3 grid gap-3">
    <SelectField className="!bg-popover" label={`Workout for day ${index+1}`} value={day.templateId} items={workouts} onChange={id=>update(day.id,{templateId:id,exercises:structuredClone(template(id).exercises)})}/>
    {routine.kind==='strength'&&<>{day.exercises.map((exercise,at)=><div className="flex items-center gap-2" key={`${exercise.exerciseId}-${at}`}><div className="min-w-0 flex-1 pl-1"><p className="text-[15px] font-medium leading-snug">{nameOf(exercise.exerciseId)}</p><p className="hint">{exercise.optional?'optional · sets':'sets'}</p></div><div className="w-[126px] shrink-0 [&_.stepper]:bg-popover"><Stepper integer required step={1} min={1} max={100} label={`Plan sets for ${nameOf(exercise.exerciseId)}`} value={exercise.sets} onChange={sets=>{if(sets)update(day.id,{exercises:day.exercises.map((x,i)=>i===at?{...x,sets}:x)});}}/></div><button type="button" className="icon-btn !w-9" aria-label={`Options for ${nameOf(exercise.exerciseId)}`} onClick={()=>setPanel({type:'exercise',dayId:day.id,at})}><MoreHorizontal size={19}/></button></div>)}
     <Button variant="outline" size="sm" className="!bg-popover" onClick={()=>setPanel({type:'addExercise',dayId:day.id})}><Plus size={17}/>Add exercise</Button></>}
   </div>}
  </section>;})}
  <Button variant="outline" disabled={days.length>=100} onClick={()=>setPanel({type:'addDay'})}><Plus size={18}/>Add day</Button>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}</div>
  {panel?.type==='day'&&active&&<ActionSheet title={`Day ${dayAt+1} · ${template(active.templateId).name}`} onClose={()=>setPanel(null)} actions={[
   {label:`Restart queue from day ${dayAt+1}`,icon:<RotateCcw size={20}/>,run:()=>onRestart(days,original,active.id)},
   {label:'See previous session',icon:<History size={20}/>,disabled:!previous,run:()=>onSession(previous!)},
   {label:'Move earlier',icon:<ArrowUp size={20}/>,disabled:dayAt===0,run:()=>setDays(move(days,dayAt,dayAt-1))},
   {label:'Move later',icon:<ArrowDown size={20}/>,disabled:dayAt===days.length-1,run:()=>setDays(move(days,dayAt,dayAt+1))},
   {label:'Remove day',icon:<Trash2 size={20}/>,danger:true,disabled:days.length===1,run:()=>setDays(days.filter(d=>d.id!==active.id))},
  ]}/>}
  {panel?.type==='exercise'&&active?.exercises[panel.at]&&<ActionSheet title={nameOf(active.exercises[panel.at].exerciseId)} onClose={()=>setPanel(null)} actions={[
   {label:active.exercises[panel.at].optional?'Make it a regular exercise':'Make it optional',detail:'Optional exercises are offered, not added automatically',icon:<Plus size={20}/>,run:()=>update(active.id,{exercises:active.exercises.map((x,i)=>i===panel.at?{...x,optional:!x.optional}:x)})},
   {label:'Move up',icon:<ArrowUp size={20}/>,disabled:panel.at===0,run:()=>update(active.id,{exercises:move(active.exercises,panel.at,panel.at-1)})},
   {label:'Move down',icon:<ArrowDown size={20}/>,disabled:panel.at===active.exercises.length-1,run:()=>update(active.id,{exercises:move(active.exercises,panel.at,panel.at+1)})},
   {label:'Remove from day',icon:<Trash2 size={20}/>,danger:true,run:()=>update(active.id,{exercises:active.exercises.filter((_,i)=>i!==panel.at)})},
  ]}/>}
  {panel?.type==='addExercise'&&active&&<Sheet title="Add exercise" description={`To day ${dayAt+1}, ${template(active.templateId).name}`} onClose={()=>setPanel(null)}><ChoiceList placeholder="Search exercises…" items={activeExercises(state).filter(e=>!active.exercises.some(x=>x.exerciseId===e.id)).map(e=>({id:e.id,name:e.name}))} onPick={id=>{update(active.id,{exercises:[...active.exercises,{exerciseId:id,sets:3,optional:false}]});setPanel(null);}}/></Sheet>}
  {panel?.type==='addDay'&&<Sheet title="Add a day" description={`Becomes day ${days.length+1}`} onClose={()=>setPanel(null)}><ChoiceList placeholder="Search workouts…" items={workouts} onPick={id=>{const day={id:uid(),templateId:id,exercises:structuredClone(template(id).exercises)};setDays([...days,day]);setOpen(day.id);setPanel(null);}}/></Sheet>}
 </Sheet>;
}
