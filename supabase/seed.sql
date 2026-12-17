-- Crystal People (Lite): demo seed data for a cold-chain warehouse in Kolkata.
-- Run AFTER schema.sql. Safe to re-run: it wipes and recreates all demo data.
--
-- DEMO ONLY: every user's PIN is 1234. PINs are bcrypt-hashed here by pgcrypto
-- (crypt + gen_salt('bf') -> $2a$ hashes, verified compatible with bcryptjs).
--
-- Review months are computed relative to today in Asia/Kolkata time:
-- the last 6 completed months are filled, the current month is left empty so
-- the manager has reviews to write in the demo.

begin;

truncate table public.reviews, public.ai_summaries, public.people;

-- ---------------------------------------------------------------------------
-- People: 1 manager + 20 employees reporting to her
-- ---------------------------------------------------------------------------
with manager as (
  insert into public.people (name, role, designation, department, pin_hash, preferred_language, created_at)
  values (
    'Ananya Sen', 'manager', 'Operations Manager', 'Warehouse Operations',
    extensions.crypt('1234', extensions.gen_salt('bf')), 'en', now() - interval '4 years'
  )
  returning id
)
insert into public.people (name, role, designation, department, manager_id, pin_hash, preferred_language, created_at)
select
  e.name, 'employee', e.designation, e.department, manager.id,
  extensions.crypt('1234', extensions.gen_salt('bf')), e.lang, e.joined_at
from manager
cross join (
  values
    ('Rahul Das',            'Warehouse Associate',     'Warehouse Operations', 'bn', now() - interval '14 months'),
    ('Priya Ghosh',          'Inventory Controller',    'Inventory',            'bn', now() - interval '2 years'),
    ('Mohammed Arif Ansari', 'Forklift Operator',       'Warehouse Operations', 'hi', now() - interval '18 months'),
    ('Sanjay Yadav',         'Forklift Operator',       'Warehouse Operations', 'hi', now() - interval '3 years'),
    ('Rina Mondal',          'Warehouse Associate',     'Warehouse Operations', 'bn', now() - interval '20 months'),
    ('Arijit Banerjee',      'Quality Checker',         'Quality Assurance',    'bn', now() - interval '4 years'),
    ('Sneha Chatterjee',     'Cold Storage Supervisor', 'Cold Storage',         'en', now() - interval '5 years'),
    ('Debasish Roy',         'Dispatch Coordinator',    'Dispatch',             'bn', now() - interval '3 years'),
    ('Kavita Sharma',        'Inventory Controller',    'Inventory',            'hi', now() - interval '30 months'),
    -- New joiner: joined early in the month before last, so only 2 reviews.
    ('Ayesha Khatun',        'Warehouse Associate',     'Warehouse Operations', 'en',
       (date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '2 months' + interval '2 days 10 hours')
         at time zone 'Asia/Kolkata'),
    ('Subhajit Paul',        'Fleet Coordinator',       'Fleet & Transport',    'bn', now() - interval '2 years'),
    ('Amit Kumar Singh',     'Forklift Operator',       'Warehouse Operations', 'hi', now() - interval '26 months'),
    ('Pooja Saha',           'Dispatch Coordinator',    'Dispatch',             'bn', now() - interval '16 months'),
    ('Sourav Dutta',         'Cold Storage Supervisor', 'Cold Storage',         'en', now() - interval '6 years'),
    ('Neha Agarwal',         'Quality Checker',         'Quality Assurance',    'hi', now() - interval '22 months'),
    ('Rakesh Prasad',        'Fleet Coordinator',       'Fleet & Transport',    'hi', now() - interval '3 years'),
    ('Tanmoy Bose',          'Warehouse Associate',     'Cold Storage',         'bn', now() - interval '15 months'),
    ('Farhan Qureshi',       'Warehouse Associate',     'Cold Storage',         'en', now() - interval '28 months'),
    ('Moumita Sarkar',       'Inventory Controller',    'Inventory',            'bn', now() - interval '19 months'),
    ('Vikram Mishra',        'Dispatch Coordinator',    'Dispatch',             'en', now() - interval '2 years')
) as e(name, designation, department, lang, joined_at);

-- ---------------------------------------------------------------------------
-- Reviews: last 6 completed months (months_ago 6 = oldest, 1 = last month)
-- Columns: name, months_ago, output_quality, attendance, teamwork, comment,
--          days until employee acknowledged (null = not acknowledged), employee response
-- ---------------------------------------------------------------------------
with
base as (
  select date_trunc('month', now() at time zone 'Asia/Kolkata')::date as current_month
),
manager as (
  select id from public.people where role = 'manager' and name = 'Ananya Sen'
),
v (name, months_ago, oq, att, tw, comment, ack_after_days, response) as (
  values
    -- Rahul Das: steadily improving
    ('Rahul Das', 6, 2, 3, 2, 'Needs to improve.', null::int, null::text),
    ('Rahul Das', 5, 2, 3, 3, 'Slow on picking. Needs to improve.', null, null),
    ('Rahul Das', 4, 3, 3, 3, 'Picking accuracy is better this month: 2 short-picks on the Spencer''s order versus 6 last month. Keep double-checking the pick list against the bin label.', 2, 'Thank you. I will check the bin label before every pick.'),
    ('Rahul Das', 3, 3, 4, 3, 'Punctual all month and picking errors down to one. Still hesitant to step in when the chiller dock gets busy; ask for help early instead of waiting.', null, null),
    ('Rahul Das', 2, 4, 4, 4, 'Clear progress: zero short-picks in the second half of the month, and he covered the evening shift handover without being asked. Good FIFO discipline on the dairy racks.', null, null),
    ('Rahul Das', 1, 4, 4, 5, 'Most consistent month so far. Pick accuracy 99.6%, on time every shift, and he showed the new joiner cold-room PPE and door discipline. Next step: learn the WMS cycle-count screen.', null, null),

    -- Priya Ghosh: steadily improving
    ('Priya Ghosh', 6, 3, 4, 3, 'Satisfactory work.', null, null),
    ('Priya Ghosh', 5, 3, 4, 3, 'Okay this month. Needs to be faster.', null, null),
    ('Priya Ghosh', 4, 3, 4, 4, 'Cycle count variance came down to 1.8%. Reconciliation sheets are still submitted a day late in some weeks; aim to close them by Friday.', 1, 'Noted. I will close the reconciliation by Friday from next week.'),
    ('Priya Ghosh', 3, 4, 4, 4, 'Closed every weekly reconciliation on time and caught a batch of near-expiry paneer before it shipped. Good attention to FIFO on the frozen side.', null, null),
    ('Priya Ghosh', 2, 4, 5, 4, 'Inventory variance under 1% for the first time. She also set up the expiry-date sheet the dispatch team now checks every morning.', null, null),
    ('Priya Ghosh', 1, 5, 5, 4, 'Excellent month: zero unexplained variances, and the quarterly audit closed with no findings on her racks. Could share her reconciliation checklist with the night shift.', null, null),

    -- Mohammed Arif Ansari: steadily improving
    ('Mohammed Arif Ansari', 6, 2, 4, 3, 'Needs to be more careful.', null, null),
    ('Mohammed Arif Ansari', 5, 3, 4, 3, 'Two minor rack scrapes. Be careful.', null, null),
    ('Mohammed Arif Ansari', 4, 3, 4, 3, 'No incidents this month, but pallet put-away in the -18°C chamber is slow. Plan the route before entering to cut door-open time.', null, null),
    ('Mohammed Arif Ansari', 3, 3, 5, 4, 'Put-away time down noticeably and door-open time in the freezer chamber is within the 90-second limit. Pre-shift forklift checklist filled every day.', null, null),
    ('Mohammed Arif Ansari', 2, 4, 5, 4, 'Zero incidents for the third month running and the fastest put-away on the morning shift. Helped cover Sanjay''s bay when he was absent.', null, null),
    ('Mohammed Arif Ansari', 1, 4, 5, 4, 'Steady, safe and quick. Battery-change logs and daily checklists complete. Ready to start the reach-truck certification.', null, null),

    -- Sanjay Yadav: attendance problem for the last 3 months
    ('Sanjay Yadav', 6, 4, 4, 3, 'Good work overall.', null, null),
    ('Sanjay Yadav', 5, 4, 4, 4, 'Good operator, keep it up.', null, null),
    ('Sanjay Yadav', 4, 4, 3, 4, 'Handling is good and no incidents. Late for three morning shifts this month; the 6 AM reefer unloading cannot start without you.', null, null),
    ('Sanjay Yadav', 3, 3, 2, 3, 'Absent 4 days without prior notice and late on 5 shifts. Inbound reefer trucks waited over an hour twice. We need to talk about what is going on.', 5, 'Sorry ma''am, my father was in hospital. I will inform the shift lead in advance.'),
    ('Sanjay Yadav', 2, 3, 2, 3, 'Attendance is still a problem: 3 unplanned absences and repeated late starts. When present, handling is careful. Please inform the shift lead before 5 AM if you cannot come.', null, null),
    ('Sanjay Yadav', 1, 3, 1, 3, 'Missed 6 shifts this month, 4 without informing anyone, and the freezer chamber put-away backlog grew to two days. We will start an attendance improvement plan this month.', null, null),

    -- Rina Mondal: attendance problem for the last 2 months
    ('Rina Mondal', 6, 3, 4, 4, 'Good team player.', null, null),
    ('Rina Mondal', 5, 4, 4, 4, 'Good work this month.', null, null),
    ('Rina Mondal', 4, 3, 4, 4, 'Packing quality is fine and she works well with dispatch. Labels on two cartons were placed over the temperature indicator; put them on the side panel.', 2, 'Okay, I will put labels on the side panel from now.'),
    ('Rina Mondal', 3, 4, 3, 4, 'Good month for packing accuracy. Left early twice without handing over open orders to the next shift.', null, null),
    ('Rina Mondal', 2, 3, 2, 3, 'Late on 6 days and two unplanned leaves. Shift handover notes were missing on three evenings, which caused a missed dispatch for Metro.', null, null),
    ('Rina Mondal', 1, 3, 2, 3, 'Attendance has not improved: 5 late arrivals and 2 absences. Work quality is fine when present. Let us agree on a fixed shift that works for you.', null, null),

    -- Arijit Banerjee: consistently strong, then a sudden output-quality drop last month
    ('Arijit Banerjee', 6, 4, 5, 4, 'Very good work.', null, null),
    ('Arijit Banerjee', 5, 5, 5, 4, 'Excellent, keep it up.', null, null),
    ('Arijit Banerjee', 4, 4, 5, 4, 'Inbound temperature checks done on every reefer with probe readings logged. Rejected a pharma consignment that arrived at 9.2°C, which was exactly right.', 3, 'Thank you. I followed the cold-chain SOP.'),
    ('Arijit Banerjee', 3, 5, 5, 4, 'Thorough QC month: no missed temperature logs, and he trained two associates on probe calibration.', null, null),
    ('Arijit Banerjee', 2, 4, 5, 5, 'Reliable as always. Temperature log audit 100% complete. Helped dispatch with labelling checks during the festival rush.', null, null),
    ('Arijit Banerjee', 1, 2, 5, 4, 'Unusual month. Missed the temperature excursion in Chamber 3 on two nights (logged at 7.8°C, no alert raised), and one batch of frozen peas was released without the QC stamp. Attendance and teamwork still good; let us find out what changed.', null, null),

    -- Sneha Chatterjee: consistently strong
    ('Sneha Chatterjee', 6, 4, 5, 4, 'Good supervisor.', null, null),
    ('Sneha Chatterjee', 5, 5, 5, 4, 'Very good month.', null, null),
    ('Sneha Chatterjee', 4, 5, 5, 5, 'Ran the chamber defrost schedule without a single excursion. Temperature logs signed off every 4 hours, and her shift handovers are the clearest in the warehouse.', null, null),
    ('Sneha Chatterjee', 3, 5, 5, 4, 'Handled the compressor failure in Chamber 2 calmly: moved 140 pallets to the backup chamber within 2 hours with no product loss.', 1, 'Thank you. The whole night team helped with the move.'),
    ('Sneha Chatterjee', 2, 5, 5, 5, 'Outstanding. Cold-room door discipline audit 100% on her shifts, and she coached two associates on FIFO rotation.', null, null),
    ('Sneha Chatterjee', 1, 5, 4, 5, 'Another strong month. One late arrival due to the transport strike, otherwise flawless. Ready to lead the new chamber commissioning.', null, null),

    -- Debasish Roy: consistently strong
    ('Debasish Roy', 6, 4, 4, 4, 'Good work overall.', null, null),
    ('Debasish Roy', 5, 4, 5, 4, 'Good dispatch work this month.', null, null),
    ('Debasish Roy', 4, 5, 5, 4, 'Dispatch accuracy 99.8% across 1,240 orders. Pre-cooling of reefer trucks verified before every load.', null, null),
    ('Debasish Roy', 3, 5, 5, 5, 'Zero wrong dispatches, and every truck left within its slot during the Puja rush. Great coordination with the fleet team.', 2, null),
    ('Debasish Roy', 2, 5, 4, 5, 'Strong month. Built the route-wise loading plan that cut average dock time by 15 minutes.', null, null),
    ('Debasish Roy', 1, 5, 5, 4, 'Consistently excellent. Dispatch accuracy 100%, and all temperature data loggers attached and started before departure.', null, null),

    -- Kavita Sharma: consistently strong
    ('Kavita Sharma', 6, 5, 4, 4, 'Very good work.', null, null),
    ('Kavita Sharma', 5, 4, 5, 5, 'Good work, very reliable.', null, null),
    ('Kavita Sharma', 4, 5, 5, 4, 'Cycle counts on time every week with variance under 0.5%. FIFO rotation on the dairy and ice-cream racks is textbook.', null, null),
    ('Kavita Sharma', 3, 5, 5, 5, 'Led the half-yearly stock audit with zero discrepancies on her zones. Always shares updates at the shift handover.', null, null),
    ('Kavita Sharma', 2, 4, 5, 5, 'Strong month. Flagged 32 cartons nearing expiry early enough to move them through priority dispatch.', null, null),
    ('Kavita Sharma', 1, 5, 5, 5, 'Excellent all round. Trained Ayesha on the WMS bin-transfer screen and still closed every count on time.', null, null),

    -- Ayesha Khatun: new joiner, only 2 months of history
    ('Ayesha Khatun', 2, 3, 5, 4, 'Good first month. Learning pick-and-pack quickly and always on time. Needs more practice reading batch codes on frozen cartons.', null, null),
    ('Ayesha Khatun', 1, 4, 5, 4, 'Settling in well: pick accuracy above 98% and she asks good questions at handovers. Next: get certified on cold-room PPE and the -18°C chamber entry procedure.', null, null),

    -- Subhajit Paul: sustained decline over the last 3 months
    ('Subhajit Paul', 6, 4, 4, 4, 'Good work.', null, null),
    ('Subhajit Paul', 5, 4, 5, 4, 'Good coordination with drivers.', null, null),
    ('Subhajit Paul', 4, 4, 4, 4, 'Reefer trucks dispatched on schedule, and the vehicle temperature-log printouts are filed for every trip.', null, null),
    ('Subhajit Paul', 3, 3, 4, 3, 'Two trucks left without the reefer unit pre-cooled to setpoint. The handover with the dispatch team has become less clear.', null, null),
    ('Subhajit Paul', 2, 3, 3, 3, 'Trip temperature logs missing for 9 trips, and two drivers reported late route sheets. Late on 3 shifts. Please check in with me this week.', null, null),
    ('Subhajit Paul', 1, 2, 3, 2, 'Third month of decline: one consignment for Howrah arrived at 11°C because the reefer was switched off during a halt and the driver had not been briefed. Coordination with dispatch has broken down. Let us agree on a clear plan together.', null, null),

    -- Amit Kumar Singh: steady
    ('Amit Kumar Singh', 6, 3, 4, 4, 'Satisfactory work.', null, null),
    ('Amit Kumar Singh', 5, 4, 4, 3, 'Good work overall.', null, null),
    ('Amit Kumar Singh', 4, 3, 4, 4, 'Safe driving, no incidents. Pallet labels are sometimes scanned after put-away instead of before; scan first so the WMS location is right.', null, null),
    ('Amit Kumar Singh', 3, 4, 4, 4, 'Steady month. Scan-before-put-away is now consistent. Good support during the inbound peak.', null, null),
    ('Amit Kumar Singh', 2, 4, 4, 3, 'Reliable on shift. Could communicate more at handovers: two half-finished put-aways were not mentioned to the next shift.', null, null),
    ('Amit Kumar Singh', 1, 4, 4, 4, 'Solid and safe. Handover notes have improved. Keep it up.', null, null),

    -- Pooja Saha: steady with one slip
    ('Pooja Saha', 6, 4, 4, 4, 'Good work.', null, null),
    ('Pooja Saha', 5, 3, 4, 4, 'Needs to be more careful.', null, null),
    ('Pooja Saha', 4, 4, 4, 4, 'Dispatch documents accurate and invoices matched to every load. Keep checking seal numbers against the challan.', null, null),
    ('Pooja Saha', 3, 4, 5, 4, 'Good month: on time every day and no wrong-dispatch complaints.', null, null),
    ('Pooja Saha', 2, 3, 4, 4, 'Two orders for Spencer''s went with the wrong batch and were caught at the customer dock. Re-check batch codes against the pick list before sealing.', null, null),
    ('Pooja Saha', 1, 4, 4, 4, 'Back on track: batch checks done for every order and no complaints this month.', null, null),

    -- Sourav Dutta: steady, good
    ('Sourav Dutta', 6, 4, 4, 4, 'Good work overall.', null, null),
    ('Sourav Dutta', 5, 4, 4, 3, 'Okay this month.', null, null),
    ('Sourav Dutta', 4, 4, 4, 4, 'Night-shift temperature logs complete. Door-open alarms in Chamber 1 rose this month; remind the team about strip curtains and closing doors during put-away.', null, null),
    ('Sourav Dutta', 3, 4, 4, 4, 'Door-open alarms down by half after the toolbox talk he ran. Good.', null, null),
    ('Sourav Dutta', 2, 4, 5, 4, 'Strong month. Managed the night shift alone for a week of leave cover without any excursions.', null, null),
    ('Sourav Dutta', 1, 4, 4, 4, 'Consistent. Next step: write up the defrost checklist so other shifts can follow it.', null, null),

    -- Neha Agarwal: steady
    ('Neha Agarwal', 6, 4, 5, 4, 'Good work.', null, null),
    ('Neha Agarwal', 5, 4, 4, 4, 'Satisfactory performance.', null, null),
    ('Neha Agarwal', 4, 4, 4, 4, 'QC checks complete on every inbound. Rejection notes could be more detailed for the supplier claims team.', null, null),
    ('Neha Agarwal', 3, 4, 4, 5, 'Rejection notes now include photos and probe readings; the supplier claim for the frozen fish lot was settled because of it.', null, null),
    ('Neha Agarwal', 2, 4, 4, 4, 'Steady month with all QC logs complete.', null, null),
    ('Neha Agarwal', 1, 4, 5, 4, 'Good month. Supported Arijit on the Chamber 3 checks. Keep up the detailed reporting.', null, null),

    -- Rakesh Prasad: average, improving slightly
    ('Rakesh Prasad', 6, 3, 3, 4, 'Needs to improve.', null, null),
    ('Rakesh Prasad', 5, 3, 4, 4, 'Average month.', null, null),
    ('Rakesh Prasad', 4, 3, 4, 4, 'Driver briefings happen, but route sheets are handed over late. Fuel and trip logs are complete.', null, null),
    ('Rakesh Prasad', 3, 4, 3, 4, 'Route sheets on time now. Late on four shifts this month, mostly Mondays.', null, null),
    ('Rakesh Prasad', 2, 3, 4, 4, 'Trips on schedule, but two reefer units were not checked before departure. Use the pre-trip checklist for every vehicle.', null, null),
    ('Rakesh Prasad', 1, 4, 4, 4, 'Pre-trip checklist used on every truck this month and no temperature complaints from customers. Good improvement.', null, null),

    -- Tanmoy Bose: steady
    ('Tanmoy Bose', 6, 3, 4, 3, 'Okay work this month.', null, null),
    ('Tanmoy Bose', 5, 3, 4, 4, 'Good work.', null, null),
    ('Tanmoy Bose', 4, 3, 4, 4, 'Picking speed is good, but two FIFO misses: newer stock picked while older batches were still on the rack.', 4, null),
    ('Tanmoy Bose', 3, 4, 4, 4, 'No FIFO misses this month. Good at keeping aisles clear for the forklifts.', null, null),
    ('Tanmoy Bose', 2, 3, 4, 4, 'Cold-room door left open twice during picking, triggering alarms. Close the door between trips even if you are coming straight back.', null, null),
    ('Tanmoy Bose', 1, 4, 4, 4, 'Door discipline much better and picking accurate. Steady month.', null, null),

    -- Farhan Qureshi: steady
    ('Farhan Qureshi', 6, 4, 4, 4, 'Good work overall.', null, null),
    ('Farhan Qureshi', 5, 4, 3, 4, 'Good, but be on time.', null, null),
    ('Farhan Qureshi', 4, 4, 4, 4, 'Loading and unloading of reefer trucks is quick and careful. Always wears full PPE in the freezer.', null, null),
    ('Farhan Qureshi', 3, 4, 4, 5, 'Great team player during the inbound surge; stayed back to finish the dairy unloading with the night shift.', null, null),
    ('Farhan Qureshi', 2, 4, 4, 4, 'Steady month with no damage claims.', null, null),
    ('Farhan Qureshi', 1, 4, 3, 4, 'Work quality is good. Late on three mornings this month; keep an eye on it.', null, null),

    -- Moumita Sarkar: steady
    ('Moumita Sarkar', 6, 4, 4, 4, 'Good work.', null, null),
    ('Moumita Sarkar', 5, 4, 4, 4, 'Satisfactory.', null, null),
    ('Moumita Sarkar', 4, 4, 4, 3, 'Cycle counts accurate. Short-stock updates reach the dispatch team late; share them at the morning huddle.', null, null),
    ('Moumita Sarkar', 3, 4, 4, 4, 'Morning stock-out list shared on time every day. Good.', null, null),
    ('Moumita Sarkar', 2, 4, 4, 4, 'Steady month. Reconciliation closed on time.', null, null),
    ('Moumita Sarkar', 1, 4, 5, 4, 'Good month with full attendance. Could take on training new inventory joiners.', null, null),

    -- Vikram Mishra: steady
    ('Vikram Mishra', 6, 3, 4, 4, 'Good work.', null, null),
    ('Vikram Mishra', 5, 4, 4, 4, 'Good work overall.', null, null),
    ('Vikram Mishra', 4, 4, 4, 4, 'Dispatch slots met on 95% of trucks. Temperature data loggers are sometimes started late; start them before loading, not after.', null, null),
    ('Vikram Mishra', 3, 4, 4, 4, 'Data loggers started before loading on every truck. Good fix.', null, null),
    ('Vikram Mishra', 2, 3, 4, 4, 'Two delayed dispatches because reefer pre-cooling was not confirmed with fleet. Check with the fleet team before calling trucks to the dock.', null, null),
    ('Vikram Mishra', 1, 4, 4, 5, 'Good month. Coordinated well with the fleet team despite their issues and helped cover Debasish''s shift.', null, null)
),
r as (
  select
    p.id as employee_id,
    manager.id as manager_id,
    (base.current_month - make_interval(months => v.months_ago))::date as review_month,
    v.oq, v.att, v.tw, v.comment, v.ack_after_days, v.response,
    -- Written a few days into the following month, at 11:00 IST (never in the future).
    least(
      now(),
      ((base.current_month - make_interval(months => v.months_ago - 1))::timestamp
        + make_interval(days => 1 + v.months_ago % 3, hours => 11)) at time zone 'Asia/Kolkata'
    ) as created_at
  from v
  join public.people p on p.name = v.name and p.role = 'employee'
  cross join base
  cross join manager
)
insert into public.reviews (
  employee_id, manager_id, review_month, output_quality, attendance, teamwork,
  comment, ai_assisted, employee_ack_at, employee_response, created_at, updated_at
)
select
  employee_id, manager_id, review_month, oq, att, tw,
  comment, false,
  case when ack_after_days is not null then created_at + make_interval(days => ack_after_days) end,
  response, created_at, created_at
from r;

commit;
