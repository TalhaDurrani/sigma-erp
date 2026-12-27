# Leave calendars and automatic accrual

In **People → Leave settings**, select the company and branch in the workspace switcher. Set the days of the week the branch works and the date that schedule takes effect. Add individual holidays or a yearly recurrence for a fixed month and day. Archive a holiday to exclude it from future calculations. A branch keeps the previous all-days behavior until its first working schedule takes effect. Attendance labels holidays and other non-working days. Managers can still record actual hours on those dates.

New leave requests store their chargeable dates at submission. Holidays and non-working weekdays do not use entitlement. A half-day request requires a working day. Approval charges the saved dates to the correct calendar years. Requests created before the migration retain their calendar-day calculation.

Under **Automatic leave accrual**, choose a tracked leave type, annual allowance, effective calendar year, grant frequency and optional carry-forward cap. Policies apply to active employees in the selected branch from their eligible joining period. An existing allocation counts toward the policy target. Monthly and twice-yearly schedules use cumulative two-decimal rounding. Carry-forward uses unused days from the immediately preceding year and creates the new-year balance when it does not already exist. A pending prior-year request delays automatic carry-forward until it is resolved. Schedule a future year to replace or disable a policy after grants have been recorded for that year.

## Rollout

1. Apply the additive tenant migration `20261210020000_hr_calendar_accrual` through the Sigma tenant migration process before deploying the updated app. Fresh tenant provisioning picks up the migration automatically.
2. Deploy the application and regenerated tenant Prisma client together.
3. Run `npm run hr:accrual` under the application process supervisor using the same master database configuration as the application. The worker checks active HR tenants at startup and every 15 minutes. For a single pass, run `npm run hr:accrual -- --once`. HR can also run due accrual from the selected branch’s settings.

The worker records each grant and updates the associated balance in the same PostgreSQL transaction. Concurrent runs and restarts use the same employee, leave type and period key. The grant log shows recorded periods and the amount credited.

## Acceptance

- `node tests/hr-time-and-leave.test.cjs` covers calendar calculation, half-days, timezone handling and accrual rounding.
- `node tests/hr-time-and-leave-database.test.cjs` replays tenant migrations in a dedicated local PostgreSQL database and checks existing requests, isolation, snapshot stability, concurrent accrual, rollover and duplicate rejection.
- Run the same database test with `--browser` after a production build to exercise settings, the independent worker, employee leave, approval and attendance. Playwright must be installed in the project or resolvable from `HR_BROWSER_TOOLS`. The test uses a standalone control database, a new tenant database and port 3165.
