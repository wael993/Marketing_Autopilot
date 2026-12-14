import Anthropic from "@anthropic-ai/sdk";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { buildPrompt } from "./prompt.ts";

const SYSTEM = "You are the marketing department of a software solutions service provider. You write clear, honest social media posts for Facebook and Instagram in German and English.";

async function main(): Promise<void> {
  const company = await readFile("config/company.md", "utf8");
  const prompt = buildPrompt(company);

  const client = new Anthropic(); // reads ANTHROPIC_API_KEY from .env
  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: "medium" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default", // if a request is refused, the API retries it on a fallback model
    system: SYSTEM,
    messages: [{ role: "user", content: prompt }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error(`Claude refused the request: ${response.stop_details?.explanation ?? "no details"}`);
  }
  const posts = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
  if (response.stop_reason === "max_tokens") console.warn("Warning: output was cut off (max_tokens reached).");

  await mkdir("output", { recursive: true });
  const file = `output/posts-${new Date().toISOString().slice(0, 10)}.md`;
  await writeFile(file, posts);
  console.log(`Saved ${file}`);
}

main().catch((error: unknown) => {
  if (error instanceof Anthropic.AuthenticationError) {
    console.error("Invalid or missing ANTHROPIC_API_KEY. Put it in .env (see .env.example).");
  } else if (error instanceof Anthropic.RateLimitError) {
    console.error("Rate limited by the Claude API. Try again in a minute.");
  } else if (error instanceof Anthropic.APIError) {
    console.error(`Claude API error ${error.status}: ${error.message}`);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
});
