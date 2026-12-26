import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useApi } from "../lib/useApi";
import { useConfig } from "../lib/config";
import { band, cap } from "../lib/format";
import { useStill } from "../lib/motion";
import { useProfiles, type Profile } from "../lib/profiles";
import { useTheme } from "../lib/theme";
import { Spinner, PageTitle, Notice, ErrorBox } from "../components/ui";
import { ProfileSwitch } from "../components/Shell";
import { Toggle, useToast } from "../components/studio";
import { cefrForBand, minimumSumFor } from "../../../shared/bands";
import { browserRecognitionSupported, recordingSupported } from "../lib/recorder";
import { IconCheck, IconChevrons, IconDot, IconMoon, IconSun } from "../components/icons";

export function Settings({ user }: { user: string }) {
  const { profiles, error, reload } = useProfiles();
  const cfg = useConfig();
  const meta = useApi<{ new_per_day_options: number[]; new_per_day_default: number }>("/api/vocab/meta");
  const [theme, setTheme] = useTheme(user);
  const [still, setStill] = useStill(user);
  const toast = useToast();
  const [switching, setSwitching] = useState(false);
  const [busy, setBusy] = useState(false);
  const me = profiles?.find((u) => u.id === user);
  const [date, setDate] = useState("");
  const savedDate = me?.exam_date ?? "";
  useEffect(() => setDate(savedDate), [savedDate]);

  if (error) return <ErrorBox error={error} onRetry={() => void reload()} />;
  if (!me || !cfg) return <Spinner />;
  const save = async (patch: Partial<Pick<Profile, "target_band" | "exam_date" | "vocab_new_per_day" | "ai_provider">>, done: string) => {
    setBusy(true);
    try {
      await api.patch(`/api/users/${user}`, patch);
      await reload();
      toast(done);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };
  const target = me.target_band;
  const provider = (ok: boolean, label: string, detail: string) => (
    <div className="flex items-start gap-2 text-lg">
      <span className={`mt-0.5 ${ok ? "text-text" : "text-dim"}`}>{ok ? <IconCheck size={16} title="available" /> : <IconDot size={16} title="not available" />}</span>
      <div>
        <div className="font-medium">{label}</div>
        <div className="text-xs text-dim">{detail}</div>
      </div>
    </div>
  );
  return (
    <>
      <PageTitle title="Settings" sub={`Goals are stored on this computer; the appearance is remembered in this browser for ${user}.`} />
      <section className="panel account">
        <span className="avatar" aria-hidden>
          {user[0]}
        </span>
        <div className="grow">
          <h2>{user}</h2>
          <small>
            Target {band(target)} · {cefrForBand(target)}
          </small>
        </div>
        <button type="button" className="secondary" onClick={() => setSwitching(true)}>
          Switch profile <IconChevrons />
        </button>
      </section>
      <div className="analytics preferences">
        <section className="panel" aria-labelledby="goal-title">
          <h2 id="goal-title">Exam goal</h2>
          <p className="note">Target band</p>
          <div className="options" role="group" aria-label="Target band">
            {cfg.target_options.map((t) => (
              <button key={t} type="button" aria-pressed={target === t} disabled={busy} onClick={() => target !== t && void save({ target_band: t }, "Target updated")}>
                <b>{t.toFixed(1)}</b>
                <span>{cefrForBand(t)}</span>
              </button>
            ))}
          </div>
          <form
            className="between"
            onSubmit={(e) => {
              e.preventDefault();
              void save({ exam_date: date || null }, date ? "Exam date updated" : "Exam date removed");
            }}
          >
            <label htmlFor="exam-date">Exam date</label>
            <span className="line">
              {date !== savedDate && (
                <button className="primary" disabled={busy}>
                  Save
                </button>
              )}
              <input id="exam-date" type="date" className="field !w-[150px] !max-w-none" value={date} onChange={(e) => setDate(e.target.value)} />
            </span>
          </form>
          <label className="between mt-4">
            <span>New vocabulary words per day</span>
            <select className="field" value={me.vocab_new_per_day} disabled={busy} onChange={(e) => void save({ vocab_new_per_day: Number(e.target.value) }, "Daily words updated")}>
              {[...new Set([...(meta.data?.new_per_day_options ?? []), me.vocab_new_per_day])]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? "0: reviews only" : n}
                    {n === meta.data?.new_per_day_default ? " (default)" : ""}
                  </option>
                ))}
            </select>
          </label>
          <p className="note">
            Band {target.toFixed(1)} needs a mean of the four section bands ≥ {(target - 0.25).toFixed(2)} (sum ≥ {minimumSumFor(target).toFixed(1)}), because ETS rounds the mean to the nearest half band (5.25 → 5.5; 5.125 → 5.0).
            {target === 6 && " For 6.0 that means e.g. 6.0 / 6.0 / 6.0 / 5.0 or 6.0 / 6.0 / 5.5 / 5.5: at most one half-band below 6 in two sections."}
          </p>
        </section>
        <section className="panel" aria-labelledby="look-title">
          <h2 id="look-title">Appearance</h2>
          <p className="note">Theme</p>
          <div className="options" role="group" aria-label="Theme">
            {(["light", "dark"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)}>
                {t === "light" ? <IconSun /> : <IconMoon />}
                {cap(t)}
              </button>
            ))}
          </div>
          <div className="between">
            <span>Reduce motion</span>
            <Toggle value={still} change={setStill} label="Reduce motion" />
          </div>
          <p className="note">Switches off transitions, the moving sculpture and the magnetic buttons. The “reduce motion” preference of your system does the same.</p>
        </section>
      </div>
      <div className="analytics">
      <div className="panel space-y-3">
        <h2>Providers</h2>
        {cfg.providers.llm.options.length > 1 && (
          <>
            <p className="note !mt-0">AI that corrects your answers</p>
            <div className="options !mb-3" role="group" aria-label="AI that corrects your answers">
              {cfg.providers.llm.options.map((o) => (
                <button key={o.id} type="button" className="min-w-0" aria-pressed={me.ai_provider === o.id} disabled={busy} onClick={() => me.ai_provider !== o.id && void save({ ai_provider: o.id }, `Corrections by ${o.label}`)}>
                  <b>{o.label}</b>
                  <span>{o.model}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <p className="note !mt-0">Configured in .env on the local server.</p>
        {provider(cfg.providers.llm.configured, "AI evaluation (Writing, Interview)", cfg.providers.llm.configured ? `${cfg.providers.llm.options.map((o) => `${o.label} (${o.model})`).join(", ")} · feedback in ${cfg.providers.llm.language}. Your text is sent to the service that corrects it.` : "Not configured: set GEMINI_API_KEY or ANTHROPIC_API_KEY. No AI scores are ever invented without it.")}
        {provider(cfg.providers.stt.configured, "Speech-to-text (server)", cfg.providers.stt.configured ? cfg.providers.stt.model : browserRecognitionSupported() ? "Not configured: this browser's speech recognition is used as an approximate fallback." : "Not configured: and this browser has no speech recognition; speaking items can be self-rated.")}
        {provider(cfg.providers.tts.configured, "Text-to-speech (server)", cfg.providers.tts.configured ? cfg.providers.tts.model : "Not configured: the browser's speech synthesis is used (clearly labelled fallback).")}
        {provider(recordingSupported(), "Microphone recording", recordingSupported() ? "MediaRecorder available in this browser." : "Unavailable in this browser.")}
      </div>
      <div className="panel space-y-2 text-lg">
        <h2>Content bank</h2>
        <p>
          {cfg.content.exercises} validated exercises · {cfg.content.invalid} rejected · {cfg.content.warnings} warnings
        </p>
        {cfg.content.file_errors.length > 0 && <Notice tone="warn">{cfg.content.file_errors.join(" · ")}</Notice>}
        <p className="text-xs text-dim">Add exercises by dropping JSON files into content/exercises/ and restarting; run npm run validate:content first.</p>
      </div>
      <div className="panel space-y-2 text-lg">
        <h2>Adaptive routing</h2>
        <p>
          Internal training threshold: {(cfg.routing.training_threshold * 100).toFixed(0)}% of Module 1 correct ({cfg.routing.model}).
        </p>
        <p className="text-xs text-text">{cfg.routing.ui_warning}</p>
      </div>
      </div>
      {switching && <ProfileSwitch user={user} close={() => setSwitching(false)} />}
    </>
  );
}
