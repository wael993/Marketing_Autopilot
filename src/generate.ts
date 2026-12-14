import Anthropic from "@anthropic-ai/sdk";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { buildPrompt } from "./prompt.ts";

const SYSTEM = "You are the marketing department of the company described by the user. You write clear, honest social media posts that sound like a native speaker of the language and dialect in the brand profile.";

async function main(): Promise<void> {
  const now = new Date().toISOString();
  const start = process.argv[2] ?? now.slice(0, 10);
  const [company, brand, calendar] = await Promise.all(
    ["company", "brand", "calendar"].map((name) => readFile(`config/${name}.md`, "utf8")),
  );
  const prompt = buildPrompt({ company, brand, calendar }, start);

  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Missing ANTHROPIC_API_KEY. Put it in .env (see .env.example).");
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY from .env
  console.log(`Writing 4 weeks of posts from ${start}. This can take a few minutes.`);
  const response = await client.beta.messages
    .stream({
      model: "claude-opus-5-5",
      max_tokens: 64000,
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // if a request is refused, the API retries it on a fallback model
      system: SYSTEM,
      messages: [{ role: "user", content: prompt }],
    })
    .finalMessage();

  if (response.stop_reason === "refusal") {
    throw new Error(`Claude refused the request: ${response.stop_details?.explanation ?? "no details"}`);
  }
  const posts = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
  if (response.stop_reason === "max_tokens") console.warn("Warning: output was cut off (max_tokens reached).");

  await mkdir("output", { recursive: true });
  // The creation time keeps a second run from overwriting an edited plan.
  const file = `output/posts-${start}-created-${now.slice(0, 19).replaceAll(":", "-")}.md`;
  await writeFile(file, posts);
  console.log(`Saved ${file}`);
}

main().catch((error: unknown) => {
  if (error instanceof Anthropic.AuthenticationError) {
    console.error("Invalid ANTHROPIC_API_KEY. Check it in .env (see .env.example).");
  } else if (error instanceof Anthropic.RateLimitError) {
    console.error("Rate limited by the Claude API. Try again in a minute.");
  } else if (error instanceof Anthropic.APIError) {
    console.error(`Claude API error ${error.status}: ${error.message}`);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
});
