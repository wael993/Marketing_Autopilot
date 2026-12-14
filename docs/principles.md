# Principles

Rules for the whole project.

1. **Small steps.** Each stage works on its own before the next starts.
2. **Simple first.** No framework or new tool until a stage needs it.
3. **Human approval.** Nothing is posted publicly and no customer gets an AI reply without human approval, until the stage that explicitly allows it (auto-answers: stage 6, campaigns: stage 8), and then only within set limits.
4. **Secrets.** API keys and Meta access tokens only live in `.env`, never in code or in git.
5. **Customer data (GDPR).** Messenger messages and comments are personal data. Store only what is needed, and clear this with the company before stage 5.
6. **Company accounts.** Use company-owned accounts and keys only, with permission from whoever owns the Facebook Page / Meta Business account.
7. **Ready for other companies, without building it early.** Keep everything company-specific (name, brand profile, FAQ, account IDs) in data/config files, never hard-coded. Multi-company features themselves are only built in stage 7.
8. **Git.** Claude prepares changes; the developer reviews, commits and pushes.
9. **Ads.** Claude never publishes, changes or stops paid ads. The owner does that personally.
