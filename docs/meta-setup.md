# Meta setup (Facebook, Instagram, Messenger, comments)

> **Not needed for posting.** Since 2026-12-14 the plan is to publish through Metricool, so stages 3–4 need no Meta app.
> Keep this page for stage 5 (only if we build our own inbox) and stage 7. The stage numbers below are from the old plan.

What we need from Meta for stages 3–7. Researched 2026-12-14 from Meta docs and third-party guides.
**Items marked ⚠️ are not confirmed in Meta's own docs; check before building.**

## 1. Accounts the company must have (check now)

| What | Why | Who checks |
|---|---|---|
| Meta Business portfolio (business.facebook.com) | Owns the Page, Instagram account and our app | Company admin |
| Facebook **Page** of the company | Only Pages can be posted to by API (personal profiles cannot) | |
| Instagram **Business or Creator** account, linked to the Facebook Page | Personal Instagram accounts cannot publish by API | |
| Meta **developer account** (developers.facebook.com) for the developer | To create our app | Developer |
| Developer has a role on the Page (admin or editor with content rights) | Needed to get a Page access token | Page admin |

## 2. Our Meta app

One app in the company's business portfolio, used for all stages.

### Permissions per stage

| Stage | Feature | Permissions |
|---|---|---|
| 3 | Post to Facebook Page | `pages_manage_posts`, `pages_read_engagement`, `pages_show_list` |
| 4 | Post to Instagram | `instagram_business_content_publish` (+ basic Instagram permission) ⚠️ exact names depend on login type |
| 5 | Read likes, reach | `read_insights` / Instagram insights ⚠️ |
| 5 | Messenger inbox | `pages_messaging` |
| 5 | Read and reply to comments | `pages_read_user_content`, `pages_manage_engagement`, Instagram comment permissions ⚠️ |

### Access level

- **Standard Access** (default, no review): works for people with a role on the app, managing **our own** Page. Enough for stages 3–4.
- **Advanced Access** (needs **Business Verification** + **App Review**, each permission reviewed separately):
  - Stage 5: very likely needed for Messenger, because the people writing to us (customers) have no role on our app ⚠️
  - Stage 7: required to manage **other companies'** Pages and accounts.
- Business Verification can take a while. **Start it during stage 3 or 4**, not when stage 5 begins.

## 3. Tokens

- Flow: user logs in → short-lived user token → exchange for long-lived user token → `GET /me/accounts` → **Page access token**.
- A Page token made from a long-lived user token reportedly does not expire on a timer ⚠️
- Common mistake: posting with the user token instead of the Page token.
- Tokens and the app secret go in `.env` only (see [principles.md](principles.md)).

## 4. Limits to remember

- **Instagram:** publishing cap per account per 24 h (sources say 50 or 100 ⚠️). Read the live value from `GET /{ig-user-id}/content_publishing_limit`. Every Instagram post needs an image or video.
- **Instagram containers** expire if not published within 24 h.
- **Messenger:** we may reply freely only within 24 h of the customer's last message (standard messaging window). Later replies need special message tags ⚠️
- No fee per API call for posting.

## 5. Before stage 3: checklist

- [ ] Company has a Meta Business portfolio – admin: ___
- [ ] Facebook Page exists – admin: ___
- [ ] Instagram is a Business/Creator account and linked to the Page
- [ ] Developer gets a role on the Page and in the business portfolio
- [ ] Developer creates a Meta developer account
- [ ] Decide who approves posts (see [open-questions.md](open-questions.md))

## Sources
- Meta: [Pages API](https://developers.facebook.com/docs/pages-api/), [Page feed](https://developers.facebook.com/docs/graph-api/reference/page/feed/), [Permissions reference](https://developers.facebook.com/docs/permissions), [Messenger: create an app](https://developers.facebook.com/documentation/business-messaging/messenger-platform/create-an-app)
- Third-party: [upload-post.com](https://www.upload-post.com/facebook-graph-api/), [creatoros.ca](https://www.creatoros.ca/blog/facebook-graph-api-page-posting-without-app-review/), [blog.lots.social](https://blog.lots.social/instagram-api-publishing-limits-and-requirements), [outstand.so](https://www.outstand.so/blog/instagram-graph-api), [ot1-pro.com](https://ot1-pro.com/blog/meta-app-verification-2026-founder-guide)
