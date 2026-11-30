import { dateFromWorkingIndex, formatIsoDate, parseIsoDate, workingDayIndex } from "./calendar";
import { hasCycle, runCpm } from "./cpm";
import { calculateWorkingDays, setupHours, setupWeather } from "./duration";
import { normalizeSetup, siteStartDate } from "./seed";
import { validateProgramme } from "./validate";
import type { ConstructionProgramme, ProgrammeActivity } from "./types";
import { leafDescendants } from "./wbs";

export function applySchedule(programme: ConstructionProgramme): ConstructionProgramme {
  const setup = normalizeSetup(programme.setup);
  programme = { ...programme, setup };
  const start = parseIsoDate(setup.commencementDate.value) ?? parseIsoDate(siteStartDate(setup));
  const siteIso = siteStartDate(setup);
  const siteDay = parseIsoDate(siteIso);
  const siteIndex = start && siteDay ? workingDayIndex(start, siteDay, setup) : 0;
  const prepared = programme.activities.map((activity) => prepareDuration(activity, programme));
  const constrained = prepared.map((activity) => {
    let startConstraint = activity.startConstraint;
    if (siteIso && siteDay) {
      const imposed = parseIsoDate(startConstraint);
      if (!imposed && activity.activityKey === "milestone-start") startConstraint = siteIso;
      else if (imposed && imposed < siteDay) startConstraint = siteIso;
    }
    let es = siteIndex;
    if (startConstraint && start) {
      const day = parseIsoDate(startConstraint);
      if (day) es = Math.max(siteIndex, workingDayIndex(start, day, setup));
    }
    return { ...activity, startConstraint, es };
  });
  const timed = hasCycle(constrained) ? constrained.map(clearCpm) : runCpm(constrained);
  const dated = timed.map((activity) => assignDates(activity, start, { ...programme, setup }));
  const withSummaries = rollupSummaries(dated);
  const plannedCompletion = completionOf(withSummaries);
  const next: ConstructionProgramme = {
    ...programme,
    generatedAt: new Date().toISOString(),
    activities: withSummaries,
    plannedCompletion,
    contractCompletion: programme.setup.completionDate.value || null,
    criticalPath: withSummaries.filter((a) => a.critical && a.kind !== "summary").map((a) => a.id),
    warnings: [],
  };
  next.warnings = validateProgramme(next);
  return next;
}

function prepareDuration(activity: ProgrammeActivity, programme: ConstructionProgramme): ProgrammeActivity {
  if (activity.kind === "summary") return activity;
  if (activity.kind === "milestone") {
    return { ...activity, durationWorkingDays: 0, durationFormula: "Milestone", blockedReason: null };
  }
  if (activity.approval === "approved" && !activity.durationManual) return activity;
  const calc = calculateWorkingDays({
    quantity: activity.quantity,
    ratePerDay: activity.ratePerDay,
    teams: activity.teams,
    hoursPerDay: setupHours(programme.setup),
    weatherAllowancePct: setupWeather(programme.setup),
    durationManual: activity.durationManual,
    durationWorkingDays: activity.durationWorkingDays,
  });
  if (activity.approval === "approved") return activity;
  return {
    ...activity,
    durationWorkingDays: calc.days,
    durationFormula: calc.formula,
    blockedReason: calc.blockedReason,
  };
}

function assignDates(activity: ProgrammeActivity, start: Date | null, programme: ConstructionProgramme): ProgrammeActivity {
  if (!start || activity.es == null || activity.ef == null) {
    return { ...activity, plannedStart: null, plannedFinish: null };
  }
  const plannedStart = formatIsoDate(dateFromWorkingIndex(start, Math.floor(activity.es), programme.setup));
  const finishIndex = activity.kind === "milestone" || (activity.durationWorkingDays ?? 0) <= 0
    ? Math.floor(activity.es)
    : Math.max(Math.floor(activity.es), Math.ceil(activity.ef) - 1);
  const plannedFinish = formatIsoDate(dateFromWorkingIndex(start, finishIndex, programme.setup));
  return { ...activity, plannedStart, plannedFinish };
}

function rollupSummaries(activities: ProgrammeActivity[]): ProgrammeActivity[] {
  return activities.map((activity) => {
    if (activity.kind !== "summary") return activity;
    const kids = leafDescendants(activities, activity.id);
    if (!kids.length) return activity;
    const starts = kids.map((k) => k.plannedStart).filter(Boolean) as string[];
    const finishes = kids.map((k) => k.plannedFinish).filter(Boolean) as string[];
    const elapsed = activity.es != null && activity.ef != null ? round(activity.ef - activity.es) : null;
    return {
      ...activity,
      plannedStart: starts.sort()[0] ?? null,
      plannedFinish: finishes.sort().at(-1) ?? null,
      durationWorkingDays: elapsed,
      durationFormula: "Elapsed working days from first child start to last child finish.",
    };
  });
}

function completionOf(activities: ProgrammeActivity[]): string | null {
  const mile = activities.find((a) => a.activityKey === "milestone-finish");
  if (mile?.plannedFinish) return mile.plannedFinish;
  const dates = activities.map((a) => a.plannedFinish).filter(Boolean) as string[];
  return dates.sort().at(-1) ?? null;
}

function clearCpm(activity: ProgrammeActivity): ProgrammeActivity {
  return { ...activity, es: null, ef: null, ls: null, lf: null, totalFloat: null, freeFloat: null, critical: false };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
