import { cefrForBand } from "../../../shared/bands";
import { Art } from "../components/Art";
import { IconArrowRight } from "../components/icons";
import { Logo } from "../components/studio";
import { ErrorBox } from "../components/ui";
import { ago, band, count } from "../lib/format";
import { useProfiles } from "../lib/profiles";
import { Link } from "../lib/router";

const last = () => {
  try {
    return localStorage.getItem("toefl.lastUser");
  } catch {
    return null;
  }
};

export function UserSelect() {
  const { profiles, error, reload } = useProfiles();
  const recent = last();
  return (
    <main className="shell cover profiles">
      <div className="frame inside">
        <Art still={false} />
        <div className="greet">
          <Logo />
          <h1>
            Who is <i>training?</i>
          </h1>
          <div className="who">
            {error != null && <ErrorBox error={error} onRetry={() => void reload()} />}
            {(profiles ?? ["Virgile", "Mathias"].map((id) => ({ id, display_name: id, target_band: null, attempts: null, last_activity: null }))).map((u) => (
              <Link key={u.id} to={`/u/${u.id}`} className="row" autoFocus={u.id === recent}>
                <span className="avatar" aria-hidden>
                  {u.display_name[0]}
                </span>
                <span className="grow">
                  <b>{u.display_name}</b>
                  <small>{u.target_band != null && u.attempts != null ? `Target ${band(u.target_band)} · ${cefrForBand(u.target_band)} · ${count(u.attempts, "attempt")} · last activity ${ago(u.last_activity)}` : " "}</small>
                </span>
                <IconArrowRight />
              </Link>
            ))}
          </div>
          <p className="note">Local app · data stays on this computer</p>
        </div>
      </div>
    </main>
  );
}
