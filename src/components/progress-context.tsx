"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { schoolApi } from "../lib/school-client";
import type { StudentHome } from "../lib/student";
import { newProgress, progressSchema, type Progress } from "../lib/progress";

type Profile = { id: string; progress: Progress; backupKey?: string; studentKey?: string };
type State = { active: string; profiles: Profile[] };
const localKey = "chemistry.school.profiles.v1";
const initial: State = {active:"default", profiles:[{id:"default",progress:newProgress()}]};

function loadState(): State {
  try {
    const raw = JSON.parse(localStorage.getItem(localKey) ?? "null") as State | null;
    if (!raw || !Array.isArray(raw.profiles) || raw.profiles.length < 1 || raw.profiles.length > 12) return initial;
    const profiles = raw.profiles.filter(item => item && typeof item.id === "string" && progressSchema.safeParse(item.progress).success);
    if (!profiles.length) return initial;
    return {active:profiles.some(item => item.id === raw.active) ? raw.active : profiles[0].id,profiles};
  } catch {
    return initial;
  }
}
type ContextValue = {
  state:State; current:Profile; ready:boolean; persisted:boolean;
  change:(updater:(progress:Progress) => Progress)=>void;
  add:(progress:Progress,backupKey?:string,studentKey?:string)=>void;
  switchTo:(id:string)=>void;
  remove:(id:string)=>void;
  setBackupKey:(id:string,key?:string)=>void;
  setStudentAccount:(id:string,key?:string,home?:StudentHome)=>void;
};
const Context = createContext<ContextValue | null>(null);

export function ProgressProvider({children}:{children:ReactNode}) {
  const [state,setState] = useState(initial);
  const [ready,setReady] = useState(false);
  const [persisted,setPersisted] = useState(true);
  useEffect(() => {setState(loadState());setReady(true);},[]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(localKey,JSON.stringify(state)); setPersisted(true); } catch { setPersisted(false); }
  },[state,ready]);
  useEffect(() => {
    function sync(event: StorageEvent) { if (event.key === localKey) setState(loadState()); }
    window.addEventListener("storage",sync);
    return () => window.removeEventListener("storage",sync);
  },[]);
  const current = state.profiles.find(item => item.id === state.active) ?? state.profiles[0];
  const change: ContextValue["change"] = updater => setState(previous => ({
    ...previous,profiles:previous.profiles.map(item => item.id === current.id ? {...item,progress:updater(item.progress)} : item),
  }));
  const add: ContextValue["add"] = (progress,backupKey,studentKey) => {
    const id = crypto.randomUUID();
    setState(previous => previous.profiles.length >= 12 ? previous : {active:id,profiles:[...previous.profiles,{id,progress,backupKey,studentKey}]});
  };
  const switchTo = (id:string) => setState(previous => ({...previous,active:id}));
  const remove = (id:string) => setState(previous => {
    const profiles = previous.profiles.filter(item => item.id !== id);
    return profiles.length ? {profiles,active:previous.active === id ? profiles[0].id : previous.active} : initial;
  });
  const setBackupKey: ContextValue["setBackupKey"] = (id,key) => setState(previous => ({
    ...previous,profiles:previous.profiles.map(item => item.id === id ? {...item,backupKey:key} : item),
  }));
  const setStudentAccount: ContextValue["setStudentAccount"]=(id,key,home)=>setState(previous=>({
    ...previous,profiles:previous.profiles.map(item=>item.id!==id ? item : {
      ...item,studentKey:key,
      progress:home ? {...item.progress,alias:home.alias,read:home.read,attempts:{...item.progress.attempts,...home.attempts}} : item.progress,
    }),
  }));
  useEffect(()=>{
    if(!ready||!current.studentKey)return;
    let active=true;
    const id=current.id,key=current.studentKey;
    schoolApi<{result:StudentHome}>("student",{action:"student-home",key})
      .then(({result})=>{if(active)setStudentAccount(id,key,result);}).catch(()=>{});
    return()=>{active=false;};
  },[current.id,current.studentKey,ready]);
  return <Context.Provider value={{state,current,ready,persisted,change,add,switchTo,remove,setBackupKey,setStudentAccount}}>{children}</Context.Provider>;
}
export function useProgress() {
  const context = useContext(Context);
  if (!context) throw new Error("ProgressProvider is missing.");
  return context;
}
