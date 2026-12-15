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

-- ===== The company: AI employees, tasks, and what they learn. The rules for every change are in src/company.ts. =====

create table employees (
  id text primary key,
  name text not null,
  department text not null,
  role text not null,
  agent_file text not null, -- instructions for the Claude Code subagent
  active boolean not null default true
);

insert into employees (id, name, department, role, agent_file) values
  ('gm', 'المدير العام', 'management', 'Plans each task, picks the employees, follows up, reports to Wael, runs the retro', '.claude/agents/gm.md'),
  ('researcher', 'الباحث', 'research', 'Ideas from the Rivo user guide (read only)', '.claude/agents/researcher.md'),
  ('planner', 'المخطط', 'research', 'What the next days need from the schedule', '.claude/agents/planner.md'),
  ('writer', 'الكاتب', 'creation', 'Captions and video scripts', '.claude/agents/writer.md'),
  ('designer', 'المصمم', 'creation', 'Images, carousels and stories', '.claude/agents/designer.md'),
  ('editor', 'المونتير', 'creation', 'Voice, video and sound effects', '.claude/agents/editor.md'),
  ('reviewer', 'المراجع', 'quality', 'Checks every output before Wael sees it', '.claude/agents/reviewer.md'),
  ('learning', 'مسؤول التعلّم', 'learning', 'Turns mistakes into lessons and follows them up', '.claude/agents/learning.md'),
  ('developer', 'المطوّر', 'development', 'Improves how content is made, runs experiments', '.claude/agents/developer.md'),
  ('analyst', 'المحلل', 'analytics', 'Results of published posts', '.claude/agents/analyst.md'),
  ('publisher', 'الناشر', 'publishing', 'Schedules approved posts; never anything unapproved, never ads', '.claude/agents/publisher.md');

create table tasks (
  id integer generated always as identity primary key,
  title text not null check (title <> ''),
  brief text not null default '',
  expected_result text not null default '',
  created_by text not null default 'wael',
  due date,
  status text not null default 'new'
    check (status in ('new', 'planned', 'in_progress', 'awaiting_ceo', 'done', 'cancelled')),
  report text not null default '', -- the GM's report to Wael
  ceo_note text not null default '', -- what Wael wants changed
  ceo_rounds integer not null default 0, -- times Wael asked for changes
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table task_steps (
  id integer generated always as identity primary key,
  task_id integer not null references tasks,
  employee_id text not null references employees,
  position integer not null,
  instruction text not null check (instruction <> ''),
  expected_result text not null default '',
  depends_on integer references task_steps, -- starts only after that step passed
  status text not null default 'waiting'
    check (status in ('waiting', 'blocked', 'started', 'submitted', 'passed', 'failed')),
  output text not null default '',
  rounds integer not null default 0, -- times submitted
  fails integer not null default 0, -- times the reviewer failed it
  started_at timestamptz, -- first start
  submitted_at timestamptz, -- last submit
  unique (task_id, position)
);

create table lessons (
  id integer generated always as identity primary key,
  scope text not null check (scope in ('employee', 'company')), -- company lessons apply to every employee
  title text not null check (title <> ''),
  do_text text not null default '',
  dont_text text not null default '',
  why text not null default '',
  version integer not null default 1, -- goes up with every material change
  change_kind text check (change_kind in ('material', 'minor')), -- of the last change
  status text not null default 'approved'
    check (status in ('proposed', 'approved', 'rejected')), -- company lessons need Wael's approval
  created_by text not null,
  updated_at timestamptz not null default now()
);

-- Employees an employee lesson is for.
create table lesson_targets (
  lesson_id integer not null references lessons,
  employee_id text not null references employees,
  primary key (lesson_id, employee_id)
);

create table mistakes (
  id integer generated always as identity primary key,
  step_id integer not null references task_steps,
  found_by text not null,
  description text not null check (description <> ''),
  cause text not null default '',
  fix text not null default '',
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high')),
  round integer not null, -- the step round (times submitted) it was found in
  lesson_id integer references lessons, -- the lesson this mistake led to, or that it repeats
  created_at timestamptz not null default now()
);

create table mistake_tags (
  mistake_id integer not null references mistakes,
  employee_id text not null references employees,
  primary key (mistake_id, employee_id)
);

-- Where one employee is with one lesson. A row for an older version counts as 'new'.
create table lesson_progress (
  lesson_id integer not null references lessons,
  employee_id text not null references employees,
  version integer not null,
  state text not null check (state in ('new', 'read', 'understood', 'applied', 'verified')),
  read_at timestamptz,
  understanding_text text not null default '',
  applied_step_id integer references task_steps,
  clean_streak integer not null default 0, -- passed steps in a row since understood, without the mistake
  repeats integer not null default 0, -- times the mistake came back
  updated_at timestamptz not null default now(),
  primary key (lesson_id, employee_id)
);

create table retros (
  task_id integer not null references tasks,
  employee_id text not null references employees,
  hard text not null default '',
  wrong text not null default '',
  suggest text not null default '',
  primary key (task_id, employee_id)
);

-- Every approved lesson that applies to an employee, with that employee's state for the current version.
create view employee_lessons as
select e.id as employee_id, l.id as lesson_id, l.version,
  case when p.version = l.version then p.state else 'new' end as state
from lessons l
join employees e on l.scope = 'company'
  or exists (select 1 from lesson_targets t where t.lesson_id = l.id and t.employee_id = e.id)
left join lesson_progress p on p.lesson_id = l.id and p.employee_id = e.id
where l.status = 'approved';

create view performance as
select e.id as employee_id, e.name,
  (select count(*)::int from task_steps s where s.employee_id = e.id and s.status = 'passed') as steps_passed,
  -- share of finished tasks with this employee that Wael approved without changes
  (select round(100.0 * count(*) filter (where t.ceo_rounds = 0) / nullif(count(*), 0))::int from tasks t
    where t.status = 'done' and exists (select 1 from task_steps s where s.task_id = t.id and s.employee_id = e.id)) as first_pass_pct,
  (select round(avg(s.rounds), 1)::float from task_steps s where s.employee_id = e.id and s.rounds > 0) as rounds_per_step,
  (select round(avg(s.fails), 1)::float from task_steps s where s.employee_id = e.id and s.rounds > 0) as fails_per_step,
  (select coalesce(sum(p.repeats), 0)::int from lesson_progress p where p.employee_id = e.id) as repeated_mistakes,
  (select count(*)::int from employee_lessons l where l.employee_id = e.id and l.state = 'verified') as lessons_verified,
  (select count(*)::int from employee_lessons l where l.employee_id = e.id and l.state <> 'verified') as lessons_open,
  (select round(avg(extract(epoch from s.submitted_at - s.started_at) / 60))::int from task_steps s
    where s.employee_id = e.id and s.submitted_at is not null) as minutes_per_step
from employees e;

-- ===== Step 2: text approval before media, archive, batches, settings and standards =====

-- Text approval (text_review → text_ok) comes before media is made, to save voice credits. Archived posts are kept as ideas.
alter table posts drop constraint posts_status_check, drop constraint posts_check;
alter table posts
  add constraint posts_status_check check (status in
    ('todo', 'text_review', 'text_ok', 'review', 'changes', 'approved', 'scheduled', 'published', 'archived')),
  add constraint posts_check check ((media is not null and (caption <> '' or format = 'story'))
    or status in ('todo', 'text_review', 'text_ok', 'changes', 'archived')),
  add column platforms text not null default 'both' check (platforms in ('both', 'facebook', 'instagram')),
  add column task_id integer references tasks; -- the batch that made it

-- Official rules for every employee. Only Wael approves them; employees read the approved ones (task standards).
create table standards (
  id integer generated always as identity primary key,
  area text not null,
  text text not null check (text <> ''),
  version integer not null default 1,
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'rejected')),
  decided_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into standards (area, text) values
  ('brand', 'Colours only Teal #176560, Paper #F4F1EA, Ink #111111 and White. Flat: no gradient, no shadow. Sources: marketing/rivo-brand-guidelines.md and config/brand.md.'),
  ('facts', 'Facts only from config/company.md, config/faq.md and marketing/rivo-knowledge.md. Never invent a feature, number, customer or offer. Price 49$ a year, free trial 7 days, WhatsApp and phone 0983231500. The old number 0933308241 must never appear.'),
  ('writing', 'Levantine Arabic. No emoji, no hashtags, Latin digits, no competitor names, no ended offers. The phone number is written 0983231500 without spaces.'),
  ('video', 'Strong hook, then the problem, then the mandatory closing: «طريق النجاح يبدأ من [X].» then «طريق النجاح يبدأ من ريڤو.» on one line; only X flips into the Rivo wordmark, X changes with the topic.'),
  ('voice', 'Voice «Adb Shami – Social media», model eleven_v4. Write ريفو with ف and numbers in words. Generate once, with timestamps, only from the text Wael approved word for word.'),
  ('sound', 'Sound effects from marketing/sfx, clear and 8–12 dB under the voice. Every meaningful movement gets a matching sound.'),
  ('sizes', 'Reel and story 1080×1920, post and carousel 1080×1350. Final video loudness about -14 LUFS.'),
  ('keys', 'The ElevenLabs key is in the .env file of this repository (Marketing_Autopilot/.env, ELEVENLABS_API_KEY). It is never opened, printed or copied; scripts read it themselves.'),
  ('limits', 'Never publish anything Wael did not approve. Never create, change or stop paid ads. Never change the storePlatform repository (read only).');

-- App settings, one JSON value per key, checked in src/batch.ts.
create table settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ===== WhatsApp Status: posted by hand by Wael, the same posts as Facebook and Instagram of that day =====

-- A day Wael marked as posted on WhatsApp («نزّلتها»). No row: not posted yet.
create table whatsapp_days (
  date date primary key,
  posted_at timestamptz not null default now()
);
