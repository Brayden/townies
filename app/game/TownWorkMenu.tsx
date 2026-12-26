'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Check,ChevronDown,ClipboardList,Newspaper,Brush,Trees,Flower2,Package,Truck,Droplets,Scissors,Leaf} from 'lucide-react';
import {Popover,PopoverTrigger,PopoverContent,PopoverTitle,PopoverDescription} from '@/components/ui/popover';
import {townWorkCatalog,townWorkProgress} from './townWork';
import type {TownState} from './data';
const icons:Record<string,typeof Leaf>={paper:Newspaper,clean:Brush,mow:Trees,garden:Flower2,deliver:Package,sweep:Truck,wash:Droplets,trim:Scissors,rake:Leaf};
export default function TownWorkMenu({data,onStart,disabled=false}:{data:TownState;onStart:(job:string)=>void;disabled?:boolean}){
 const list=useRef<HTMLUListElement>(null);
 const [open,setOpen]=useState(false),[now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const update=()=>{if(!document.hidden)setNow(Date.now())};const timer=setInterval(update,1000);document.addEventListener('visibilitychange',update);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}},[]);
 // Geometry only changes when the town plan changes, not on movement updates.
 const planKey=JSON.stringify(data.planning);
 const catalog=useMemo(()=>townWorkCatalog(data.planning),[planKey]);
 const progress=useMemo(()=>townWorkProgress(data,catalog,now),[catalog,data.town.id,data.worldWork,data.grassHistory,data.lawnCuts,now]);
 const {jobsRemaining,remaining}=progress;
 const label=jobsRemaining?`Town work · ${jobsRemaining} ${jobsRemaining===1?'job needs':'jobs need'} help`:'All jobs complete';
 const status=remaining?`${remaining.toLocaleString()} ${remaining===1?'task':'tasks'} left`:label;
 return <Popover open={open} onOpenChange={setOpen}>
  {/* Keep Space on the button instead of throwing a paper during a shift. */}
  <PopoverTrigger className="town-work-trigger" aria-label={remaining?`${label}. ${status}. View job checklist.`:`Town work checklist: ${label}`} onKeyDown={e=>{if(e.key===' ')e.stopPropagation()}}>
   <ClipboardList size={15}/><span>{label}</span><ChevronDown size={13}/>
  </PopoverTrigger>
  <PopoverContent align="start" sideOffset={8} className="town-work-menu" initialFocus={disabled||!jobsRemaining?list:undefined} onKeyDown={e=>e.stopPropagation()}>
   <div className="town-work-heading"><PopoverTitle>Pitch in around town</PopoverTitle><strong aria-live="polite" aria-atomic="true">{status}</strong></div>
   <PopoverDescription className="town-work-description">{remaining?'Shared progress from everyone in your town. Choose a job to lend a hand.':'Every available job is complete. Thanks for looking after your town!'}</PopoverDescription>
   <ul className="town-work-list" aria-label="Job progress" ref={list} tabIndex={-1}>
    {progress.jobs.map(job=>{
     const Icon=icons[job.id],done=job.remaining===0,unavailable=disabled||done;
     const count=`${job.completed.toLocaleString()} of ${job.total.toLocaleString()} ${job.unit} complete`;
     const left=done?'All done':`${job.remaining.toLocaleString()} left`;
     // Another player can finish a job while its button has focus.
     return <li key={job.id}><button className="town-work-job" disabled={unavailable}
      onBlur={e=>{if(e.currentTarget.disabled&&!e.relatedTarget)list.current?.focus()}}
      onClick={()=>{setOpen(false);onStart(job.id)}}
      aria-label={`${job.name}: ${count}. ${left}${unavailable?'':'. Start job.'}`}>
      <span className={`town-work-icon ${done?'is-complete':''}`}>{done?<Check size={18}/>:<Icon size={18}/>}</span>
      <span className="town-work-details">
       <span className="town-work-title"><strong>{job.name}</strong><span>{left}</span></span>
       <span className="town-work-progress" role="progressbar" aria-label={job.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={job.percent} aria-valuetext={count}><span style={{width:`${job.percent}%`}}/></span>
       <small>{job.completed.toLocaleString()} / {job.total.toLocaleString()} {job.unit}</small>
      </span>
     </button></li>
    })}
   </ul>
   <p className="town-work-footnote">Jobs return 24 hours after completion. Parcel routes refresh daily at midnight UTC.</p>
  </PopoverContent>
 </Popover>;
}
