"use client";

import { useState } from "react";
import PageLoading from "@/shared/components/states/PageLoading";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { inboxService, slaService, SLABusinessCalendar, SLAPolicy } from "@/features/support/api/inbox.service";

const inputClass = "h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground/90 outline-none focus:border-brand-500 dark:border-border dark:bg-card dark:text-foreground/90";
const panelClass = "rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-border dark:bg-card";
const dayOptions = [{value:1,label:"Mon"},{value:2,label:"Tue"},{value:3,label:"Wed"},{value:4,label:"Thu"},{value:5,label:"Fri"},{value:6,label:"Sat"},{value:7,label:"Sun"}];

export default function SLASettingsPage() {
  const queryClient = useQueryClient();
  const configQuery = useQuery({ queryKey: ["support-sla-configuration"], queryFn: slaService.getConfiguration });
  const dashboardQuery = useQuery({ queryKey: ["support-sla-dashboard"], queryFn: slaService.getDashboard, refetchInterval: 60_000 });
  const teamsQuery = useQuery({ queryKey: ["support-teams"], queryFn: inboxService.getTeams });
  const [calendar, setCalendar] = useState<SLABusinessCalendar | null>(null);
  const [policy, setPolicy] = useState<SLAPolicy | null>(null);
  const [teamCalendar, setTeamCalendar] = useState<Record<string,string>>({});
  const [holiday, setHoliday] = useState({ calendar_id:"", holiday_date:"", name:"", is_working_day:false });
  const [notice, setNotice] = useState("");
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey:["support-sla-configuration"] }); };
  const calendarMutation = useMutation({ mutationFn: () => {
    if (!calendar) throw new Error("Select a calendar.");
    return slaService.saveCalendar({ code:calendar.code,name:calendar.name,timezone:calendar.timezone,workdays:calendar.workdays,opens_at:calendar.opens_at,closes_at:calendar.closes_at });
  }, onSuccess: async () => { setNotice("Business calendar saved."); await refresh(); }, onError:(e)=>setNotice((e as Error).message) });
  const policyMutation = useMutation({ mutationFn: () => {
    if (!policy) throw new Error("Select a policy.");
    return slaService.savePolicy({ name:policy.name,priority:policy.priority,first_response_minutes:policy.first_response_minutes,resolution_minutes:policy.resolution_minutes,warning_percent:policy.warning_percent,is_active:policy.is_active });
  }, onSuccess:async()=>{setNotice("SLA policy saved.");await refresh();},onError:(e)=>setNotice((e as Error).message) });
  const teamMutation = useMutation({ mutationFn:({teamId,calendarId}:{teamId:string;calendarId:string})=>slaService.assignTeamCalendar(teamId,calendarId),onSuccess:async()=>{setNotice("Team calendar updated.");await refresh();},onError:(e)=>setNotice((e as Error).message) });
  const holidayMutation = useMutation({ mutationFn:()=>slaService.saveHoliday(holiday),onSuccess:async()=>{setNotice("Holiday exception saved.");setHoliday({calendar_id:holiday.calendar_id,holiday_date:"",name:"",is_working_day:false});await refresh();},onError:(e)=>setNotice((e as Error).message) });
  const config = configQuery.data;
  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <header><h1 className="mt-2 text-2xl font-semibold text-foreground dark:text-foreground">Smart SLA settings</h1><p className="mt-2 text-sm text-gray-500">Configure business hours, regional calendars, holidays and response targets. SLA clocks accrue only during each team&apos;s working hours.</p></header>
      {notice && <p role="status" className="rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-200">{notice}</p>}
      {configQuery.isPending && <PageLoading title="Smart SLA Settings" description="Loading business calendars, policies and SLA metrics" variant="sla" />}
      {configQuery.isError && <p role="alert" className="text-sm text-red-600">Unable to load SLA settings: {(configQuery.error as Error).message}</p>}
      {dashboardQuery.data && <section className={panelClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-base font-semibold text-foreground dark:text-foreground">SLA performance overview</h2><p className="mt-1 text-xs text-gray-500">Live operational snapshot. Metrics refresh every minute.</p></div>
          {dashboardQuery.isFetching && <span className="text-[10px] text-gray-400">Refreshing…</span>}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Active tickets", dashboardQuery.data.total_active],
            ["Breached tickets", dashboardQuery.data.breached_tickets],
            ["At-risk tickets", dashboardQuery.data.at_risk_tickets],
            ["Resolved tickets", dashboardQuery.data.resolved_tickets],
          ].map(([label,value])=><div key={label} className="rounded-xl border border-border p-4 dark:border-border"><p className="text-xs text-gray-500">{label}</p><p className="mt-2 text-2xl font-semibold text-foreground dark:text-foreground">{value}</p></div>)}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Avg. first response", dashboardQuery.data.average_first_response_minutes === null ? "—" : `${dashboardQuery.data.average_first_response_minutes} min`],
            ["Avg. resolution", dashboardQuery.data.average_resolution_minutes === null ? "—" : `${dashboardQuery.data.average_resolution_minutes} min`],
            ["First response compliance", dashboardQuery.data.first_response_compliance_percent === null ? "—" : `${dashboardQuery.data.first_response_compliance_percent}%`],
            ["Resolution compliance", dashboardQuery.data.resolution_compliance_percent === null ? "—" : `${dashboardQuery.data.resolution_compliance_percent}%`],
          ].map(([label,value])=><div key={label} className="rounded-xl bg-muted p-4 dark:bg-muted/60"><p className="text-xs text-gray-500">{label}</p><p className="mt-2 text-lg font-semibold text-foreground dark:text-foreground">{value}</p></div>)}
        </div>
      </section>}
      {dashboardQuery.data?.team_performance?.length ? <section className={panelClass}>
        <h2 className="text-base font-semibold text-foreground dark:text-foreground">Team SLA performance</h2>
        <p className="mt-1 text-xs text-gray-500">Active workload, risk and completed-ticket compliance by team.</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-xs">
          <thead className="text-gray-500"><tr><th className="pb-2 pr-3 font-medium">Team</th><th className="pb-2 pr-3 font-medium">Active</th><th className="pb-2 pr-3 font-medium">At risk</th><th className="pb-2 pr-3 font-medium">Breached</th><th className="pb-2 pr-3 font-medium">First response</th><th className="pb-2 font-medium">Resolution</th></tr></thead>
          <tbody>{dashboardQuery.data.team_performance.map((team,index)=><tr key={team.team_id ?? `unassigned-${index}`} className="border-t border-gray-100 text-foreground/90 dark:border-border dark:text-muted-foreground"><td className="py-3 pr-3 font-medium">{team.team_name ?? "Unassigned"}</td><td className="py-3 pr-3">{team.active_tickets}</td><td className="py-3 pr-3">{team.at_risk_tickets}</td><td className="py-3 pr-3">{team.breached_tickets}</td><td className="py-3 pr-3">{team.first_response_compliance_percent === null ? "—" : `${team.first_response_compliance_percent}%`}</td><td className="py-3">{team.resolution_compliance_percent === null ? "—" : `${team.resolution_compliance_percent}%`}</td></tr>)}</tbody>
        </table></div>
      </section> : null}
      {dashboardQuery.isError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">SLA performance metrics are currently unavailable.</p>}
      {config && <>
        <section className={panelClass}>
          <h2 className="text-base font-semibold text-foreground dark:text-foreground">Business calendars</h2><button type="button" onClick={()=>setCalendar({id:"",code:`custom-${crypto.randomUUID().slice(0,8)}`,name:"New business calendar",timezone:"Europe/Berlin",workdays:[1,2,3,4,5],opens_at:"09:00:00",closes_at:"17:00:00"})} className="rounded-xl border border-brand-200 px-3 py-2 text-xs font-medium text-brand-700 dark:border-brand-500/30 dark:text-brand-300">Add calendar</button>
          <p className="mt-1 text-xs text-gray-500">Default calendars are Europe/Berlin and America/New_York. Custom IANA time zones are supported.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {config.calendars.map((item)=> <button key={item.id} type="button" onClick={()=>setCalendar({...item})} className={`rounded-xl border p-3 text-left ${calendar?.id===item.id?"border-brand-500 bg-brand-50 dark:bg-brand-500/10":"border-border dark:border-border"}`}><p className="text-sm font-semibold text-foreground dark:text-foreground">{item.name}</p><p className="mt-1 text-xs text-gray-500">{item.timezone} · {item.opens_at.slice(0,5)}–{item.closes_at.slice(0,5)}</p></button>)}
          </div>
          {calendar && <div className="mt-5 space-y-4 rounded-xl bg-muted p-4 dark:bg-muted/60">
            <div className="grid gap-3 md:grid-cols-2"><label className="text-xs text-gray-500">Calendar name<input className={inputClass+" mt-1"} value={calendar.name} onChange={e=>setCalendar({...calendar,name:e.target.value})}/></label><label className="text-xs text-gray-500">Calendar code<input className={inputClass+" mt-1"} value={calendar.code} disabled={Boolean(calendar.id)} onChange={e=>setCalendar({...calendar,code:e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g,"-")})}/></label><label className="text-xs text-gray-500">IANA timezone<input className={inputClass+" mt-1"} value={calendar.timezone} onChange={e=>setCalendar({...calendar,timezone:e.target.value})}/></label><label className="text-xs text-gray-500">Opens at<input type="time" className={inputClass+" mt-1"} value={calendar.opens_at.slice(0,5)} onChange={e=>setCalendar({...calendar,opens_at:e.target.value})}/></label><label className="text-xs text-gray-500">Closes at<input type="time" className={inputClass+" mt-1"} value={calendar.closes_at.slice(0,5)} onChange={e=>setCalendar({...calendar,closes_at:e.target.value})}/></label></div>
            <div><p className="mb-2 text-xs font-medium text-muted-foreground dark:text-muted-foreground">Working days</p><div className="flex flex-wrap gap-2">{dayOptions.map(day=><label key={day.value} className="flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-xs dark:border-border"><input type="checkbox" checked={calendar.workdays.includes(day.value)} onChange={e=>setCalendar({...calendar,workdays:e.target.checked?[...calendar.workdays,day.value].sort() : calendar.workdays.filter(d=>d!==day.value)})}/>{day.label}</label>)}</div></div>
            <button type="button" onClick={()=>calendarMutation.mutate()} disabled={calendarMutation.isPending} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{calendarMutation.isPending?"Saving…":calendar.id?"Save calendar":"Create calendar"}</button>
          </div>}
        </section>
        <section className={panelClass}>
          <h2 className="text-base font-semibold text-foreground dark:text-foreground">Team calendar assignment</h2><p className="mt-1 text-xs text-gray-500">Each team uses its selected calendar. Teams without a selection use the Europe default.</p>
          <div className="mt-4 space-y-3">{(teamsQuery.data?.items??[]).map(team=><div key={team.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-border"><span className="text-sm font-medium text-gray-800 dark:text-foreground/90">{team.name}</span><div className="flex gap-2"><select aria-label={`Calendar for ${team.name}`} className={inputClass+" min-w-48"} value={teamCalendar[team.id]??config.team_calendars.find(x=>x.team_id===team.id)?.calendar_id??""} onChange={e=>setTeamCalendar({...teamCalendar,[team.id]:e.target.value})}><option value="">Europe default</option>{config.calendars.map(cal=><option key={cal.id} value={cal.id}>{cal.name}</option>)}</select><button type="button" disabled={!teamCalendar[team.id]||teamMutation.isPending} onClick={()=>teamMutation.mutate({teamId:team.id,calendarId:teamCalendar[team.id]})} className="rounded-xl border border-border px-3 text-xs font-medium text-foreground/90 disabled:opacity-40 dark:border-border dark:text-foreground/90">Apply</button></div></div>)}</div>
        </section>
        <section className={panelClass}>
          <h2 className="text-base font-semibold text-foreground dark:text-foreground">SLA policies by priority</h2><p className="mt-1 text-xs text-gray-500">Targets are business minutes, not elapsed wall-clock minutes.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">{config.policies.map(item=><button type="button" key={item.id} onClick={()=>setPolicy({...item})} className={`rounded-xl border p-3 text-left ${policy?.id===item.id?"border-brand-500 bg-brand-50 dark:bg-brand-500/10":"border-border dark:border-border"}`}><div className="flex items-center justify-between"><span className="text-sm font-semibold capitalize text-foreground dark:text-foreground">{item.priority}</span><span className="text-[10px] text-gray-500">{item.is_active?"Active":"Inactive"}</span></div><p className="mt-2 text-xs text-gray-500">First response: {item.first_response_minutes} min · Resolution: {item.resolution_minutes} min</p></button>)}</div>
          {policy && <div className="mt-5 grid gap-3 rounded-xl bg-muted p-4 md:grid-cols-2 dark:bg-muted/60"><label className="text-xs text-gray-500">Policy name<input className={inputClass+" mt-1"} value={policy.name} onChange={e=>setPolicy({...policy,name:e.target.value})}/></label><label className="text-xs text-gray-500">Priority<input className={inputClass+" mt-1"} value={policy.priority} disabled/></label><label className="text-xs text-gray-500">First response (minutes)<input type="number" min="1" max="100800" className={inputClass+" mt-1"} value={policy.first_response_minutes} onChange={e=>setPolicy({...policy,first_response_minutes:Number(e.target.value)})}/></label><label className="text-xs text-gray-500">Resolution (minutes)<input type="number" min="1" max="100800" className={inputClass+" mt-1"} value={policy.resolution_minutes} onChange={e=>setPolicy({...policy,resolution_minutes:Number(e.target.value)})}/></label><label className="text-xs text-gray-500">Warning threshold (%)<input type="number" min="1" max="99" className={inputClass+" mt-1"} value={policy.warning_percent} onChange={e=>setPolicy({...policy,warning_percent:Number(e.target.value)})}/></label><label className="flex items-center gap-2 text-xs text-muted-foreground dark:text-muted-foreground"><input type="checkbox" checked={policy.is_active} onChange={e=>setPolicy({...policy,is_active:e.target.checked})}/>Policy active</label><button type="button" onClick={()=>policyMutation.mutate()} disabled={policyMutation.isPending} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 md:col-span-2">{policyMutation.isPending?"Saving…":"Save SLA policy"}</button></div>}
        </section>
        <section className={panelClass}>
          <h2 className="text-base font-semibold text-foreground dark:text-foreground">Holiday exceptions</h2><p className="mt-1 text-xs text-gray-500">Review and edit calendar-specific public holidays or explicitly mark a normally closed date as a working day.</p>
          {config.holidays.length > 0 && <div className="mt-4 space-y-2">{config.holidays.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 dark:border-border"><div><p className="text-sm font-medium text-gray-800 dark:text-foreground/90">{item.name}</p><p className="mt-1 text-xs text-gray-500">{item.holiday_date} · {config.calendars.find(cal=>cal.id===item.calendar_id)?.name ?? "Calendar"} · {item.is_working_day ? "Working day override" : "Non-working holiday"}</p></div><button type="button" onClick={()=>setHoliday({calendar_id:item.calendar_id,holiday_date:item.holiday_date,name:item.name,is_working_day:item.is_working_day})} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground/90 dark:border-border dark:text-foreground/90">Edit</button></div>)}</div>}
          <div className="mt-4 grid gap-3 md:grid-cols-4"><select className={inputClass} value={holiday.calendar_id} onChange={e=>setHoliday({...holiday,calendar_id:e.target.value})}><option value="">Select calendar</option>{config.calendars.map(cal=><option key={cal.id} value={cal.id}>{cal.name}</option>)}</select><input type="date" className={inputClass} value={holiday.holiday_date} onChange={e=>setHoliday({...holiday,holiday_date:e.target.value})}/><input className={inputClass} placeholder="Holiday name" value={holiday.name} onChange={e=>setHoliday({...holiday,name:e.target.value})}/><label className="flex items-center gap-2 text-xs text-muted-foreground dark:text-muted-foreground"><input type="checkbox" checked={holiday.is_working_day} onChange={e=>setHoliday({...holiday,is_working_day:e.target.checked})}/>Working day override</label></div>
          <button type="button" onClick={()=>holidayMutation.mutate()} disabled={!holiday.calendar_id||!holiday.holiday_date||!holiday.name.trim()||holidayMutation.isPending} className="mt-3 rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground/90 disabled:opacity-40 dark:border-border dark:text-foreground/90">{holidayMutation.isPending?"Saving…":"Save holiday exception"}</button>
        </section>
      </>}
    </main>
  );
}
