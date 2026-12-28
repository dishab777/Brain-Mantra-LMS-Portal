export type Pattern = {cw:number; rest:number; start:string|null; end:string|null; zone:string};

export function dayKey(date:string, zone:string) {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:zone}).format(new Date(date));
}

export function weekly(pattern:Pattern, now:string) {
  const today = dayKey(now,pattern.zone);
  const time = new Date(now).toLocaleTimeString("en-GB",{timeZone:pattern.zone,hourCycle:"h23"});
  return Array.from({length:8},(_,index)=>{
    const date = new Date(today+"T00:00:00Z");
    date.setUTCDate(date.getUTCDate()+index);
    const cw = date.getUTCDay()===pattern.cw;
    return {
      day:date.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"}),
      cw, hw:date.getUTCDay()!==pattern.rest,
      ended:!index && cw && !!pattern.end && time>=pattern.end,
      hours:pattern.start && pattern.end ? pattern.start.slice(0,5)+"–"+pattern.end.slice(0,5) : "Hours pending"
    };
  });
}

export function dueLabel(due:string|null, completed:string|null, now:string, zone:string){
  if(completed) return "Completed";
  if(!due) return "No deadline";
  if(Date.parse(due)<Date.parse(now)) return "Overdue";
  return dayKey(due,zone)===dayKey(now,zone) ? "Due today" : "Upcoming";
}

export function attendanceStats(rows:{status:string}[]){
  const count=(status:string)=>rows.filter(r=>r.status===status).length;
  const present=count("present"), absent=count("absent");
  return {present,absent,scheduled:present+absent+count("scheduled")+count("excused"),
    percent:present+absent ? Math.round(1000*present/(present+absent))/10+"%" : "Awaiting marks"};
}
