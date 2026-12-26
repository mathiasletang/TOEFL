/**
 * Version of the HTTP API the web app expects. Raise it whenever the web app starts relying on a new
 * route or field, so a page served by an older server process says so instead of breaking.
 * 1 = before the Today page · 2 = Today page (week_days, road, official scores) · 3 = session mode progress
 * · 4 = studio interface (progress.activity, simulation outlines, IPA of the words to triage)
 * · 5 = Expert space (`expert` on exercises, `expert=1` on /next)
 * · 6 = vocabulary selections (`selections` on bank rows and meta, `vocab_focus` on profiles)
 * · 7 = choice of the AI service (`llm.options` in the config, `ai_provider` on profiles, `provider` on /evaluate).
 */
export const API_VERSION = 7;
