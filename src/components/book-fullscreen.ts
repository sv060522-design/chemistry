"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Keep the same PDF and viewport mounted, including in browsers that only
// support native fullscreen for video or deny it in embedded webviews.
export function useBookFullscreen(){
  const [expanded,setExpanded]=useState(false);
  const display=useRef<HTMLDivElement>(null);
  const opener=useRef<HTMLButtonElement>(null);
  const closer=useRef<HTMLButtonElement>(null);
  const active=useRef(false);

  function open(){
    const node=display.current;
    if(!node||active.current)return;
    // Reserve its original space while the reader is out of the document flow.
    node.parentElement!.style.height=node.getBoundingClientRect().height+"px";
    active.current=true;
    setExpanded(true);
    // Must run in the click's user activation, not an effect.
    if(node.requestFullscreen&&document.fullscreenEnabled!==false){
      try{
        void node.requestFullscreen().then(()=>{
          if(!active.current&&document.fullscreenElement===node)void document.exitFullscreen().catch(()=>{});
        }).catch(()=>{/* The fixed, full-viewport mode is already active. */});
      }catch{/* Older webviews may throw synchronously. */}
    }
  }
  function close(){
    if(!active.current)return;
    if(document.fullscreenElement&&document.fullscreenElement===display.current){
      // A native fullscreen element keeps the rest of the page inert until
      // the browser has actually exited. Restore focus on fullscreenchange.
      void document.exitFullscreen().catch(()=>{
        if(!document.fullscreenElement)close();
      });
      return;
    }
    active.current=false;
    setExpanded(false);
  }

  useLayoutEffect(()=>{
    const node=display.current;
    if(!expanded||!node)return;
    const trigger=opener.current;
    const stage=node.parentElement!;
    const root=document.documentElement;
    const overflow=root.style.overflow;
    const scroll={left:window.scrollX,top:window.scrollY,behavior:"instant" as const};
    root.style.overflow="hidden";
    // Also isolate focus in the CSS fallback. Restore only what we changed.
    const muted:HTMLElement[]=[];
    for(let ancestor:HTMLElement|null=node;ancestor&&ancestor!==document.body;ancestor=ancestor.parentElement){
      for(const sibling of Array.from(ancestor.parentElement?.children??[])){
        if(sibling instanceof HTMLElement&&sibling!==ancestor&&!sibling.inert){
          sibling.inert=true;
          muted.push(sibling);
        }
      }
    }
    closer.current?.focus({preventScroll:true});
    function nativeChange(){
      // Handles browser Escape, Android Back and leaving fullscreen externally.
      if(document.fullscreenElement!==node)close();
    }
    function keydown(event:KeyboardEvent){
      if(event.key==="Escape"){
        event.preventDefault();
        event.stopPropagation();
        close();
      }else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){
        // Do not open the site's search dialog behind the reader.
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener("fullscreenchange",nativeChange);
    document.addEventListener("keydown",keydown,true);
    return ()=>{
      document.removeEventListener("fullscreenchange",nativeChange);
      document.removeEventListener("keydown",keydown,true);
      for(const sibling of muted)sibling.inert=false;
      stage.style.removeProperty("height");
      root.style.overflow=overflow;
      requestAnimationFrame(()=>{
        if(!trigger?.isConnected||active.current)return;
        trigger.focus({preventScroll:true});
        window.scrollTo(scroll);
      });
    };
  },[expanded]);
  return {expanded,display,opener,closer,open,close};
}
