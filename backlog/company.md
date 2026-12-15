# The company – build steps

Design: [communication.md](../communication.md), messages (3) and (4). Each step works before the next starts.

## Step 1 – Engine + GM + learning (done 2026-12-15)
- [x] Tables: employees, tasks, task_steps, mistakes + mistake_tags, lessons + lesson_targets, lesson_progress, retros; views employee_lessons and performance ([db/schema.sql](../db/schema.sql))
- [x] Engine with the hard block ([src/company.ts](../src/company.ts)) and the command line `npm run -s task -- ...` ([src/task.ts](../src/task.ts))
- [x] GM agent file ([.claude/agents/gm.md](../.claude/agents/gm.md))
- [x] App pages: tasks (create, approve, ask for changes, cancel), company lessons (approve, reject), performance
- [x] Dummy task test from start to end ([src/company.test.ts](../src/company.test.ts))
- [x] Wael: a first real small task through the app, run by Claude with the GM (task 4, three stories)

## Step 2 – Creation + Quality + settings + batch (built 2026-12-15)
- [x] Agent files: writer, designer, editor, reviewer; the review is the verdict on the step itself (no separate reviewer steps)
- [x] Standards table with the rules for all employees as proposed rows; Wael approves them in the app; `task standards` shows the approved ones
- [x] Settings page (message 4): days, daily mix, platform and time per type, gap, batch size, what a batch makes, ElevenLabs estimate and remaining credits
- [x] «جهّز دفعة» makes the empty posts of the next days and a task for the GM; posts get `task_id` and `platforms`
- [x] Text approval before media: `text_review` → `text_ok`; employees write posts only through `task post`, media only after the text is approved
- [ ] Wael: approve the standards and fill in the daily mix
- [x] Archive the old unscheduled posts: 39 archived on 2026-12-15 after Wael's yes (backup `output/backup-before-archive.sql`)
- [ ] First real batch, run by the GM, writer, reviewer, then designer and editor
- [x] Reel «قرار واضح»: added for 2026-12-15 20:00, waiting for Wael's approval

## Step 3 – Learning employee + retro
## Step 4 – Publisher
## Step 5 – Research
## Step 6 – Development + Analytics (experiments table)
