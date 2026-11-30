"use client";

import { addLink, removeLink, replacePredecessor, replaceSuccessor, successorsOf, updateLink } from "@/modules/programme/links";
import type { LinkType, ProgrammeActivity } from "@/modules/programme/types";

const TYPES: LinkType[] = ["FS", "SS", "FF", "SF"];

export function LinksEditor({
  activity,
  activities,
  onChange,
  compact = false,
  highlightPredecessorId,
  highlightSuccessorId,
}: {
  activity: ProgrammeActivity;
  activities: ProgrammeActivity[];
  onChange: (activities: ProgrammeActivity[]) => void;
  compact?: boolean;
  highlightPredecessorId?: string | null;
  highlightSuccessorId?: string | null;
}) {
  const options = activities.filter((a) => a.kind !== "summary" && a.id !== activity.id);
  const successors = successorsOf(activity, activities);
  const unusedPreds = options.filter((a) => (
    !activity.predecessors.some((p) => p.predecessorId === a.id)
    && addLink(activities, activity.id, a.id, "FS", 0) !== activities
  ));
  const unusedSuccs = options.filter((a) => (
    !successors.some((s) => s.activity.id === a.id)
    && addLink(activities, a.id, activity.id, "FS", 0) !== activities
  ));

  if (compact) {
    return (
      <div className="space-y-1 text-xs">
        <PredRows
          activity={activity}
          activities={activities}
          options={options}
          unused={unusedPreds}
          compact
          highlightPredecessorId={highlightPredecessorId}
          onChange={onChange}
        />
        <SuccRows
          activity={activity}
          activities={activities}
          unused={unusedSuccs}
          successors={successors}
          options={options}
          compact
          highlightSuccessorId={highlightSuccessorId}
          onChange={onChange}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 text-sm">
        <p className="font-mono text-[11px] uppercase tracking-widest text-brass">Predecessors</p>
        {activity.predecessors.length === 0 ? (
          <p className="text-ink/60">No predecessors. This activity can start at possession unless you link it.</p>
        ) : null}
        <PredRows
          activity={activity}
          activities={activities}
          options={options}
          unused={unusedPreds}
          highlightPredecessorId={highlightPredecessorId}
          onChange={onChange}
        />
      </div>
      <div className="space-y-2 text-sm">
        <p className="font-mono text-[11px] uppercase tracking-widest text-brass">Successors</p>
        {successors.length === 0 ? (
          <p className="text-ink/60">No successors. Add what this activity drives next, or drag a handle onto a later bar.</p>
        ) : null}
        <SuccRows
          activity={activity}
          activities={activities}
          unused={unusedSuccs}
          successors={successors}
          options={options}
          highlightSuccessorId={highlightSuccessorId}
          onChange={onChange}
        />
      </div>
    </div>
  );
}

function PredRows({
  activity,
  activities,
  options,
  unused,
  compact = false,
  highlightPredecessorId,
  onChange,
}: {
  activity: ProgrammeActivity;
  activities: ProgrammeActivity[];
  options: ProgrammeActivity[];
  unused: ProgrammeActivity[];
  compact?: boolean;
  highlightPredecessorId?: string | null;
  onChange: (activities: ProgrammeActivity[]) => void;
}) {
  return (
    <>
      <AddLinkSelect
        compact={compact}
        label={compact ? "Add pred" : "Add predecessor"}
        placeholder="Link from…"
        groups={linkChoices(activity, unused, "from")}
        hidden={activity.kind === "summary"}
        onPick={(id) => onChange(addLink(activities, activity.id, id, "FS", 0))}
      />
      {activity.predecessors.map((link) => {
        const pred = activities.find((a) => a.id === link.predecessorId);
        const highlighted = highlightPredecessorId === link.predecessorId;
        const choices = options.filter((a) => a.id === link.predecessorId || unused.some((u) => u.id === a.id));
        return (
          <div
            key={`pred-${link.predecessorId}`}
            className={`flex flex-wrap items-center gap-2 ${compact ? "py-0.5" : "border-b border-rule/70 py-1"} ${highlighted ? "bg-moss/10" : ""}`}
          >
            <select
              className="field min-w-36"
              value={link.predecessorId}
              onChange={(e) => onChange(replacePredecessor(activities, activity.id, link.predecessorId, e.target.value))}
            >
              {choices.map((a) => (
                <option key={a.id} value={a.id}>{a.activityId} {a.name}</option>
              ))}
              {!pred ? <option value={link.predecessorId}>{link.predecessorId}</option> : null}
            </select>
            <TypeLag
              type={link.type}
              lag={link.lagWorkingDays}
              onType={(type) => onChange(updateLink(activities, activity.id, link.predecessorId, { type }))}
              onLag={(lagWorkingDays) => onChange(updateLink(activities, activity.id, link.predecessorId, { lagWorkingDays }))}
            />
            <button
              type="button"
              className="text-xs uppercase tracking-wider text-stamp"
              onClick={() => onChange(removeLink(activities, activity.id, link.predecessorId))}
            >
              Remove
            </button>
          </div>
        );
      })}
    </>
  );
}

function SuccRows({
  activity,
  activities,
  unused,
  successors,
  options,
  compact = false,
  highlightSuccessorId,
  onChange,
}: {
  activity: ProgrammeActivity;
  activities: ProgrammeActivity[];
  unused: ProgrammeActivity[];
  successors: ReturnType<typeof successorsOf>;
  options: ProgrammeActivity[];
  compact?: boolean;
  highlightSuccessorId?: string | null;
  onChange: (activities: ProgrammeActivity[]) => void;
}) {
  return (
    <>
      <AddLinkSelect
        compact={compact}
        label={compact ? "Add succ" : "Add successor"}
        placeholder="Link to…"
        groups={linkChoices(activity, unused, "to")}
        hidden={activity.kind === "summary"}
        onPick={(id) => onChange(addLink(activities, id, activity.id, "FS", 0))}
      />
      {successors.map((item) => {
        const choices = options.filter((a) => a.id === item.activity.id || unused.some((u) => u.id === a.id));
        return (
          <div
            key={`succ-${item.activity.id}`}
            className={`flex flex-wrap items-center gap-2 ${compact ? "py-0.5" : "border-b border-rule/70 py-1"} ${highlightSuccessorId === item.activity.id ? "bg-moss/10" : ""}`}
          >
            <select
              className="field min-w-36"
              value={item.activity.id}
              onChange={(e) => onChange(replaceSuccessor(activities, activity.id, item.activity.id, e.target.value))}
            >
              {choices.map((a) => (
                <option key={a.id} value={a.id}>{a.activityId} {a.name}</option>
              ))}
            </select>
            <TypeLag
              type={item.type}
              lag={item.lagWorkingDays}
              onType={(type) => onChange(updateLink(activities, item.activity.id, activity.id, { type }))}
              onLag={(lagWorkingDays) => onChange(updateLink(activities, item.activity.id, activity.id, { lagWorkingDays }))}
            />
            <button
              type="button"
              className="text-xs uppercase tracking-wider text-stamp"
              onClick={() => onChange(removeLink(activities, item.activity.id, activity.id))}
            >
              Remove
            </button>
          </div>
        );
      })}
    </>
  );
}

function linkChoices(
  activity: ProgrammeActivity,
  unused: ProgrammeActivity[],
  direction: "from" | "to",
): Array<{ label: string; items: ProgrammeActivity[] }> {
  const pivot = activity.plannedStart || "";
  const later: ProgrammeActivity[] = [];
  const same: ProgrammeActivity[] = [];
  const earlier: ProgrammeActivity[] = [];
  for (const row of unused) {
    const when = row.plannedStart || "";
    if (!pivot || !when) later.push(row);
    else if (when > pivot) later.push(row);
    else if (when < pivot) earlier.push(row);
    else same.push(row);
  }
  const byId = (a: ProgrammeActivity, b: ProgrammeActivity) => a.activityId.localeCompare(b.activityId, undefined, { numeric: true });
  later.sort(byId);
  same.sort(byId);
  earlier.sort(byId);
  if (direction === "to") {
    return [
      { label: "After this activity", items: later },
      { label: "Same start date", items: same },
      { label: "Earlier activities", items: earlier },
    ].filter((group) => group.items.length);
  }
  return [
    { label: "Before this activity", items: earlier },
    { label: "Same start date", items: same },
    { label: "Later activities", items: later },
  ].filter((group) => group.items.length);
}

function AddLinkSelect({
  compact,
  label,
  placeholder,
  groups,
  hidden,
  onPick,
}: {
  compact: boolean;
  label: string;
  placeholder: string;
  groups: Array<{ label: string; items: ProgrammeActivity[] }>;
  hidden: boolean;
  onPick: (id: string) => void;
}) {
  if (hidden) return null;
  return (
    <label className={`block ${compact ? "text-[10px]" : "text-xs"}`}>
      {label}
      <select
        className="field mt-1"
        value=""
        onChange={(e) => {
          if (e.target.value) onPick(e.target.value);
        }}
      >
        <option value="">{placeholder}</option>
        {groups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.items.map((a) => (
              <option key={a.id} value={a.id}>{a.activityId} {a.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function TypeLag({
  type,
  lag,
  onType,
  onLag,
}: {
  type: LinkType;
  lag: number;
  onType: (type: LinkType) => void;
  onLag: (lag: number) => void;
}) {
  return (
    <>
      <select
        className="field w-16"
        value={type}
        title="FS finish-to-start · SS start-to-start · FF finish-to-finish · SF start-to-finish"
        onChange={(e) => onType(e.target.value as LinkType)}
      >
        {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <label className="flex items-center gap-1 text-xs">
        Lag
        <input
          className="field w-14"
          type="number"
          value={lag}
          onChange={(e) => onLag(Number(e.target.value))}
        />
      </label>
    </>
  );
}
