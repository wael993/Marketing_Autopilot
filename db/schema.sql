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
