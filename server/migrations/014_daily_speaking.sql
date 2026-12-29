-- The daily base gains two speaking steps (config → internal.plan.daily_speaking). Days whose base was
-- complete before the change stay complete, so no streak is lost. Today is left open.
INSERT OR IGNORE INTO plan_checks (user_id, date, block, done_at)
SELECT c.user_id, c.date, b.block, MAX(c.done_at)
FROM plan_checks c CROSS JOIN (SELECT 'repeat' AS block UNION ALL SELECT 'interview') b
WHERE c.block IN ('vocab', 'shadowing', 'main') AND c.date < date('now', 'localtime')
GROUP BY c.user_id, c.date, b.block
HAVING COUNT(DISTINCT c.block) = 3;
