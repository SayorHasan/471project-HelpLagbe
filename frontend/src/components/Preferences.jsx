import { useState } from "react";
import { Link } from "react-router-dom";
import { Moon, Sun, BookOpen } from "lucide-react";
import { T } from "../Language";

const key = "helplagbe-theme";
function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
applyTheme(localStorage.getItem(key)==="dark");

export function ThemeToggle() {
  const [dark,setDark] = useState(()=>document.documentElement.dataset.theme==="dark");
  const Icon = dark ? Sun : Moon;
  return <button type="button" className="theme-toggle" aria-pressed={dark}
    title="Dark mode" aria-label="Dark mode" onClick={()=>{
      applyTheme(!dark);
      localStorage.setItem(key,dark ? "light" : "dark");
      setDark(!dark);
    }}><Icon size={18}/></button>;
}

const guides = {
  customer:[
    ["Find Professionals","Compare local profiles, prices and service packages.","/professionals"],
    ["Create Request","Pin your address, set a budget and choose one or more visits.","/customer/requests/new"],
    ["My Requests","Compare quotes and accept the right offer for each visit.","/customer/requests"],
    ["My Bookings","Follow progress and share the completion code only after checking the work.","/customer/bookings"],
  ],
  provider:[
    ["My Profile","Add your skills, service areas, rates and packages.","/provider/profile"],
    ["My Schedule","Set your working hours, holidays and travel limits.","/provider/schedule"],
    ["Find Requests","Review job details and send a price and scope.","/provider/requests"],
    ["Earnings","Track payments and request withdrawals.","/provider/earnings"],
  ],
};

export function WorkspaceGuide({user,menu}) {
  const storage = "hl-guide-"+user.role+"-"+(user.id || user._id);
  const steps = guides[user.role] || [
    ["Live Operations","Monitor open jobs and connected providers.","/admin/live"],
    ["Needs Attention","Review queues that need action.","/admin/attention"],
    ["Dispute Center","Compare statements and review booking evidence.","/admin/disputes"],
    ["Business Reports","Export activity for the selected period.","/admin/reports"],
  ].filter(([, ,path])=>menu.some(item=>item.path===path));
  const [step,setStep] = useState(()=>Number(localStorage.getItem(storage)) || 0);
  const go = n=>{ localStorage.setItem(storage,String(n)); setStep(n); };
  if (!steps.length) return null;
  if (!steps[step]) return <button className="guide-open" onClick={()=>go(0)}><BookOpen size={16}/><T>Workspace guide</T></button>;
  const [title,copy,path] = steps[step];
  return <section className="feature-box workspace-guide" aria-live="polite">
    <strong><T>Workspace guide</T> · {step+1} / {steps.length}</strong>
    <progress max={steps.length} value={step+1} aria-label="Guide progress"/>
    <Link to={path}><T>{title}</T> →</Link>
    <p><T>{copy}</T></p>
    <div>
      {step>0 && <button onClick={()=>go(step-1)}><T>Back</T></button>}
      <button onClick={()=>go(step+1)}><T>{step===steps.length-1?"Finish":"Next"}</T></button>
      <button onClick={()=>go(-1)}><T>Dismiss</T></button>
    </div>
  </section>;
}
