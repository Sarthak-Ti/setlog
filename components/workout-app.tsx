import { useEffect, useRef, useState, useCallback, useMemo, lazy, Suspense } from 'react';
import { Tabs } from 'radix-ui';
import { BookOpen, CalendarCog, Dumbbell, History, ListOrdered, Plus, RotateCcw, Settings, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import TodayView from './today-view';
import HistoryView from './history-view';
import QueueList from './queue-list';
import RestartQueue from './restart-queue';
import { SettingsSheet, TimerSheet } from './settings-sheet';
import { PageBar, Segmented, Sheet, Toggle } from './kit';
import { MusclesSheet, NoteSheet } from './exercise-about';
import { TimerDock, secondsLeft } from './clock';
import { registerOffline } from '@/lib/pwa';
import { prettyDate } from '@/lib/format';
import { loadState, currentSync, storageScope } from '@/lib/storage';
import { equal } from '@/lib/sync-merge';
import { useSyncStatus } from './cloud-panel';
import { activeExercises, canonicalExerciseId, saveDraftRoutine, restartPlan, mergeExercises, updateSavedSession, deleteExercise, deleteSession, errorText, renameExercise, addExercise, allPlans, deletePlan, savePlan, updateExercise, setPerHand, usePlan, type Plan, type PlanDay } from '@/lib/workouts';
const ExercisePicker=lazy(()=>import('./exercise-picker'));
const WorkoutPicker=lazy(()=>import('./workout-picker'));
const ExerciseLibrary=lazy(()=>import('./exercise-library'));
const SessionEditor=lazy(()=>import('./session-editor'));
const Plans=lazy(()=>import('./plans'));
const MuscleVolume=lazy(()=>import('./muscle-volume'));
const OverallPlan=lazy(()=>import('./overall-plan'));
import { type AppState, type Session, type Entry, type QueueItem, type WorkoutSet, chooseWorkout, viewWorkout, makeDraft, makeEntry, resizeSets, applyCycleEdits, appendWorkout, removeQueueWorkout, createWorkoutTemplate, toggleCompletedSet, finishWorkout, takeExtraRest, parseBackup, backupJSON, historyCSV, setCount } from '@/lib/workouts';

type Confirm={title:string;description:string;action:string;run:()=>void;danger?:boolean};
const todayText=()=>new Date().toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
export const Brand=()=><div className="brand"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt=""/>Setlog</div>;
function download(content:string,name:string,type:string){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
function exportData(state:AppState,kind:'json'|'csv'='json'){download(kind==='json'?backupJSON(state):historyCSV(state),`setlog-${new Date().toISOString().slice(0,10)}.${kind}`,kind==='json'?'application/json':'text/csv;charset=utf-8');}

export default function WorkoutApp(){
 const cloudStatus=useSyncStatus();
 const [state,setState]=useState<AppState|null>(null),stateRef=useRef<AppState|null>(null);
 const [loadError,setLoadError]=useState(''),[saveStatus,setSaveStatus]=useState('Saved on this device'),[saveError,setSaveError]=useState(false),[fallback,setFallback]=useState(false);
 const notebook=useRef(currentSync());
 const saveChain=useRef(Promise.resolve()),queued=useRef<{next:AppState;previous:AppState;done:Promise<void>}|null>(null),channel=useRef<BroadcastChannel|null>(null);
 const [plansOpen,setPlansOpen]=useState(false),[planEdit,setPlanEdit]=useState<{plan:Plan;isNew:boolean}|null>(null),[switchTo,setSwitchTo]=useState<string|null>(null),[volumeOpen,setVolumeOpen]=useState(false),[about,setAbout]=useState<{type:'note'|'muscles';id:string}|null>(null);
 const [viewQueueId,setViewQueueId]=useState<string|null>(null);
 const viewedWorkout=useMemo(()=>state?viewWorkout(state,viewQueueId):null,[state,viewQueueId]);
 const [tab,setTab]=useState('today'),[settingsOpen,setSettingsOpen]=useState(false),[timerOpen,setTimerOpen]=useState(false),[picker,setPicker]=useState<{swapId?:string}|null>(null),[restartOpen,setRestartOpen]=useState(false);
 const [confirm,setConfirm]=useState<Confirm|null>(null),[workoutPickerOpen,setWorkoutPickerOpen]=useState(false),[optionEntry,setOptionEntry]=useState<string|null>(null),[historyDetail,setHistoryDetail]=useState<Session|null>(null);
 const [online,setOnline]=useState(true),[offlineReady,setOfflineReady]=useState(false),[date,setDate]=useState(todayText),[restDone,setRestDone]=useState(false),[installPrompt,setInstallPrompt]=useState<any>(null),[persistent,setPersistent]=useState(false);
 const audioRef=useRef<AudioContext|null>(null),fired=useRef<number|null>(null),fileInput=useRef<HTMLInputElement|null>(null);
 const commit=useCallback((updater:(s:AppState)=>AppState)=>{
   if(!stateRef.current||!notebook.current)return;
   const previous=stateRef.current;const next=updater(previous);stateRef.current=next;setState(next);setSaveStatus('Saving…');setSaveError(false);
   // Keep pending writes bound to this mounted account, even after sign-out.
   // While one save is being written, later edits join a single following save.
   if(queued.current){queued.current.next=next;return queued.current.done;}
   const job={next,previous} as {next:AppState;previous:AppState;done:Promise<void>};
   job.done=saveChain.current.catch(()=>{}).then(()=>{queued.current=null;return notebook.current!.save(job.next,job.previous);}).then(saved=>{channel.current?.postMessage(saved);if(stateRef.current===job.next){if(saved!==job.next){stateRef.current=saved;setState(saved);}setSaveStatus('Saved on this device');setSaveError(false);}});
   queued.current=job;
   saveChain.current=job.done.catch(()=>{if(stateRef.current===job.next){setSaveStatus('Could not save');setSaveError(true);}});
   return job.done;
 },[]);
 useEffect(()=>{
  let active=true;
  loadState().then(({state:s,fallback:f})=>{if(active){stateRef.current=s;setState(s);setFallback(f);}}).catch(()=>setLoadError('Your saved notebook could not be opened. Nothing has been overwritten. Try reloading, or restore a JSON backup.'));
  try{const c=new BroadcastChannel('setlog-sync:'+storageScope());channel.current=c;c.onmessage=e=>{stateRef.current=e.data;setState(e.data);setSaveStatus('Updated from another tab');};}catch{}
  const applyCloud=(event:Event)=>{const s=(event as CustomEvent<AppState>).detail;stateRef.current=s;setState(s);setSaveStatus('Saved on this device');channel.current?.postMessage(s);};window.addEventListener('setlog-cloud-state',applyCloud);
  const conn=()=>setOnline(navigator.onLine);conn();window.addEventListener('online',conn);window.addEventListener('offline',conn);
  const install=(e:Event)=>{e.preventDefault();setInstallPrompt(e);};window.addEventListener('beforeinstallprompt',install);
  navigator.storage?.persisted?.().then(setPersistent).catch(()=>{});
  const stopOffline=registerOffline(()=>setOfflineReady(true),apply=>toast('A new version of Setlog is ready.',{id:'setlog-update',duration:Infinity,action:{label:'Update',onClick:()=>{void saveChain.current.then(apply);}}}));
  const newDay=()=>setDate(todayText()),tick=setInterval(newDay,60000);document.addEventListener('visibilitychange',newDay);
  return()=>{active=false;window.removeEventListener('setlog-cloud-state',applyCloud);channel.current?.close();channel.current=null;window.removeEventListener('online',conn);window.removeEventListener('offline',conn);window.removeEventListener('beforeinstallprompt',install);clearInterval(tick);document.removeEventListener('visibilitychange',newDay);stopOffline();};
 },[]);
 useEffect(()=>{const handler=(e:BeforeUnloadEvent)=>{if(saveError||saveStatus==='Saving…'){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler);},[saveStatus,saveError]);
 const enableAudio=()=>{try{const C=window.AudioContext||(window as any).webkitAudioContext;if(C){audioRef.current??=new C();audioRef.current?.resume();}}catch{}};
 const chime=useCallback(()=>{try{const ctx=audioRef.current;if(!ctx)return;const oscillator=ctx.createOscillator(),gain=ctx.createGain();oscillator.connect(gain);gain.connect(ctx.destination);oscillator.frequency.value=740;gain.gain.setValueAtTime(.08,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.5);oscillator.start();oscillator.stop(ctx.currentTime+.5);}catch{}},[]);
 const timerEnd=state?.timer.endsAt??null;
 useEffect(()=>{
  if(!timerEnd)return;
  const check=()=>{
   if(Date.now()<timerEnd||fired.current===timerEnd||!stateRef.current)return;fired.current=timerEnd;
   commit(s=>({...s,timer:{...s.timer,endsAt:null,pausedRemaining:null}}));
   // Reopening the app long after a rest ended is not worth an alert.
   if(Date.now()-timerEnd>5*60000)return;
   const {vibration,sound}=stateRef.current.settings;if(vibration&&navigator.vibrate)navigator.vibrate([200,100,200]);if(sound)chime();setRestDone(true);toast('Rest complete. Ready for your next set.');
  };
  const id=setTimeout(check,Math.max(0,timerEnd-Date.now())+20);document.addEventListener('visibilitychange',check);
  return()=>{clearTimeout(id);document.removeEventListener('visibilitychange',check);};
 },[timerEnd,commit,chime]);
 useEffect(()=>{window.scrollTo(0,0);},[tab]);
 /** Apply a change that can be undone until something else changes. */
 const commitWithUndo=(updater:(s:AppState)=>AppState,message:string,stale='Something else has changed since. Undo is no longer available.')=>{
  const before=stateRef.current!;const saving=commit(updater);const saved=stateRef.current;
  toast.success(message,{duration:8000,action:{label:'Undo',onClick:()=>{if(stateRef.current!==saved){toast(stale);return;}commit(()=>before);toast('Restored');}}});
  return saving;
 };
 const restartFrom=(dayId:string,day:number,prepare:(s:AppState)=>AppState=s=>s,message=`Queue restarted from Day ${day}`)=>{commitWithUndo(s=>restartPlan(prepare(s),dayId),message);setRestartOpen(false);setSwitchTo(null);setPlansOpen(false);setPlanEdit(null);setViewQueueId(null);setRestDone(false);setTab('today');window.scrollTo(0,0);};
 const startTimer=(seconds:number)=>{enableAudio();setRestDone(false);fired.current=null;commit(s=>({...s,timer:{duration:seconds,endsAt:Date.now()+seconds*1000,pausedRemaining:null}}));};
 const updateDraft=(fn:(d:Session,s:AppState)=>Session,start=true)=>commit(s=>s.draft?{...s,draft:fn({...s.draft,startedAt:start?(s.draft.startedAt??new Date().toISOString()):s.draft.startedAt},s)}:s);
 const updateEntry=(id:string,fn:(e:Entry)=>Entry)=>updateDraft(d=>({...d,entries:d.entries.map(e=>e.id===id?fn(e):e)}));
 const changeSetCount=(entry:Entry,count:number)=>{
  const run=()=>updateEntry(entry.id,e=>resizeSets(e,count));
  const removed=entry.sets.slice(count).filter(s=>s.completed).length;
  if(removed)setConfirm({title:'Remove completed sets?',description:`Changing to ${count} sets will remove ${removed} completed ${removed===1?'set':'sets'} from this exercise.`,action:`Use ${count} sets`,danger:true,run});else run();
 };
 const reorderQueue=(items:QueueItem[])=>{try{commit(s=>applyCycleEdits(s,items));}catch(e){toast.error(errorText(e));}};
 const removeWorkout=(id:string)=>{
  const run=()=>{
   const before=stateRef.current!,item=before.queue.find(q=>q.id===id);if(!item)return;
   commitWithUndo(s=>removeQueueWorkout(s,id),`${before.templates.find(t=>t.id===item.templateId)!.name} removed from this cycle`,'The queue has changed. Use Add workout to add it back.');setRestDone(false);
  };
  const current=stateRef.current?.draft;
  if(current?.startedAt&&current.queueId===id)setConfirm({title:'Remove your active workout?',description:'This will discard the unfinished session. Your saved workout and completed history remain available.',action:'Remove from cycle',danger:true,run});else run();
 };
 const addSavedWorkout=(templateId:string)=>{
  try{commit(s=>appendWorkout(s,templateId));toast.success('Workout added to this cycle');return true;}catch(e){toast.error(errorText(e));return false;}
 };
 const repeatWorkout=(queueId:string)=>{
  try{commit(s=>{const at=s.queue.findIndex(q=>q.id===queueId);return at<0?s:appendWorkout(s,s.queue[at].templateId,at);});toast.success('Workout repeated in this cycle');}catch(e){toast.error(errorText(e));}
 };
 const createSavedWorkout=(name:string,exercises:string[],quiet=false)=>{
  try{commit(s=>createWorkoutTemplate(s,name,exercises));if(!quiet)toast.success('Workout saved. Your queue is unchanged.');return stateRef.current!.templates.at(-1)!.id;}catch(e){toast.error(errorText(e));return null;}
 };
 const createExercise=(name:string)=>{
  try{let id='';commit(s=>{const added=addExercise(s,name);id=added.id;return added.state;});return id;}catch(e){toast.error(errorText(e));return null;}
 };
 const choose=(id:string)=>{
  if(id===stateRef.current?.draft?.queueId){setViewQueueId(null);setTab('today');return;}
  const run=()=>{commit(s=>chooseWorkout(s,id));setViewQueueId(null);setTab('today');setRestDone(false);window.scrollTo(0,0);};
  if(stateRef.current?.draft?.startedAt)setConfirm({title:'Switch today’s workout?',description:'Your unfinished workout will be discarded. Completed workouts stay in History, and the skipped workout stays in the queue.',action:'Switch workout',danger:true,run});else run();
 };
 const removeEntry=(entry:Entry)=>{const run=()=>{updateDraft(d=>({...d,entries:d.entries.filter(e=>e.id!==entry.id)}));toast(`${entry.name} removed`);};if(entry.sets.some(s=>s.completed))setConfirm({title:'Remove this exercise?',description:'Its completed sets will be removed from this unfinished workout.',action:'Remove exercise',danger:true,run});else run();};
 const toggleSet=(entry:Entry,set:WorkoutSet)=>{
  if(!set.completed&&(set.weight===null||set.reps===null)){toast.error('Enter a weight and reps first. Use 0 lbs for unweighted sets.');return;}
  updateEntry(entry.id,e=>toggleCompletedSet(e,set.id));
  if(!set.completed&&stateRef.current?.settings.autoTimer)startTimer(stateRef.current.settings.restSeconds);
 };
 const finish=()=>{
  const s=stateRef.current!;try{finishWorkout(s);}catch(e){toast.error(errorText(e));return;}
  const count=s.draft!.entries.reduce((n,e)=>n+e.sets.length,0),done=setCount(s.draft!);
  setConfirm({title:s.draft!.kind==='rest'?'Complete rest day?':'Finish workout?',description:s.draft!.kind==='strength'?`${done} of ${count} sets completed. ${done<count?'Unchecked sets will be marked as skipped. ':''}Your next workout will open automatically.`:'This session will be saved in History and the queue will advance.',action:s.draft!.kind==='rest'?'Complete rest day':'Save workout',run:()=>{const before=stateRef.current!;if(before.draft?.id!==s.draft?.id)return;commitWithUndo(s=>finishWorkout(s),`${before.draft!.name} saved`,'This workout has changed. Undo is no longer available.');setViewQueueId(null);setRestDone(false);window.scrollTo(0,0);}});
 };
 const saveTemplate=()=>setConfirm({title:'Save this routine?',description:'This exercise order and set count will be used for future sessions of this workout and its plan day. Existing history will stay unchanged.',action:'Save routine',run:()=>{commit(saveDraftRoutine);toast.success('Routine updated');}});
 const selectExercise=(id:string|null,name:string)=>{
  const p=picker;if(!p)return;
  commit(s=>{const found=id?{state:s,id}:addExercise(s,name),next=found.state,exId=found.id;
   if(!next.draft)return next;
   // A swap keeps the number of sets you had planned.
   const entry=makeEntry(next,exId,next.draft.templateId,next.draft.entries.find(e=>e.id===p.swapId)?.sets.length);return {...next,draft:{...next.draft,startedAt:next.draft.startedAt??new Date().toISOString(),entries:p.swapId?next.draft.entries.map(e=>e.id===p.swapId?entry:e):[...next.draft.entries,entry]}};
  });setPicker(null);
 };
 const extraRest=()=>setConfirm({title:'Take an extra rest day?',description:'Your queue stays in the same order, and any unfinished workout stays saved.',action:'Log rest day',run:()=>{const before=stateRef.current;if(takeExtraRest(before!)===before){toast('Today’s extra rest is already logged.');return;}commitWithUndo(takeExtraRest,'Rest logged. Your queue is unchanged.');}});
 const removeSession=(session:Session)=>{const extra=stateRef.current!.history.some(h=>h.afterWorkoutId===session.id);setConfirm({title:`Delete ${session.name}?`,description:`This removes the ${prettyDate(session.completedAt!)} session${extra?' and the cardio saved with it':''} from your history and charts. Your queue will not change.`,action:'Delete',danger:true,run:()=>{try{commitWithUndo(s=>deleteSession(s,session.id),`${session.name} deleted`);}catch(e){toast.error(errorText(e));}setHistoryDetail(null);}});};
 const discard=(run:()=>void)=>setConfirm({title:'Discard your changes?',description:'You have edits that haven’t been saved.',action:'Discard changes',danger:true,run});
 const importFile=async(file:File)=>{try{if(file.size>10*1024*1024)throw new Error('Backup is larger than 10 MB.');const incoming=parseBackup(await file.text());setSettingsOpen(false);setConfirm({title:'Restore this backup?',description:`Replace this device’s notebook with ${incoming.history.length} saved sessions and ${activeExercises(incoming).length} exercises? A backup of your current data will download first.`,action:'Back up & restore',run:()=>{if(stateRef.current)exportData(stateRef.current);stateRef.current??=incoming;commit(()=>incoming);setLoadError('');setTab('today');toast.success('Backup restored');}});}catch{toast.error('Could not import this file. Choose a valid Setlog JSON backup (version 1, up to 10 MB).');}};
 const fileControl=<input type="file" accept=".json,application/json" hidden ref={fileInput} onChange={e=>{const file=e.target.files?.[0];if(file)void importFile(file);e.target.value='';}}/>;
 const confirmControl=<AlertDialog open={!!confirm} onOpenChange={o=>{if(!o)setConfirm(null);}}><AlertDialogContent className="confirm"><AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription>{confirm?.description}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant={confirm?.danger?'destructive':'default'} onClick={()=>{const run=confirm?.run;setConfirm(null);run?.();}}>{confirm?.action}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>;
 if(!state)return <div className="app"><div className="empty pt-24"><h2>{loadError?'Your notebook needs attention':'Opening your notebook…'}</h2>{loadError&&<><p>{loadError}</p><div className="flex justify-center gap-3 mt-6"><Button onClick={()=>location.reload()}>Reload</Button><Button variant="outline" onClick={()=>fileInput.current?.click()}>Restore backup</Button></div></>}</div>{fileControl}{confirmControl}<Toaster position="bottom-center"/></div>;
 const stopTimer=(s:AppState):AppState=>({...s,timer:{...s.timer,endsAt:null,pausedRemaining:null}});
 const activeTimer=!!state.timer.endsAt||state.timer.pausedRemaining!==null||restDone;
 const options=state.draft?.entries.find(e=>e.id===optionEntry);
 /** Weight settings belong to the exercise, so they change both the library and today's card. */
 const changePerHand=(id:string,perHand:boolean)=>{
  if(state!.library.find(e=>e.id===id)?.perHand===perHand)return;
  // The switch undoes itself, unless past sessions were labelled both ways.
  const mixed=state!.history.some(h=>h.entries.some(e=>canonicalExerciseId(state!,e.exerciseId)===id&&e.perHand===perHand));
  if(mixed)commitWithUndo(s=>setPerHand(s,id,perHand),perHand?'Weights now read as per hand':'Weights now read as total');else commit(s=>setPerHand(s,id,perHand));
 };
 const setOption=(patch:Partial<Pick<Entry,'step'>>)=>commit(s=>({...s,library:s.library.map(e=>e.id===canonicalExerciseId(s,options!.exerciseId)?{...e,...patch}:e),draft:{...s.draft!,entries:s.draft!.entries.map(e=>e.exerciseId===options!.exerciseId?{...e,...patch}:e)}}));
 const changeSettings=(change:Partial<AppState['settings']>)=>{
  if(change.sound){enableAudio();chime();}
  commit(s=>({...s,settings:{...s.settings,...change},draft:change.distanceUnit&&s.draft&&s.draft.cardio.distance===null?{...s.draft,cardio:{...s.draft.cardio,unit:change.distanceUnit}}:s.draft}));
 };
 const view=(id:string|null)=>{setViewQueueId(id);setTab('today');window.scrollTo(0,0);};
 const resetWorkout=()=>setConfirm({title:'Reset this workout?',description:'Clears today’s entries and reloads the suggested sets. Your history and queue won’t change.',action:'Reset workout',danger:true,run:()=>commit(s=>stopTimer({...s,draft:makeDraft(s,s.queue.find(q=>q.id===s.draft!.queueId)!)}))});
 const swap=(entry:Entry)=>{const run=()=>setPicker({swapId:entry.id});if(entry.sets.some(s=>s.completed))setConfirm({title:'Swap this exercise?',description:'Its current sets will be replaced with the new exercise’s suggestions.',action:'Choose replacement',run});else run();};
 const askDelete=(id:string)=>{const name=state.library.find(e=>e.id===id)!.name;setConfirm({title:`Delete ${name}?`,description:'It will be removed from your exercise library. Nothing has been logged for it.',action:'Delete exercise',danger:true,run:()=>{try{commitWithUndo(s=>deleteExercise(s,id),`${name} deleted`);}catch(e){toast.error(errorText(e));}}});};
 const askMerge=(source:string,target:string)=>setConfirm({title:'Merge these exercises?',description:`${state.library.find(e=>e.id===source)!.name} will join ${state.library.find(e=>e.id===target)!.name}. Logged sets stay as they are. A backup will download first.`,action:'Back up & merge',run:()=>{try{exportData(stateRef.current!);commit(s=>mergeExercises(s,source,target));toast.success('Exercise histories combined');}catch(e){toast.error(errorText(e));}}});
 const checkedPlan=(s:AppState,days:PlanDay[],original:PlanDay[])=>{
  const {plan,isNew}=planEdit!;if(isNew)return savePlan(s,{...plan,days});
  const now=allPlans(s).find(p=>p.id===plan.id);if(!now||!equal(now.days,original))throw new Error('This plan changed elsewhere. Close and reopen it before saving.');return savePlan(s,{...now,days});
 };
 const plans=allPlans(state),aboutExercise=state.library.find(e=>e.id===about?.id);
 const askDeletePlan=(plan:Plan)=>setConfirm({title:`Delete ${plan.name}?`,description:'Its days are removed. Your workouts, exercises and history stay.',action:'Delete plan',danger:true,run:()=>{try{commitWithUndo(s=>deletePlan(s,plan.id),`${plan.name} deleted`);}catch(e){toast.error(errorText(e));}}});
 const showNote=(id:string)=>setAbout({type:'note',id}),showMuscles=(id:string)=>setAbout({type:'muscles',id});
 const needsReview=cloudStatus?.phase==='error'||cloudStatus?.phase==='conflict';
 const tools=<><button type="button" className="icon-btn" aria-label="Rest timer" onClick={()=>setTimerOpen(true)}><Timer size={22}/></button><button type="button" className="icon-btn" aria-label={needsReview?'Settings: cloud sync needs attention':'Settings'} onClick={()=>setSettingsOpen(true)}><Settings size={22}/>{needsReview&&<span className="sync-dot"/>}</button></>;
 return <div className={`app ${activeTimer?'has-timer':''}`}><Tabs.Root value={tab} onValueChange={setTab}>
  <Tabs.List className="nav" aria-label="Main navigation"><Brand/>{([['today','Today',Dumbbell],['queue','Queue',ListOrdered],['history','History',History],['exercises','Exercises',BookOpen]] as const).map(([id,name,Icon])=><Tabs.Trigger key={id} value={id}><Icon size={22}/>{name}</Tabs.Trigger>)}</Tabs.List>
  {saveError&&<div role="alert" className="notice mt-3"><span className="flex-1 min-w-[200px]">Your latest changes couldn’t be saved. Export a backup before closing.</span><Button size="sm" variant="outline" onClick={()=>exportData(state)}>Export backup</Button><Button size="sm" onClick={()=>commit(s=>({...s}))}>Try again</Button></div>}
  {cloudStatus?.phase==='conflict'&&<div role="alert" className="notice mt-3"><span className="flex-1 min-w-[180px]">This notebook was changed on two devices.</span><Button size="sm" onClick={()=>setSettingsOpen(true)}>Choose a version</Button></div>}
  <Tabs.Content value="today"><PageBar title="Today" detail={`${date}${online?'':' · Offline'}`}>{tools}</PageBar>
   <TodayView state={state} draft={viewedWorkout} saveStatus={saveStatus} onView={view} onChoose={choose} onUpdate={updateDraft}
    onSet={(entry,setId,change)=>updateEntry(entry.id,e=>({...e,sets:e.sets.map(s=>s.id===setId?{...s,...change,...('weight' in change?{weightEdited:true}:{})}:s)}))} onToggleSet={toggleSet} onSetCount={changeSetCount}
    onAddExercise={()=>setPicker({})} onSwap={swap} onRemoveEntry={removeEntry} onWeight={entry=>setOptionEntry(entry.id)}
    onFinish={finish} onSaveRoutine={saveTemplate} onReset={resetWorkout} onExtraRest={extraRest} onSession={setHistoryDetail} onRestart={()=>setRestartOpen(true)} onAddWorkout={()=>setWorkoutPickerOpen(true)} onNote={showNote}/></Tabs.Content>
  <Tabs.Content value="queue"><PageBar title="Queue" detail={`${plans.length>1?`${plans[0].name} · `:''}Cycle ${state.cycle} · ${state.queue.length} left`}>{tools}</PageBar><div className="stack">
   <div className="grid grid-cols-3 gap-2"><Button variant="outline" className="px-2" onClick={()=>setWorkoutPickerOpen(true)}><Plus size={18}/>Add</Button><Button variant="outline" className="px-2" onClick={()=>setRestartOpen(true)}><RotateCcw size={18}/>Restart</Button><Button variant="outline" className="px-2" onClick={()=>setPlansOpen(true)}><CalendarCog size={18}/>Plans</Button></div>
   {state.queue.length?<QueueList items={state.queue} templates={state.templates} currentId={state.draft?.queueId??null} activeId={state.draft?.startedAt?state.draft.queueId:null} onReorder={reorderQueue} onRemove={removeWorkout} onRepeat={repeatWorkout} onChoose={choose} onPreview={view}/>:<section className="card empty"><ListOrdered size={34} className="text-primary"/><h2>Nothing in your queue</h2><p>Restart your plan, or add a saved workout.</p></section>}
   <p className="hint px-1">Tap a workout for options, drag the handle to reorder, or swipe left to remove. Your plan starts over after the last one.</p>
  </div></Tabs.Content>
  <Tabs.Content value="history"><PageBar title="History">{tools}</PageBar><HistoryView state={state} onVolume={()=>setVolumeOpen(true)} onSession={setHistoryDetail}/></Tabs.Content>
  <Tabs.Content value="exercises"><Suspense fallback={<PageBar title="Exercises">{tools}</PageBar>}><ExerciseLibrary state={state} tools={tools} onSession={setHistoryDetail} onRename={(id,name)=>{commit(s=>renameExercise(s,id,name));toast.success('Exercise renamed');}} onDelete={askDelete} onMerge={askMerge} onNote={showNote} onMuscles={showMuscles} onPerHand={changePerHand}/></Suspense></Tabs.Content>
 </Tabs.Root>
 {activeTimer&&<TimerDock timer={state.timer} done={restDone} onOpen={()=>setTimerOpen(true)} onToggle={()=>{const left=secondsLeft(stateRef.current!.timer)??0;if(stateRef.current!.timer.endsAt)commit(s=>({...s,timer:{...s.timer,endsAt:null,pausedRemaining:left}}));else startTimer(left||90);}} onAdd={()=>commit(s=>({...s,timer:s.timer.endsAt?{...s.timer,endsAt:s.timer.endsAt+30000}:{...s.timer,pausedRemaining:(s.timer.pausedRemaining??0)+30}}))} onDismiss={()=>{setRestDone(false);commit(stopTimer);}}/>}
 <Suspense fallback={null}>
  {picker&&<ExercisePicker state={state} swapping={!!picker.swapId} onClose={()=>setPicker(null)} onSelect={selectExercise}/>}
  {workoutPickerOpen&&<WorkoutPicker state={state} onClose={()=>setWorkoutPickerOpen(false)} onAdd={addSavedWorkout} onCreate={createSavedWorkout} onCreateExercise={createExercise}/>}
 </Suspense>
 {options&&<Sheet title="Weight settings" description={options.name} onClose={()=>setOptionEntry(null)}><p className="label">+ and − change weight by</p><Segmented label="Weight step" value={options.step} onChange={step=>setOption({step})} options={[...new Set([1,2.5,5,10,options.step])].sort((a,b)=>a-b).map(n=>({id:n,name:`${n} lbs`}))}/><div className="mt-3"><Toggle label="Weight is per hand" detail="For dumbbells, log the weight of one. Applies to past sessions too, without changing the numbers." checked={options.perHand} onChange={perHand=>changePerHand(canonicalExerciseId(state,options.exerciseId),perHand)}/></div></Sheet>}
 {timerOpen&&<TimerSheet state={state} onClose={()=>setTimerOpen(false)} onStart={startTimer} onChange={changeSettings}/>}
 {settingsOpen&&<SettingsSheet state={state} offlineReady={offlineReady} persistent={persistent} installPrompt={!!installPrompt} onClose={()=>setSettingsOpen(false)} onChange={changeSettings} onExport={kind=>exportData(state,kind)} onImport={()=>fileInput.current?.click()} onPersist={async()=>{const ok=await navigator.storage?.persist?.();setPersistent(!!ok);toast(ok?'Your data is protected':'Your browser said no for now. Keep exporting backups.');}} onInstall={async()=>{await installPrompt.prompt();setInstallPrompt(null);}}/>}
 <Suspense fallback={null}>
  {plansOpen&&<Plans state={state} onClose={()=>setPlansOpen(false)} onEdit={(plan,isNew)=>setPlanEdit({plan,isNew})} onSwitch={setSwitchTo} onRename={(plan,name)=>{commit(s=>savePlan(s,{...allPlans(s).find(p=>p.id===plan.id)!,name}));}} onDelete={askDeletePlan}/>}
  {planEdit&&<OverallPlan key={planEdit.plan.id} state={state} plan={planEdit.plan} isNew={planEdit.isNew} active={planEdit.plan.id===plans[0].id} onDiscard={discard} onClose={()=>setPlanEdit(null)} onSession={setHistoryDetail} onCreateWorkout={(name,ids)=>createSavedWorkout(name,ids,true)} onCreateExercise={createExercise} onMuscles={showMuscles}
   onSave={async(days,original)=>{const {plan,isNew}=planEdit;await commit(s=>checkedPlan(s,days,original));if(isNew)toast.success(`${plan.name} saved`,{duration:8000,action:{label:'Switch to it',onClick:()=>setSwitchTo(plan.id)}});else toast.success('Plan saved');}}
   onRestart={(days,original,id)=>{const day=days.findIndex(d=>d.id===id)+1,{plan}=planEdit,inUse=plan.id===plans[0].id;setConfirm({title:inUse?`Restart from day ${day}?`:`Switch to ${plan.name}?`,description:`This saves the plan and starts a new cycle from day ${day}. The rest of your queue and any unfinished workout will be replaced. Your history stays.`,action:inUse?'Restart queue':'Switch plan',run:()=>{try{restartFrom(id,day,s=>usePlan(checkedPlan(s,days,original),plan.id),inUse?undefined:`Switched to ${plan.name}`);}catch(e){toast.error(errorText(e));}}});}}/>}
  {volumeOpen&&<MuscleVolume state={state} onClose={()=>setVolumeOpen(false)} onMuscles={showMuscles}/>}
  {historyDetail&&<SessionEditor key={historyDetail.id} session={historyDetail} state={state} onDelete={removeSession} onDiscard={discard} onClose={()=>setHistoryDetail(null)} onSave={async(original,edited,extra,originalExtra)=>{await commit(s=>updateSavedSession(s,original,edited,extra,originalExtra));toast.success('Workout updated');}}/>}
 </Suspense>
 {(restartOpen||switchTo)&&<RestartQueue state={state} planId={switchTo??undefined} onClose={()=>{setRestartOpen(false);setSwitchTo(null);}} onRestart={(id,day)=>{const plan=plans.find(p=>p.id===switchTo);try{restartFrom(id,day,s=>plan?usePlan(s,plan.id):s,plan&&`Switched to ${plan.name}`);}catch(e){toast.error(errorText(e));}}}/>}
 {aboutExercise&&about!.type==='note'&&<NoteSheet exercise={aboutExercise} onClose={()=>setAbout(null)} onSave={note=>{commit(s=>updateExercise(s,aboutExercise.id,{note}));}}/>}
 {aboutExercise&&about!.type==='muscles'&&<MusclesSheet exercise={aboutExercise} onClose={()=>setAbout(null)} onChange={muscles=>{commit(s=>updateExercise(s,aboutExercise.id,{muscles}));}}/>}
 {fileControl}{confirmControl}<Toaster position="bottom-center" offset={{bottom:activeTimer?104:24}} mobileOffset={{bottom:`calc(${activeTimer?148:80}px + env(safe-area-inset-bottom))`}}/>
 </div>;
}
