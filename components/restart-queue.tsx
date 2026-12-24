import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChoiceList, Sheet } from './kit';
import { overallPlan, type AppState } from '@/lib/workouts';

export default function RestartQueue({state,onClose,onRestart}:{state:AppState;onClose:()=>void;onRestart:(dayId:string,day:number)=>void}){
 const days=overallPlan(state),[id,setId]=useState(days[0].id),at=Math.max(0,days.findIndex(d=>d.id===id));
 const items=days.map((d,i)=>{const t=state.templates.find(t=>t.id===d.templateId)!;return {id:d.id,name:t.name,detail:`Day ${i+1}`,kind:t.kind};});
 return <Sheet title="Restart queue" description="Start a fresh run of your plan from any day. Completed workouts stay in History." onClose={onClose} footer={<div className="grid gap-3 w-full">{state.draft?.startedAt&&<p role="alert" className="text-sm text-destructive">Your unfinished {state.draft.name} workout will be discarded.</p>}<Button onClick={()=>onRestart(days[at].id,at+1)}><RotateCcw size={18}/>Restart from Day {at+1}</Button></div>}>
  <ChoiceList search={false} items={items} value={days[at].id} onPick={setId}/>
 </Sheet>;
}
