-- Planned posts. One row per post; the rules for changing a status are in src/posts.ts.
create table posts (
  id text primary key,
  date date not null,
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'), -- Syria time
  topic text not null,
  format text not null check (format in ('image', 'carousel', 'reel', 'story')),
  caption text not null default '',
  visual text not null default '',
  media text,
  todo text not null default '',
  todo_done boolean not null default false,
  status text not null default 'todo'
    check (status in ('todo', 'review', 'changes', 'approved', 'scheduled', 'published')),
  note text not null default '',
  link text not null default '',
  updated_at timestamptz not null default now(),
  check ((media is not null and (caption <> '' or format = 'story')) or status in ('todo', 'changes'))
);

-- Posts that were on the Facebook page before this app.
create table old_posts (
  link text primary key,
  published_at timestamp not null,
  text text not null,
  reach integer not null,
  reactions integer not null,
  comments integer not null,
  checked_on date not null -- when the numbers were read
);
