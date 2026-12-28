import test from "node:test";
import assert from "node:assert/strict";
import {attendanceStats,dueLabel,weekly} from "../src/lib/student-week.ts";

const now="2026-12-27T19:30:00Z";
const zone="Asia/Kolkata";
test("local Monday counts as CW even on Sunday UTC and a changed day follows the schedule",()=>{
  const days=weekly({cw:1,rest:1,start:"08:00",end:"09:00",zone},now);
  assert.ok(days[0].cw&&!days[0].hw);
  assert.equal(days.slice(0,7).filter(d=>d.hw).length,6);
  const shifted=weekly({cw:3,rest:3,zone},now);
  assert.ok(shifted[0].hw && shifted[2].cw && !shifted[2].hw);
});
test("absence rate excludes cancellations, holidays, excused and unmarked sessions",()=>{
  assert.deepEqual(attendanceStats(["present","absent","cancelled","holiday","excused","scheduled"].map(status=>({status}))),
    {present:1,absent:1,scheduled:4,percent:"50%"});
  assert.equal(attendanceStats([]).percent,"Awaiting marks");
});
test("deadline uses academy date and never assumes submission",()=>{
  assert.equal(dueLabel("2026-12-28T05:00Z",null,now,zone),"Due today");
  assert.equal(dueLabel("2026-12-26",null,now,zone),"Overdue");
  assert.equal(dueLabel(null,null,now,zone),"No deadline");
  assert.equal(dueLabel(null,now,now,zone),"Completed");
});
