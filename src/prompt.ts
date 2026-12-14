export const TEMPLATE_MARKER = "TODO:";

/** Builds the request text; throws if the company description is missing or still the template. */
export function buildPrompt(company: string): string {
  const text = company.trim();
  if (text === "" || text.includes(TEMPLATE_MARKER)) {
    throw new Error("config/company.md is empty or still the template. Fill it in first.");
  }
  return `Here is our company description:

<company>
${text}
</company>

Write social media posts for the next 7 days (one per day).
For each day give:
- Facebook post (German)
- Facebook post (English)
- Instagram post (German), with 5-10 relevant hashtags
- Instagram post (English), with 5-10 relevant hashtags
- A short idea for the image or graphic

Vary the topics: services, customer benefit, tips, behind the scenes, a call to action.
Do not invent facts, prices, customers or numbers that are not in the description.
Answer in Markdown only, with a "## Day N – <topic>" heading per day.`;
}
