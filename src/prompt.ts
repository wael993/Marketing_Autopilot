export const TEMPLATE_MARKER = "TODO:";
const DAYS = 28;

/** The dates to plan, with weekdays calculated here because the model can get them wrong. */
export function planDays(start: string): string[] {
  const first = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(first.getTime()) || first.toISOString().slice(0, 10) !== start) {
    throw new Error(`Invalid start date "${start}". Use YYYY-MM-DD.`);
  }
  return Array.from({ length: DAYS }, (_, i) => {
    const day = new Date(first);
    day.setUTCDate(first.getUTCDate() + i);
    const weekday = day.toLocaleDateString("en", { weekday: "long", timeZone: "UTC" });
    return `${day.toISOString().slice(0, 10)} ${weekday}`;
  });
}

/** Builds the request text; throws if a config file is empty or still the template. */
export function buildPrompt(config: { company: string; brand: string; calendar: string }, start: string): string {
  for (const [name, text] of Object.entries(config)) {
    if (text.trim() === "" || text.includes(TEMPLATE_MARKER)) {
      throw new Error(`config/${name}.md is empty or still the template. Fill it in first.`);
    }
  }
  return `<company>
${config.company.trim()}
</company>

<brand>
${config.brand.trim()}
</brand>

<calendar>
${config.calendar.trim()}
</calendar>

<days>
${planDays(start).join("\n")}
</days>

Write the social media posts for these days.
Follow the posting rhythm, the special dates and the topic order in the calendar. Use each topic once; topics that do not fit stay for the next plan.

Start each post with the heading "## <date> <weekday>, <time> – <topic>", then give:
- **Format**
- **Caption**: the final text, ready to publish on every channel. If the calendar marks the caption as ready, write "Ready" instead of a new one.
- **Visual**: the file if the calendar names one, otherwise a short idea and the exact text on it (for a carousel: each slide; for a reel: the script by scene)
- **Before publishing**: what is still missing according to the calendar, or "nothing"

All text the audience sees follows the voice rules in the brand profile. Labels and notes for us are in simple English.
Use only facts from the company description. Do not invent features, prices, customers or numbers.
Answer in Markdown only.`;
}
