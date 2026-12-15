# The company – build steps

Design: [communication.md](../communication.md), messages (3) and (4). Each step works before the next starts.

## Step 1 – Engine + GM + learning (done 2026-12-15)
- [x] Tables: employees, tasks, task_steps, mistakes + mistake_tags, lessons + lesson_targets, lesson_progress, retros; views employee_lessons and performance ([db/schema.sql](../db/schema.sql))
- [x] Engine with the hard block ([src/company.ts](../src/company.ts)) and the command line `npm run -s task -- ...` ([src/task.ts](../src/task.ts))
- [x] GM agent file ([.claude/agents/gm.md](../.claude/agents/gm.md))
- [x] App pages: tasks (create, approve, ask for changes, cancel), company lessons (approve, reject), performance
- [x] Dummy task test from start to end ([src/company.test.ts](../src/company.test.ts))
- [ ] Wael: a first real small task through the app, run by Claude with the GM

## Step 2 – Creation + Quality + settings + batch
- [ ] Agent files: writer, designer, editor, reviewer
- [ ] Standards table; the rules for all employees become its first rows (Wael approves)
- [ ] Settings page (message 4): days, daily mix, platform and time per type, batch size, what a batch makes, ElevenLabs estimate
- [ ] «جهّز دفعة» creates a task from the settings; posts get `step_id`
- [ ] Archive the old unscheduled posts: backup, list for Wael (name the approved ones), only after his yes
- [x] Reel «قرار واضح»: added for 2026-12-15 20:00, waiting for Wael's approval

## Step 3 – Learning employee + retro
## Step 4 – Publisher
## Step 5 – Research
## Step 6 – Development + Analytics (experiments table)
