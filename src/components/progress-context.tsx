"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cabinetRole, cabinetStorage, routeRole, type CabinetRole } from "../lib/cabinet";
import { schoolApi } from "../lib/school-client";
import type { StudentHome } from "../lib/student";
import { newProgress, progressSchema, type Progress } from "../lib/progress";

type Profile = { id: string; progress: Progress; backupKey?: string; studentKey?: string };
type State = { active: string; profiles: Profile[] };
const initial: State = {active:"default", profiles:[{id:"default",progress:newProgress()}]};

function loadState(fallback: State): State {
  try {
    const raw = JSON.parse(localStorage.getItem(cabinetStorage.profiles) ?? "null") as State | null;
    if (!raw || !Array.isArray(raw.profiles) || raw.profiles.length < 1 || raw.profiles.length > 12) return fallback;
    const profiles = raw.profiles.filter(item => item && typeof item.id === "string" && progressSchema.safeParse(item.progress).success);
    if (!profiles.length) return fallback;
    return {active:profiles.some(item => item.id === raw.active) ? raw.active : profiles[0].id,profiles};
  } catch { return fallback; }
}
type ContextValue = {
  state:State; current:Profile; student:Profile; ready:boolean; persisted:boolean; role:CabinetRole; teacherKey:string;
  selectRole:(role:CabinetRole)=>void;
  saveTeacherKey:(key:string)=>void;
  change:(updater:(progress:Progress) => Progress)=>void;
  add:(progress:Progress,backupKey?:string,studentKey?:string)=>void;
  switchTo:(id:string)=>void;
  remove:(id:string)=>void;
  setBackupKey:(id:string,key?:string)=>void;
  setStudentAccount:(id:string,key?:string,home?:StudentHome)=>void;
};
const Context = createContext<ContextValue | null>(null);

export function ProgressProvider({children}:{children:ReactNode}) {
  const path = usePathname();
  const [state,setState] = useState(initial);
  const latestState = useRef(initial);
  const [tabStudent,setTabStudent] = useState("");
  const [selected,setSelected] = useState<CabinetRole>();
  const [teacherKey,setTeacherKey] = useState("");
  const [preview,setPreview] = useState(()=>newProgress("Преподаватель"));
  const [ready,setReady] = useState(false);
  const [persisted,setPersisted] = useState(true);
  useEffect(() => {
    function reloadProfiles() {
      latestState.current = loadState(initial);
      setState(latestState.current);
    }
    function reloadTeacher() {
      try { setTeacherKey(localStorage.getItem(cabinetStorage.teacher) ?? ""); } catch { /* in-memory login */ }
    }
    reloadProfiles();
    reloadTeacher();
    try {
      const role = sessionStorage.getItem(cabinetStorage.tabRole);
      if (role === "teacher" || role === "student") setSelected(role);
      const remembered = sessionStorage.getItem(cabinetStorage.tabStudent) ?? latestState.current.active;
      setTabStudent(remembered);
      sessionStorage.setItem(cabinetStorage.tabStudent,remembered);
    } catch { /* private browsing */ }
    setReady(true);
    function sync(event: StorageEvent) {
      if (event.storageArea !== localStorage) return;
      if (!event.key || event.key === cabinetStorage.profiles) reloadProfiles();
      if (!event.key || event.key === cabinetStorage.teacher) reloadTeacher();
    }
    window.addEventListener("storage",sync);
    return () => window.removeEventListener("storage",sync);
  },[]);
  const selectRole = useCallback((role:CabinetRole) => {
    setSelected(role);
    try { sessionStorage.setItem(cabinetStorage.tabRole,role); } catch { /* keep the choice in memory */ }
  },[]);
  const forcedRole = routeRole(path);
  const role = cabinetRole(path,selected,!!teacherKey);
  useEffect(() => { if (ready && forcedRole) selectRole(forcedRole); },[ready,forcedRole,selectRole]);
  function saveTeacherKey(key:string) {
    setTeacherKey(key);
    setPreview(newProgress("Преподаватель"));
    try {
      if (key) localStorage.setItem(cabinetStorage.teacher,key);
      else localStorage.removeItem(cabinetStorage.teacher);
    } catch { setPersisted(false); }
  }
  const student = state.profiles.find(item=>item.id===tabStudent) ?? state.profiles.find(item=>item.id===state.active) ?? state.profiles[0];
  const current:Profile = role==="teacher" ? {id:"teacher-preview",progress:preview} : student;

  // Read the latest device copy before a local edit. Storage notifications only read it.
  const update = useCallback((mutate:(previous:State)=>State) => {
    const next = mutate(loadState(latestState.current));
    latestState.current = next;
    setState(next);
    try {localStorage.setItem(cabinetStorage.profiles,JSON.stringify(next));setPersisted(true);}
    catch {setPersisted(false);}
  },[]);
  function rememberStudent(id:string) {
    setTabStudent(id);
    try {sessionStorage.setItem(cabinetStorage.tabStudent,id);} catch { /* keep the choice in memory */ }
  }
  const change: ContextValue["change"] = updater => {
    if (!ready) return;
    if (role==="teacher") {setPreview(updater);return;}
    update(previous => ({...previous,profiles:previous.profiles.map(item => item.id===student.id ? {...item,progress:updater(item.progress)} : item)}));
  };
  const add: ContextValue["add"] = (progress,backupKey,studentKey) => {
    const id = crypto.randomUUID();
    update(previous => previous.profiles.length >= 12 ? previous : {active:id,profiles:[...previous.profiles,{id,progress,backupKey,studentKey}]});
    if (latestState.current.active===id) rememberStudent(id);
  };
  const switchTo = (id:string) => {
    update(previous => previous.profiles.some(item=>item.id===id) ? {...previous,active:id} : previous);
    rememberStudent(id);
  };
  const remove = (id:string) => update(previous => {
    const profiles = previous.profiles.filter(item => item.id !== id);
    return profiles.length ? {profiles,active:previous.active === id ? profiles[0].id : previous.active} : initial;
  });
  const setBackupKey: ContextValue["setBackupKey"] = (id,key) => update(previous => ({
    ...previous,profiles:previous.profiles.map(item => item.id === id ? {...item,backupKey:key} : item),
  }));
  const setStudentAccount: ContextValue["setStudentAccount"] = useCallback((id,key,home) => update(previous=>({
    ...previous,profiles:previous.profiles.map(item=>item.id!==id || (home && item.studentKey!==key) ? item : {
      ...item,studentKey:key,
      progress:home ? {...item.progress,alias:home.alias,read:home.read,attempts:{...item.progress.attempts,...home.attempts}} : item.progress,
    }),
  })),[update]);
  useEffect(()=>{
    if(!ready||!current.studentKey)return;
    let active=true;
    const id=current.id,key=current.studentKey;
    schoolApi<{result:StudentHome}>("student",{action:"student-home",key})
      .then(({result})=>{if(active)setStudentAccount(id,key,result);}).catch(()=>{});
    return()=>{active=false;};
  },[current.id,current.studentKey,ready,setStudentAccount]);
  return <Context.Provider value={{state,current,student,ready,persisted,role,teacherKey,selectRole,saveTeacherKey,change,add,switchTo,remove,setBackupKey,setStudentAccount}}>{children}</Context.Provider>;
}
export function useProgress() {
  const context = useContext(Context);
  if (!context) throw new Error("ProgressProvider is missing.");
  return context;
}
