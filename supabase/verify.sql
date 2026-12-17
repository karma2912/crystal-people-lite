-- Crystal People (Lite): sanity checks after running schema.sql and seed.sql.
-- Read-only. Expected: people 21 (1 manager, 20 employees), reviews 116,
-- ai_summaries 0; 6 months x 20 reviews except the oldest 4 months have 19
-- (new joiner); nothing for the current month.

-- 1. Row counts per table
select 'people' as table_name, count(*) as row_count from public.people
union all select '  managers', count(*) from public.people where role = 'manager'
union all select '  employees', count(*) from public.people where role = 'employee'
union all select 'reviews', count(*) from public.reviews
union all select 'ai_summaries', count(*) from public.ai_summaries;

-- 2. Reviews per month (current month in Asia/Kolkata should be absent)
select to_char(review_month, 'Mon YYYY') as month,
       count(*) as reviews,
       round(avg(overall), 2) as avg_overall,
       count(*) filter (where employee_ack_at is not null) as acknowledged
  from public.reviews
 group by review_month
 order by review_month;

-- 3. One employee's history (Sanjay Yadav: attendance problem in the last 3 months)
select to_char(r.review_month, 'Mon YYYY') as month,
       r.output_quality, r.attendance, r.teamwork, r.overall,
       left(r.comment, 80) as comment,
       r.employee_ack_at is not null as acked,
       r.employee_response
  from public.reviews r
  join public.people p on p.id = r.employee_id
 where p.name = 'Sanjay Yadav'
 order by r.review_month desc;
