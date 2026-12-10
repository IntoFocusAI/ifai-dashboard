/**
 * Change alerts: the trial switch (Brian Magazu, 10 Dec 2026, decision 254, answer 5: 7 days of
 * Slack only before clients see anything).
 *
 * While CHANGE_ALERTS_CLIENT_VISIBLE is false:
 *   - every alert is written with shadow = true and its Slack notes say "Shadow: the client does not see this yet";
 *   - loadActiveChanges returns no changes for a client viewer (staff still get theirs, marked by status);
 *   - the database policy shows clients only confirmed rows with shadow = false, so none.
 *
 * To go live after the trial (Brian Magazu approves, in a pull request):
 *   1. set CHANGE_ALERTS_CLIENT_VISIBLE to true here (the daily job and the read follow it);
 *   2. reschedule the hourly check with shadow off, in the SQL editor:
 *        select cron.alter_job((select jobid from cron.job where jobname = 'change_alerts_hourly'),
 *          command := 'select public.canvas_change_alerts_hourly(false)');
 * Alerts written during the trial stay shadow and never show to a client.
 */
export const CHANGE_ALERTS_CLIENT_VISIBLE = false;
