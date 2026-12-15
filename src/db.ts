import postgres, { type ISql } from "postgres";
import { applyChange, type Post } from "./posts.ts";

export function connect(): postgres.Sql {
  if (!process.env.POSTGRES_PASSWORD) throw new Error("POSTGRES_PASSWORD is missing. Put it in .env.db (see README.md).");
  return postgres({
    host: "127.0.0.1",
    port: 5435,
    database: "marketing",
    username: "marketing",
    password: process.env.POSTGRES_PASSWORD,
    connect_timeout: 5,
  });
}

// Dates are read as text: a JavaScript Date could move them to another day.
const columns = (sql: ISql) => sql`
  id, date::text as date, time, topic, format, caption, visual, media, todo, todo_done as "todoDone", status, note, link, platforms`;

export function loadPosts(sql: ISql): Promise<Post[]> {
  return sql<Post[]>`select ${columns(sql)} from posts order by posts.date, time, id`;
}

/** Changes one post, or returns null if it does not exist. The row lock keeps two quick changes from overwriting each other. */
export async function changePost(
  sql: Pick<postgres.TransactionSql, "begin">,
  id: string,
  change: Record<string, unknown>,
  mediaFiles: string[],
): Promise<Post | null> {
  return sql.begin(async (tx) => {
    const [post] = await tx<Post[]>`select ${columns(tx)} from posts where id = ${id} for update`;
    if (!post) return null;
    const next = applyChange(post, change, mediaFiles);
    await tx`
      update posts set date = ${next.date}, time = ${next.time}, caption = ${next.caption}, media = ${next.media}, todo_done = ${next.todoDone},
        status = ${next.status}, note = ${next.note}, link = ${next.link}, updated_at = now()
      where id = ${id}`;
    return next;
  });
}

/** The posts from before this app, in the form the page expects; null if there are none. */
export async function loadHistory(sql: ISql) {
  const rows = await sql`
    select to_char(published_at, 'YYYY-MM-DD HH24:MI') as date, text, link, reach, reactions, comments,
      checked_on::text as updated
    from old_posts order by published_at desc`;
  return rows.length > 0 ? { updated: rows[0].updated, posts: rows } : null;
}
