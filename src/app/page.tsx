"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import {
  addDays,
  differenceInCalendarDays,
  format,
  parseISO,
  startOfDay,
} from "date-fns";
import { BarChart3, MoonStar, Sparkles, Sun, Target } from "lucide-react";

const STORAGE_KEY = "restful-hours-tracker";

const QUALITY_SCORES = {
  excellent: 30,
  good: 22,
  fair: 12,
  poor: 6,
} as const;

const ENERGY_SCORES = {
  energized: 10,
  steady: 6,
  sleepy: 0,
} as const;

type SleepQuality = keyof typeof QUALITY_SCORES;
type EnergyLevel = keyof typeof ENERGY_SCORES;

interface SleepEntry {
  id: string;
  date: string; // ISO date string (yyyy-MM-dd)
  bedtime: string; // HH:mm
  wakeTime: string; // HH:mm
  quality: SleepQuality;
  energy: EnergyLevel;
  notes: string;
  durationMinutes: number;
  sleepScore: number;
  createdAt: string;
}

interface PersistedState {
  entries: SleepEntry[];
  goalMinutes: number;
}

interface SleepFormState {
  date: string;
  bedtime: string;
  wakeTime: string;
  quality: SleepQuality;
  energy: EnergyLevel;
  notes: string;
}

function calculateDurationMinutes(date: string, bedtime: string, wakeTime: string) {
  const bedtimeDate = new Date(`${date}T${bedtime}:00`);
  let wakeDate = new Date(`${date}T${wakeTime}:00`);

  if (Number.isNaN(bedtimeDate.getTime()) || Number.isNaN(wakeDate.getTime())) {
    return 0;
  }

  if (wakeDate <= bedtimeDate) {
    wakeDate = addDays(wakeDate, 1);
  }

  const diffMs = wakeDate.getTime() - bedtimeDate.getTime();
  return Math.round(diffMs / 60000);
}

function formatDuration(minutes: number) {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return "–";
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins.toString().padStart(2, "0")}m`;
}

function computeSleepScore(durationMinutes: number, quality: SleepQuality, energy: EnergyLevel, goalMinutes: number) {
  if (durationMinutes <= 0) {
    return 0;
  }

  const durationScore = Math.min(60, (durationMinutes / goalMinutes) * 60);
  const qualityScore = QUALITY_SCORES[quality];
  const energyScore = ENERGY_SCORES[energy];

  return Math.round(Math.min(100, durationScore + qualityScore + energyScore));
}

function createEmptyFormState(): SleepFormState {
  const now = new Date();
  const defaultWake = new Date(now.getTime());
  defaultWake.setHours(7, 0, 0, 0);
  const defaultBed = new Date(defaultWake.getTime());
  defaultBed.setHours(defaultWake.getHours() - 8, 30, 0, 0);

  return {
    date: format(now, "yyyy-MM-dd"),
    bedtime: format(defaultBed, "HH:mm"),
    wakeTime: format(defaultWake, "HH:mm"),
    quality: "good",
    energy: "steady",
    notes: "",
  };
}

function getGoalStreak(entries: SleepEntry[], goalMinutes: number) {
  if (!entries.length) return 0;

  const sorted = [...entries].sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime());
  let streak = 0;
  let lastCountedDate: Date | null = null;

  for (const entry of sorted) {
    const meetsGoal =
      entry.durationMinutes >= goalMinutes * 0.95 &&
      entry.sleepScore >= 70 &&
      entry.quality !== "poor";

    const entryDate = startOfDay(parseISO(entry.date));

    if (!meetsGoal) {
      if (!lastCountedDate) {
        break;
      }
      const gap = differenceInCalendarDays(lastCountedDate, entryDate);
      if (gap === 0) {
        continue;
      }
      break;
    }

    if (!lastCountedDate) {
      lastCountedDate = entryDate;
      streak = 1;
      continue;
    }

    const gap = differenceInCalendarDays(lastCountedDate, entryDate);

    if (gap === 0) {
      continue;
    }

    if (gap === 1) {
      streak += 1;
      lastCountedDate = entryDate;
      continue;
    }

    break;
  }

  return streak;
}

function usePersistentState() {
  const [persisted] = useState<PersistedState>(readStoredState);
  const [entries, setEntries] = useState<SleepEntry[]>(persisted.entries);
  const [goalMinutes, setGoalMinutes] = useState(persisted.goalMinutes);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const payload: PersistedState = { entries, goalMinutes };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [entries, goalMinutes]);

  return {
    entries,
    goalMinutes,
    setEntries,
    setGoalMinutes,
  };
}

const qualityOptions: { value: SleepQuality; label: string; helper: string }[] = [
  { value: "excellent", label: "Excellent", helper: "Deep, uninterrupted rest" },
  { value: "good", label: "Good", helper: "Slept pretty well" },
  { value: "fair", label: "Fair", helper: "Some interruptions" },
  { value: "poor", label: "Restless", helper: "Barely any restful sleep" },
];

const energyOptions: { value: EnergyLevel; label: string }[] = [
  { value: "energized", label: "Energized" },
  { value: "steady", label: "Steady" },
  { value: "sleepy", label: "Sleepy" },
];

function readStoredState(): PersistedState {
  if (typeof window === "undefined") {
    return { entries: [], goalMinutes: 8 * 60 };
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      return { entries: [], goalMinutes: 8 * 60 };
    }
    const parsed = JSON.parse(stored) as Partial<PersistedState>;
    return {
      entries: Array.isArray(parsed.entries) ? (parsed.entries as SleepEntry[]) : [],
      goalMinutes: typeof parsed.goalMinutes === "number" ? parsed.goalMinutes : 8 * 60,
    };
  } catch (error) {
    console.error("Failed to parse stored sleep data", error);
    return { entries: [], goalMinutes: 8 * 60 };
  }
}

export default function HomePage() {
  const { entries, goalMinutes, setEntries, setGoalMinutes } = usePersistentState();
  const [formState, setFormState] = useState<SleepFormState>(createEmptyFormState);
  const [editingId, setEditingId] = useState<string | null>(null);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime()),
    [entries],
  );

  const weeklyEntries = useMemo(() => sortedEntries.slice(0, 7).reverse(), [sortedEntries]);

  const stats = useMemo(() => {
    if (!entries.length) {
      return {
        averageDuration: 0,
        averageScore: 0,
        nightsLogged: 0,
        nightsMeetingGoal: 0,
        stdDeviation: 0,
      };
    }

    const totalMinutes = entries.reduce((acc, entry) => acc + entry.durationMinutes, 0);
    const totalScore = entries.reduce((acc, entry) => acc + entry.sleepScore, 0);
    const nightsMeetingGoal = entries.filter((entry) => entry.durationMinutes >= goalMinutes).length;

    const avg = totalMinutes / entries.length;
    const variance =
      entries.length > 1
        ?
          entries.reduce((acc, entry) => {
            const diff = entry.durationMinutes - avg;
            return acc + diff * diff;
          }, 0) /
          (entries.length - 1)
        : 0;

    return {
      averageDuration: avg,
      averageScore: totalScore / entries.length,
      nightsLogged: entries.length,
      nightsMeetingGoal,
      stdDeviation: Math.sqrt(variance),
    };
  }, [entries, goalMinutes]);

  const goalStreak = useMemo(() => getGoalStreak(entries, goalMinutes), [entries, goalMinutes]);

  const latestEntry = sortedEntries[0];

  function resetForm() {
    setFormState(createEmptyFormState());
    setEditingId(null);
  }

  function upsertEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const durationMinutes = calculateDurationMinutes(
      formState.date,
      formState.bedtime,
      formState.wakeTime,
    );

    if (durationMinutes <= 0) {
      window.alert("Bedtime needs to be before wake time. Adjust your entry and try again.");
      return;
    }

    const sleepScore = computeSleepScore(
      durationMinutes,
      formState.quality,
      formState.energy,
      goalMinutes,
    );

    const payload: SleepEntry = {
      id: editingId ?? crypto.randomUUID(),
      date: formState.date,
      bedtime: formState.bedtime,
      wakeTime: formState.wakeTime,
      quality: formState.quality,
      energy: formState.energy,
      notes: formState.notes,
      durationMinutes,
      sleepScore,
      createdAt: new Date().toISOString(),
    };

    setEntries((prev) => {
      const next = editingId ? prev.filter((entry) => entry.id !== editingId) : [...prev];
      next.push(payload);
      return next;
    });

    resetForm();
  }

  function handleDeleteEntry(id: string) {
    setEntries((prev) => prev.filter((entry) => entry.id !== id));
    if (editingId === id) {
      resetForm();
    }
  }

  function handleEditEntry(id: string) {
    const target = entries.find((entry) => entry.id === id);
    if (!target) return;
    setEditingId(id);
    setFormState({
      date: target.date,
      bedtime: target.bedtime,
      wakeTime: target.wakeTime,
      quality: target.quality,
      energy: target.energy,
      notes: target.notes,
    });
  }

  function handleGoalChange(event: ChangeEvent<HTMLInputElement>) {
    const nextValue = Number(event.target.value);
    if (!Number.isFinite(nextValue)) return;
    setGoalMinutes(Math.min(10 * 60, Math.max(4 * 60, nextValue)));
  }

  function handleFormChange<K extends keyof SleepFormState>(key: K, value: SleepFormState[K]) {
    setFormState((prev) => ({ ...prev, [key]: value }));
  }

  const insights: string[] = useMemo(() => {
    if (!entries.length) {
      return ["Log your first night to unlock personalized insights."];
    }

    const tips: string[] = [];
    if (stats.averageDuration < goalMinutes * 0.9) {
      tips.push("You're averaging less sleep than your target. Try winding down 15 minutes earlier.");
    }
    if (stats.stdDeviation > 90) {
      tips.push("Bed and wake times vary quite a bit. Aim for a consistent sleep window to improve rest.");
    }
    if (goalStreak >= 3) {
      tips.push(`Great consistency! You're on a ${goalStreak}-night streak meeting your goal.`);
    }
    if (latestEntry && latestEntry.quality === "poor") {
      tips.push("Consider reviewing your evening routine after a restless night to rebound quickly.");
    }

    return tips.length ? tips : ["Solid routine! Keep logging to spot deeper trends over time."];
  }, [entries.length, stats.averageDuration, stats.stdDeviation, goalMinutes, goalStreak, latestEntry]);

  return (
    <div className="min-h-screen bg-slate-950">
      <div className="relative">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,_rgba(120,119,198,0.25),_transparent_60%),radial-gradient(circle_at_bottom,_rgba(45,212,191,0.15),_transparent_55%)]" />
        <main className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-12 text-slate-50 lg:px-10">
          <header className="flex flex-col gap-4">
            <div className="flex items-center gap-3 text-slate-300">
              <MoonStar className="h-5 w-5" />
              <span className="text-sm uppercase tracking-[0.3em]">Restful Hours</span>
            </div>
            <h1 className="text-4xl font-semibold tracking-tight text-slate-50 sm:text-5xl">
              Track your sleep and understand your nights
            </h1>
            <p className="max-w-2xl text-base text-slate-300 sm:text-lg">
              Log bedtimes, wake times, and quality to uncover trends. Set a nightly goal and let the dashboard
              surface insights that help you feel rested more often.
            </p>
          </header>

          <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              icon={<ClockIcon />}
              label="Average Duration"
              value={formatDuration(Math.round(stats.averageDuration))}
              caption={`Goal: ${formatDuration(goalMinutes)}`}
            />
            <MetricCard
              icon={<Target className="h-6 w-6 text-emerald-300" />}
              label="Goal Streak"
              value={`${goalStreak} nights`}
              caption={`${stats.nightsMeetingGoal} of ${stats.nightsLogged} logged nights met goal`}
            />
            <MetricCard
              icon={<BarChart3 className="h-6 w-6 text-sky-300" />}
              label="Sleep Score"
              value={entries.length ? `${Math.round(stats.averageScore)} / 100` : "–"}
              caption="Blend of duration, quality, and next-day energy"
            />
            <MetricCard
              icon={<Sparkles className="h-6 w-6 text-violet-300" />}
              label="Consistency"
              value={entries.length ? `${Math.max(0, 100 - Math.round(stats.stdDeviation / 2))}%` : "–"}
              caption="Higher means more predictable sleep window"
            />
          </section>

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <section className="flex flex-col gap-6 rounded-3xl border border-white/5 bg-white/5 p-6 backdrop-blur">
              <SleepTrendChart data={weeklyEntries} goalMinutes={goalMinutes} />
              <SleepHistory
                entries={sortedEntries}
                onEdit={handleEditEntry}
                onDelete={handleDeleteEntry}
                goalMinutes={goalMinutes}
              />
            </section>

            <aside className="flex flex-col gap-6">
              <GoalCard goalMinutes={goalMinutes} onChange={handleGoalChange} />
              <SleepEntryForm
                formState={formState}
                onChange={handleFormChange}
                onSubmit={upsertEntry}
                onReset={resetForm}
                isEditing={Boolean(editingId)}
              />
              <InsightsPanel insights={insights} />
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  caption,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  caption: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-white/10 p-5 shadow-lg shadow-slate-900/20">
      <div className="flex items-center gap-3 text-sm font-medium uppercase tracking-wider text-slate-300">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10">{icon}</div>
        {label}
      </div>
      <span className="text-3xl font-semibold text-white">{value}</span>
      <p className="text-sm text-slate-300">{caption}</p>
    </div>
  );
}

function GoalCard({
  goalMinutes,
  onChange,
}: {
  goalMinutes: number;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  const goalHours = (goalMinutes / 60).toFixed(1);
  return (
    <div className="rounded-3xl border border-emerald-200/20 bg-emerald-500/10 p-6 text-emerald-100">
      <div className="flex items-center gap-3 text-sm font-semibold uppercase tracking-wider text-emerald-200">
        <Target className="h-5 w-5" />
        Nightly Goal
      </div>
      <p className="mt-2 text-2xl font-semibold text-white">{goalHours} hours</p>
      <label className="mt-4 flex flex-col gap-2 text-sm text-emerald-100/80">
        Adjust target (4–10 hours)
        <input
          className="w-full accent-emerald-300"
          type="range"
          min={240}
          max={600}
          step={15}
          value={goalMinutes}
          onChange={onChange}
        />
        <span className="text-xs text-emerald-50/70">Values are stored locally on this device.</span>
      </label>
    </div>
  );
}

function SleepEntryForm({
  formState,
  onChange,
  onSubmit,
  onReset,
  isEditing,
}: {
  formState: SleepFormState;
  onChange: <K extends keyof SleepFormState>(key: K, value: SleepFormState[K]) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onReset: () => void;
  isEditing: boolean;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="rounded-3xl border border-white/10 bg-white/10 p-6 shadow-lg shadow-slate-900/20"
    >
      <div className="flex items-center gap-3 text-sm font-semibold uppercase tracking-wider text-slate-200">
        <Sun className="h-5 w-5" />
        Log a Night
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm text-slate-200/80">
          Date
          <input
            className="rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-base text-white outline-none transition focus:border-slate-50"
            type="date"
            value={formState.date}
            onChange={(event) => onChange("date", event.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-2 text-sm text-slate-200/80">
          Bedtime
          <input
            className="rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-base text-white outline-none transition focus:border-slate-50"
            type="time"
            value={formState.bedtime}
            onChange={(event) => onChange("bedtime", event.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-2 text-sm text-slate-200/80">
          Wake time
          <input
            className="rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-base text-white outline-none transition focus:border-slate-50"
            type="time"
            value={formState.wakeTime}
            onChange={(event) => onChange("wakeTime", event.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-2 text-sm text-slate-200/80">
          Energy on wake-up
          <select
            className="rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-base text-white outline-none transition focus:border-slate-50"
            value={formState.energy}
            onChange={(event) => onChange("energy", event.target.value as EnergyLevel)}
          >
            {energyOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3">
        <fieldset className="flex flex-col gap-3">
          <span className="text-sm font-medium text-slate-200/80">Sleep quality</span>
          <div className="grid gap-3 sm:grid-cols-2">
            {qualityOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => onChange("quality", option.value)}
                className={`flex h-full flex-col gap-1 rounded-2xl border px-4 py-3 text-left transition ${
                  formState.quality === option.value
                    ? "border-violet-200 bg-violet-500/20 text-white"
                    : "border-white/10 bg-white/5 text-slate-200 hover:border-white/30"
                }`}
              >
                <span className="text-sm font-semibold">{option.label}</span>
                <span className="text-xs text-slate-200/70">{option.helper}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-2 text-sm text-slate-200/80">
          Notes (optional)
          <textarea
            className="min-h-[96px] rounded-2xl border border-white/10 bg-slate-900/60 px-3 py-2 text-base text-white outline-none transition focus:border-slate-50"
            value={formState.notes}
            onChange={(event) => onChange("notes", event.target.value)}
            placeholder="Evening routine, exercise, caffeine, or anything that impacted your sleep."
          />
        </label>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button
          type="submit"
          className="flex-1 rounded-2xl bg-white px-5 py-3 text-base font-semibold text-slate-900 shadow-lg shadow-slate-900/30 transition hover:bg-slate-200"
        >
          {isEditing ? "Update night" : "Log night"}
        </button>
        <button
          type="button"
          onClick={onReset}
          className="rounded-2xl border border-white/20 px-5 py-3 text-base font-semibold text-slate-200 transition hover:border-white/40"
        >
          Reset
        </button>
      </div>
    </form>
  );
}

function SleepHistory({
  entries,
  onEdit,
  onDelete,
  goalMinutes,
}: {
  entries: SleepEntry[];
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  goalMinutes: number;
}) {
  if (!entries.length) {
    return (
      <div className="rounded-3xl border border-white/10 bg-slate-900/40 p-6 text-center text-slate-300">
        No nights logged yet. Add your first entry to start tracking trends.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Sleep log</h2>
        <span className="text-xs uppercase tracking-[0.2em] text-slate-400">
          Stored locally on this device
        </span>
      </div>
      <div className="overflow-hidden rounded-3xl border border-white/5">
        <table className="min-w-full divide-y divide-white/10 text-sm">
          <thead className="bg-white/5 text-slate-200">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">Date</th>
              <th className="px-4 py-3 text-left font-semibold">Duration</th>
              <th className="px-4 py-3 text-left font-semibold">Score</th>
              <th className="px-4 py-3 text-left font-semibold">Quality</th>
              <th className="px-4 py-3 text-left font-semibold">Energy</th>
              <th className="px-4 py-3 text-left font-semibold">Notes</th>
              <th className="px-4 py-3 text-left font-semibold" aria-label="Actions">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 bg-slate-950/40 text-slate-100">
            {entries.map((entry) => {
              const meetsGoal = entry.durationMinutes >= goalMinutes;
              return (
                <tr key={entry.id} className="transition hover:bg-white/5">
                  <td className="px-4 py-3 align-top">
                    <div className="font-medium">{format(parseISO(entry.date), "MMM d, yyyy")}</div>
                    <div className="text-xs text-slate-400">
                      {entry.bedtime} → {entry.wakeTime}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className="font-semibold text-white">{formatDuration(entry.durationMinutes)}</span>
                    {meetsGoal && (
                      <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-200">
                        Goal met
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className="font-semibold">{entry.sleepScore}</span>
                  </td>
                  <td className="px-4 py-3 align-top capitalize">{entry.quality}</td>
                  <td className="px-4 py-3 align-top capitalize">{entry.energy}</td>
                  <td className="px-4 py-3 align-top text-slate-300">
                    {entry.notes ? entry.notes : <span className="text-slate-500">—</span>}
                  </td>
                  <td className="px-4 py-3 align-top text-right text-xs">
                    <div className="flex gap-2">
                      <button
                        onClick={() => onEdit(entry.id)}
                        className="rounded-xl border border-white/20 px-3 py-1 text-slate-200 transition hover:border-white/40"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => onDelete(entry.id)}
                        className="rounded-xl border border-red-300/40 px-3 py-1 text-red-200 transition hover:bg-red-400/20"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SleepTrendChart({ data, goalMinutes }: { data: SleepEntry[]; goalMinutes: number }) {
  if (data.length < 2) {
    return (
      <div className="rounded-3xl border border-white/10 bg-slate-900/40 p-6 text-slate-300">
        Add a few more nights to unlock your weekly trend visualization.
      </div>
    );
  }

  const maxMinutes = Math.max(goalMinutes, ...data.map((entry) => entry.durationMinutes)) + 30;
  const points = data.map((entry, index) => {
    const x = (index / (data.length - 1)) * 100;
    const y = 100 - (entry.durationMinutes / maxMinutes) * 100;
    return { x, y, entry };
  });

  const path = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");

  return (
    <div className="rounded-3xl border border-white/10 bg-white/5 p-6 text-slate-100">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Weekly snapshot</h2>
        <span className="text-xs uppercase tracking-[0.2em] text-slate-400">Last {data.length} nights</span>
      </div>
      <div className="mt-6 h-48 w-full">
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <defs>
            <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="rgba(129, 140, 248, 0.35)" />
              <stop offset="100%" stopColor="rgba(15, 23, 42, 0)" />
            </linearGradient>
          </defs>
          <path
            d={`${path} L100,100 L0,100 Z`}
            fill="url(#trend-fill)"
            className="stroke-none"
          />
          <path d={path} fill="none" stroke="rgba(129,140,248,0.9)" strokeWidth={1.5} strokeLinecap="round" />
          {points.map((point) => (
            <circle
              key={point.entry.id}
              cx={point.x}
              cy={point.y}
              r={1.8}
              fill="rgba(226,232,240,1)"
              stroke="rgba(99,102,241,0.9)"
              strokeWidth={0.6}
            />
          ))}
          <line
            x1={0}
            x2={100}
            y1={100 - (goalMinutes / maxMinutes) * 100}
            y2={100 - (goalMinutes / maxMinutes) * 100}
            stroke="rgba(16, 185, 129, 0.4)"
            strokeDasharray="2 2"
            strokeWidth={0.8}
          />
        </svg>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {data.map((entry) => (
          <div key={entry.id} className="flex flex-col gap-1 rounded-2xl bg-slate-900/60 px-4 py-3">
            <span className="text-sm font-semibold text-white">
              {format(parseISO(entry.date), "EEE, MMM d")}
            </span>
            <span className="text-xs text-slate-300">
              {entry.bedtime} → {entry.wakeTime}
            </span>
            <span className="text-sm font-medium text-slate-200">
              {formatDuration(entry.durationMinutes)} • Score {entry.sleepScore}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function InsightsPanel({ insights }: { insights: string[] }) {
  return (
    <div className="rounded-3xl border border-white/20 bg-white/10 p-6 text-slate-100">
      <div className="flex items-center gap-3 text-sm font-semibold uppercase tracking-wider text-slate-200">
        <Sparkles className="h-5 w-5" />
        Insights
      </div>
      <ul className="mt-4 space-y-3 text-sm text-slate-200">
        {insights.map((tip, index) => (
          <li key={index} className="rounded-2xl bg-slate-900/60 px-4 py-3">
            {tip}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ClockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6 text-indigo-200"
      aria-hidden
    >
      <path
        d="M12 6v6l4 2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="1.8"
        fill="none"
        opacity="0.8"
      />
    </svg>
  );
}
