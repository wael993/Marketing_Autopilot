import { test } from "node:test";
import assert from "node:assert/strict";
import { changePost, connect, loadPosts } from "./db.ts";

const skip = process.env.POSTGRES_PASSWORD ? false : "no .env.db";

// Runs in a transaction that is always rolled back, so the real posts stay as they are.
test("saves a change in the database, and nothing if it is not allowed", { skip }, async () => {
  const sql = connect();
  const rollback = new Error("rollback");
  try {
    await assert.rejects(
      sql.begin(async (tx) => {
        await tx`insert into posts (id, date, time, topic, format, caption) values ('test', '2000-01-31', '00:00', 't', 'image', 'نص')`;
        const read = async () => (await loadPosts(tx)).find((post) => post.id === "test");

        await changePost(tx, "test", { media: "a.png", caption: "نص جديد '؛--", date: "2000-02-29" }, ["a.png"]);
        const saved = await read();
        assert.equal(saved?.date, "2000-02-29");
        assert.equal(saved?.caption, "نص جديد '؛--");
        assert.equal(saved?.status, "review");

        await assert.rejects(changePost(tx, "test", { caption: "x", status: "published" }, ["a.png"]));
        assert.deepEqual(await read(), saved);
        assert.equal(await changePost(tx, "missing", { note: "x" }, []), null);
        throw rollback;
      }),
      rollback,
    );
  } finally {
    await sql.end();
  }
});
