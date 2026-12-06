/**
 * Seeds two demo accounts with realistic issues and comments.
 * Safe to run repeatedly: it only removes and recreates the demo accounts' data.
 *
 *   npm run seed
 */
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDb, disconnectDb, redact } from '../db/connect.js';
import { CommentModel } from '../models/comment.model.js';
import type { IssuePriority, IssueStatus } from '../models/constants.js';
import { IssueModel } from '../models/issue.model.js';
import { UserModel } from '../models/user.model.js';

const DEMO_PASSWORD = 'password123';

type SeedIssue = {
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  /** Hours before "now" the issue was opened. */
  hoursAgo: number;
  comments?: string[];
};

const alexIssues: SeedIssue[] = [
  {
    title: 'Checkout button does nothing on Safari 17',
    priority: 'high',
    status: 'in_progress',
    hoursAgo: 3,
    description:
      'Clicking “Pay now” on Safari 17.2 (macOS + iOS) has no effect. No network request is fired.\n\nSteps:\n1. Add any item to the cart\n2. Go to checkout\n3. Click “Pay now”\n\nConsole shows: `TypeError: structuredClone is not a function` coming from the payment SDK polyfill.',
    comments: [
      'Reproduced on iOS 17.2 as well. Chrome and Firefox are fine.',
      'The SDK pins an old polyfill — trying the 4.2 upgrade on a branch.',
    ],
  },
  {
    title: 'Password reset email lands in spam for Outlook users',
    priority: 'high',
    status: 'open',
    hoursAgo: 9,
    description: 'Several support tickets this week. SPF passes but DKIM alignment fails for the transactional domain.',
  },
  {
    title: 'Add CSV export to the reports page',
    priority: 'medium',
    status: 'open',
    hoursAgo: 20,
    description:
      'Finance needs to pull monthly numbers into spreadsheets. Export the currently filtered view, respecting the date range.',
  },
  {
    title: 'Dark mode: chart tooltips are unreadable',
    priority: 'low',
    status: 'open',
    hoursAgo: 26,
    description: 'Tooltip text is #222 on a #1a1a1a background. Should use the surface/ink tokens.',
  },
  {
    title: 'Rate-limit the public search endpoint',
    priority: 'high',
    status: 'open',
    hoursAgo: 31,
    description:
      'We saw ~40k requests/min from a single ASN on Tuesday. Add a token bucket per IP and return 429 with Retry-After.',
    comments: ['Cloudflare rule is in place as a stop-gap.'],
  },
  {
    title: 'Onboarding checklist does not remember dismissed steps',
    priority: 'medium',
    status: 'in_progress',
    hoursAgo: 40,
    description:
      'Dismissed steps reappear after a page refresh. We store them in component state only — persist per user.',
  },
  {
    title: 'Upgrade Node.js to 22 LTS on the build agents',
    priority: 'medium',
    status: 'closed',
    hoursAgo: 52,
    description: 'Node 18 is EOL. Update the base image and the `.nvmrc`.',
  },
  {
    title: 'Profile avatar upload fails for HEIC images',
    priority: 'medium',
    status: 'open',
    hoursAgo: 60,
    description:
      'iPhone photos are HEIC by default. Convert server-side or reject with a friendly message instead of a 500.',
  },
  {
    title: 'Typo in the pricing page FAQ',
    priority: 'low',
    status: 'closed',
    hoursAgo: 70,
    description: '“Annualy” → “Annually” in the third question.',
  },
  {
    title: 'Slow dashboard load for accounts with 10k+ projects',
    priority: 'high',
    status: 'in_progress',
    hoursAgo: 80,
    description:
      'p95 is 6.8s. The projects query does a collection scan — needs a compound index on (accountId, updatedAt).',
    comments: [
      'Added the index on staging: p95 down to 410ms.',
      'Rolling out to production after the 14:00 freeze lifts.',
    ],
  },
  {
    title: 'Keyboard shortcut cheatsheet (press ?)',
    priority: 'low',
    status: 'open',
    hoursAgo: 96,
    description: 'A modal listing all shortcuts, opened with `?`.',
  },
  {
    title: 'Session expires while editing long documents',
    priority: 'medium',
    status: 'open',
    hoursAgo: 110,
    description: 'Users lose work after 30 minutes of typing. Refresh the session on activity or warn before expiry.',
  },
  {
    title: 'Webhook retries never back off',
    priority: 'high',
    status: 'closed',
    hoursAgo: 130,
    description: 'Failed deliveries retry every second forever. Use exponential backoff with jitter, cap at 24h.',
  },
  {
    title: 'Add “Copy link” to the share menu',
    priority: 'low',
    status: 'closed',
    hoursAgo: 150,
    description: 'Small one — copy the canonical URL and show a toast.',
  },
  {
    title: 'Invoices show the wrong currency symbol for CHF',
    priority: 'medium',
    status: 'open',
    hoursAgo: 170,
    description: 'We render “$” for Swiss franc invoices. Use Intl.NumberFormat with the invoice currency.',
  },
  {
    title: 'Flaky test: notifications.spec › marks all as read',
    priority: 'low',
    status: 'in_progress',
    hoursAgo: 190,
    description: 'Fails ~1 in 15 runs on CI. Looks like a race between the optimistic update and the refetch.',
  },
  {
    title: 'Accessibility: modal focus is not trapped',
    priority: 'medium',
    status: 'open',
    hoursAgo: 210,
    description: 'Tabbing out of the “Invite teammate” modal moves focus to the page behind it.',
  },
  {
    title: 'Search ignores accents (é, ü, ñ)',
    priority: 'medium',
    status: 'closed',
    hoursAgo: 240,
    description: 'Searching “cafe” should match “Café”. Use a collation with strength 1 on the search index.',
  },
  {
    title: 'Mobile nav overlaps the cookie banner',
    priority: 'low',
    status: 'open',
    hoursAgo: 260,
    description: 'On screens under 380px the bottom nav covers the “Accept” button.',
  },
  {
    title: 'Audit log is missing role changes',
    priority: 'high',
    status: 'open',
    hoursAgo: 290,
    description:
      'Promoting a member to admin does not create an audit entry. Compliance requirement for the SOC 2 audit.',
  },
  {
    title: 'Remove the legacy v1 API endpoints',
    priority: 'medium',
    status: 'open',
    hoursAgo: 330,
    description: 'Traffic to /v1 has been zero for 60 days. Remove the routes, docs and SDK references.',
  },
  {
    title: 'Image gallery: lazy-load below-the-fold thumbnails',
    priority: 'low',
    status: 'closed',
    hoursAgo: 360,
    description: 'Use `loading="lazy"` and explicit width/height to avoid layout shift.',
  },
  {
    title: 'Two-factor recovery codes can be reused',
    priority: 'high',
    status: 'closed',
    hoursAgo: 400,
    description: 'A recovery code should be invalidated after one use. Security fix — backport to the 3.x branch.',
  },
  {
    title: 'Weekly digest email ignores the user’s timezone',
    priority: 'medium',
    status: 'in_progress',
    hoursAgo: 430,
    description: 'Digests go out at 09:00 UTC for everyone. Schedule per user at 09:00 local time.',
  },
  {
    title: 'Empty state for the projects page',
    priority: 'low',
    status: 'open',
    hoursAgo: 470,
    description: 'New accounts see a blank table. Add an illustration and a “Create your first project” button.',
  },
  {
    title: 'Error boundary swallows the stack trace in Sentry',
    priority: 'medium',
    status: 'closed',
    hoursAgo: 510,
    description: 'We call `captureMessage` instead of `captureException`, so stack traces are lost.',
  },
  {
    title: 'Bulk-archive selected tasks',
    priority: 'medium',
    status: 'open',
    hoursAgo: 560,
    description: 'Select multiple rows with shift-click and archive them in one request.',
  },
  {
    title: 'Date picker shows Sunday first for en-GB users',
    priority: 'low',
    status: 'open',
    hoursAgo: 600,
    description: 'Use the locale’s first day of the week (Intl.Locale#weekInfo).',
  },
  {
    title: 'Memory leak in the live-updates WebSocket client',
    priority: 'high',
    status: 'in_progress',
    hoursAgo: 650,
    description: 'Heap grows ~20MB/hour in long-lived tabs. Listeners are re-added on every reconnect.',
    comments: ['Heap snapshot attached in the drive folder — 14k detached listeners after 6h.'],
  },
  {
    title: 'Document the release process in the wiki',
    priority: 'low',
    status: 'closed',
    hoursAgo: 720,
    description: 'Write down branch naming, changelog generation and the rollback steps.',
  },
  {
    title: 'Unify button styles across settings pages',
    priority: 'low',
    status: 'open',
    hoursAgo: 800,
    description: 'Settings use three different primary button styles. Replace with the shared <Button> component.',
  },
  {
    title: 'GDPR: export all personal data as JSON',
    priority: 'medium',
    status: 'open',
    hoursAgo: 900,
    description: 'Users can request an export from Settings → Privacy. Generate in the background and email a link.',
  },
];

const samIssues: SeedIssue[] = [
  {
    title: 'Set up staging database backups',
    priority: 'high',
    status: 'open',
    hoursAgo: 5,
    description: 'Nightly snapshots with 14-day retention.',
  },
  {
    title: 'Write onboarding guide for new engineers',
    priority: 'medium',
    status: 'in_progress',
    hoursAgo: 48,
    description: 'Local setup, architecture overview, who to ask for what.',
  },
  {
    title: 'Clean up unused feature flags',
    priority: 'low',
    status: 'closed',
    hoursAgo: 120,
    description: '23 flags have been at 100% for over 90 days.',
  },
];

async function seedUser(name: string, email: string, issues: SeedIssue[], passwordHash: string) {
  const now = Date.now();
  const user = await UserModel.create({ name, email, passwordHash, issueCounter: issues.length });

  // Oldest first, so issue numbers increase with time.
  const ordered = [...issues].sort((a, b) => b.hoursAgo - a.hoursAgo);
  let commentTotal = 0;

  for (const [index, seed] of ordered.entries()) {
    const createdAt = new Date(now - seed.hoursAgo * 3_600_000);
    const updatedAt = seed.status === 'open' ? createdAt : new Date(createdAt.getTime() + 2 * 3_600_000);

    const issue = new IssueModel({
      owner: user._id,
      number: index + 1,
      title: seed.title,
      description: seed.description,
      status: seed.status,
      priority: seed.priority,
      commentCount: seed.comments?.length ?? 0,
      createdAt,
      updatedAt: updatedAt.getTime() > now ? createdAt : updatedAt,
    });
    await issue.save({ timestamps: false }); // keep the back-dated timestamps

    for (const [i, body] of (seed.comments ?? []).entries()) {
      const at = new Date(createdAt.getTime() + (i + 1) * 45 * 60_000);
      await new CommentModel({ issue: issue._id, author: user._id, body, createdAt: at, updatedAt: at }).save({
        timestamps: false,
      });
      commentTotal++;
    }
  }

  return { email, issues: ordered.length, comments: commentTotal };
}

async function main() {
  await connectDb(env.MONGODB_URI);
  console.log(`Seeding ${redact(env.MONGODB_URI)} …`);

  // Make sure the indexes declared in the schemas exist (and stale ones are dropped).
  await Promise.all([UserModel.syncIndexes(), IssueModel.syncIndexes(), CommentModel.syncIndexes()]);

  const demoEmails = ['demo@example.com', 'sam@example.com'];
  const existing = await UserModel.find({ email: { $in: demoEmails } }, { _id: 1 }).lean();
  const ids = existing.map((u) => u._id);
  const oldIssues = await IssueModel.find({ owner: { $in: ids } }, { _id: 1 }).lean();
  await CommentModel.deleteMany({ issue: { $in: oldIssues.map((i) => i._id) } });
  await IssueModel.deleteMany({ owner: { $in: ids } });
  await UserModel.deleteMany({ _id: { $in: ids } });

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, env.BCRYPT_ROUNDS);
  const results = [
    await seedUser('Alex Rivera', 'demo@example.com', alexIssues, passwordHash),
    await seedUser('Sam Chen', 'sam@example.com', samIssues, passwordHash),
  ];

  console.table(results);
  console.log(`Sign in with any of the emails above and the password "${DEMO_PASSWORD}".`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await disconnectDb();
  });
