import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { speakText, type Playback } from "../lib/audio";
import { IconBookmark, IconFlag, IconSpeaker } from "./icons";
import { IconBtn, useToast } from "./studio";

/** Reads a word aloud with the voice of the browser. */
export function Sound({ word }: { word: string }) {
  const toast = useToast();
  const playing = useRef<Playback | null>(null);
  useEffect(() => () => playing.current?.cancel(), [word]);
  return (
    <IconBtn
      label={`Pronounce ${word}`}
      onClick={() => {
        playing.current?.cancel();
        playing.current = speakText(word);
        playing.current.done.catch(() => toast("No voice available in this browser."));
      }}
    >
      <IconSpeaker size={19} />
    </IconBtn>
  );
}

/** Bookmark of an entry = its card in the deck: it is queued before the scheduled words, and can be taken back until its first review. */
export function DeckButton({ user, id, on, onChange }: { user: string; id: string; on: boolean; onChange: (on: boolean) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      if (on) await api.del(`/api/users/${user}/vocab/triage/${id}`);
      else await api.post(`/api/users/${user}/vocab/triage`, { entryId: id, decision: "learn" });
      onChange(!on);
      toast(on ? "Removed from your deck" : "Added to your deck");
    } catch (e) {
      toast(on ? "This card is already part of your reviews: it stays in the deck." : e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };
  return (
    <IconBtn label={on ? "Remove from my deck" : "Add to my deck"} aria-pressed={on} disabled={busy} onClick={() => void toggle()}>
      <IconBookmark size={19} fill={on ? "currentColor" : "none"} />
    </IconBtn>
  );
}

/** Flag of a word = its place in "My hard words". It does not touch the review schedule. */
export function HardButton({ user, id, word, on, onChange }: { user: string; id: string; word: string; on: boolean; onChange: (on: boolean) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      const url = `/api/users/${user}/vocab/hard/${id}`;
      await (on ? api.del(url) : api.put(url));
      onChange(!on);
      toast(on ? `“${word}” is out of your hard words` : `“${word}” is in your hard words`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  };
  return (
    <IconBtn label={on ? `Remove ${word} from my hard words` : `Add ${word} to my hard words`} aria-pressed={on} disabled={busy} onClick={() => void toggle()}>
      <IconFlag size={19} fill={on ? "currentColor" : "none"} />
    </IconBtn>
  );
}
