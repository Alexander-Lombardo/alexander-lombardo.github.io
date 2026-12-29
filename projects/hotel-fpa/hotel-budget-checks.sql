-- Hotel budget review, December 2025. A 166-room hotel in the Southeast; name withheld.
-- Alexander Lombardo. Run with: sqlite3 -header -column :memory: ".read hotel-budget-checks.sql"

-- 1. The 17 reported lines, three columns each: 51 figures.
CREATE TABLE raw_metrics (
  metric TEXT PRIMARY KEY, unit TEXT,
  dec_2025_actual REAL, dec_2025_budget REAL, dec_2024_actual REAL
);
INSERT INTO raw_metrics VALUES
 ('room_nights_sold','nights',2973,4077,2956),
 ('occupancy','percent',57.8,79.2,57.4),
 ('average_daily_rate','USD',97.53,134.85,100.72),
 ('revenue_per_available_room','USD',56.34,106.84,57.86),
 ('room_revenue','USD',289946,549800,297729),
 ('food_and_beverage_revenue','USD',28857,96523,20056),
 ('other_operated_departments_revenue','USD',2769,6041,2650),
 ('misc_income','USD',-425,750,30),
 ('total_revenue','USD',321147,653114,320465),
 ('departmental_expenses','USD',157831,240038,200636),
 ('undistributed_expenses','USD',235898,214622,409187),
 ('gross_operating_profit','USD',-72582,198454,-289358),
 ('gross_operating_margin','percent',-22.6,30.4,-90.3),
 ('transient_nights','nights',2271,3093,1990),
 ('group_nights','nights',702,984,966),
 ('rooms_department_expenses','USD',128290,160062,144749),
 ('rooms_department_payroll','USD',73117,87144,72084);

-- The 17 metrics this case needs, and the only unit allowed for each.
CREATE TABLE expected_metrics (metric TEXT PRIMARY KEY, unit TEXT NOT NULL, sort_order INTEGER NOT NULL);
INSERT INTO expected_metrics VALUES
 ('room_nights_sold','nights',1), ('occupancy','percent',2), ('average_daily_rate','USD',3),
 ('revenue_per_available_room','USD',4), ('room_revenue','USD',5), ('food_and_beverage_revenue','USD',6),
 ('other_operated_departments_revenue','USD',7), ('misc_income','USD',8), ('total_revenue','USD',9),
 ('departmental_expenses','USD',10), ('undistributed_expenses','USD',11), ('gross_operating_profit','USD',12),
 ('gross_operating_margin','percent',13), ('transient_nights','nights',14), ('group_nights','nights',15),
 ('rooms_department_expenses','USD',16), ('rooms_department_payroll','USD',17);

-- Hotel size: 166 rooms x 31 days in December, assuming every room was available.
CREATE TABLE property (rooms INTEGER NOT NULL, days INTEGER NOT NULL);
INSERT INTO property VALUES (166, 31);

-- Turn three comparison columns into rows (17 metrics x 3 = 51).
CREATE VIEW raw_long AS
  SELECT '2025-12' AS period, 'actual' AS scenario, metric, unit, dec_2025_actual AS value_text FROM raw_metrics
  UNION ALL
  SELECT '2025-12', 'budget', metric, unit, dec_2025_budget FROM raw_metrics
  UNION ALL
  SELECT '2024-12', 'actual', metric, unit, dec_2024_actual FROM raw_metrics;

-- Clean table. The primary key makes a second copy of any figure impossible.
CREATE TABLE observations (
  period TEXT NOT NULL, scenario TEXT NOT NULL CHECK (scenario IN ('actual','budget')),
  metric TEXT NOT NULL REFERENCES expected_metrics(metric),
  unit TEXT NOT NULL CHECK (unit IN ('nights','USD','ratio')),
  value REAL NOT NULL,
  PRIMARY KEY (period, scenario, metric)
);

-- One row per period and scenario, one column per metric. Every later query reads this.
CREATE VIEW statement AS
SELECT period, scenario,
  MAX(CASE metric WHEN 'room_nights_sold' THEN value END) AS nights,
  MAX(CASE metric WHEN 'occupancy' THEN value END) AS occupancy,
  MAX(CASE metric WHEN 'average_daily_rate' THEN value END) AS adr,
  MAX(CASE metric WHEN 'revenue_per_available_room' THEN value END) AS revpar,
  MAX(CASE metric WHEN 'room_revenue' THEN value END) AS room_revenue,
  MAX(CASE metric WHEN 'food_and_beverage_revenue' THEN value END) AS fb_revenue,
  MAX(CASE metric WHEN 'other_operated_departments_revenue' THEN value END) AS other_revenue,
  MAX(CASE metric WHEN 'misc_income' THEN value END) AS misc_income,
  MAX(CASE metric WHEN 'total_revenue' THEN value END) AS total_revenue,
  MAX(CASE metric WHEN 'departmental_expenses' THEN value END) AS departmental,
  MAX(CASE metric WHEN 'undistributed_expenses' THEN value END) AS undistributed,
  MAX(CASE metric WHEN 'gross_operating_profit' THEN value END) AS gop,
  MAX(CASE metric WHEN 'gross_operating_margin' THEN value END) AS gop_margin,
  MAX(CASE metric WHEN 'transient_nights' THEN value END) AS transient_nights,
  MAX(CASE metric WHEN 'group_nights' THEN value END) AS group_nights,
  MAX(CASE metric WHEN 'rooms_department_expenses' THEN value END) AS rooms_expenses,
  MAX(CASE metric WHEN 'rooms_department_payroll' THEN value END) AS rooms_payroll
FROM observations GROUP BY period, scenario;

-- 2. Load the clean table.
-- Percentages become ratios here, once: 57.8 -> 0.578. Nothing later converts them again.
INSERT INTO observations
SELECT period, scenario, metric,
       CASE unit WHEN 'percent' THEN 'ratio' ELSE unit END,
       CASE unit WHEN 'percent' THEN CAST(value_text AS REAL) / 100.0 ELSE CAST(value_text AS REAL) END
FROM raw_long;

-- 3. 27 checks: 9 rules on each of the 3 columns.
-- Do the reported figures agree with each other? Tolerances match the precision printed in the report.
WITH s AS (SELECT * FROM statement CROSS JOIN property),
checks AS (
  SELECT period, scenario, 'revenue lines = total revenue' AS check_name,
         room_revenue + fb_revenue + other_revenue + misc_income AS calculated, total_revenue AS reported, 0.01 AS tolerance FROM s
  UNION ALL SELECT period, scenario, 'revenue - expenses = GOP', total_revenue - departmental - undistributed, gop, 0.01 FROM s
  UNION ALL SELECT period, scenario, 'transient + group = nights sold', transient_nights + group_nights, nights, 0.01 FROM s
  UNION ALL SELECT period, scenario, 'nights / available = occupancy', nights / (rooms * days), occupancy, 0.0005001 FROM s
  UNION ALL SELECT period, scenario, 'room revenue / nights = ADR', room_revenue / nights, adr, 0.005001 FROM s
  UNION ALL SELECT period, scenario, 'room revenue / available = RevPAR', room_revenue / (rooms * days), revpar, 0.005001 FROM s
  UNION ALL SELECT period, scenario, 'GOP / revenue = margin', gop / total_revenue, gop_margin, 0.0005001 FROM s
  -- Payroll sits inside rooms expenses, which sit inside departmental expenses. A positive excess is a problem.
  UNION ALL SELECT period, scenario, 'rooms expenses within departmental', MAX(0, rooms_expenses - departmental), 0, 0.01 FROM s
  UNION ALL SELECT period, scenario, 'payroll within rooms expenses', MAX(0, rooms_payroll - rooms_expenses), 0, 0.01 FROM s
)
SELECT period, scenario, check_name, calculated, reported, calculated - reported AS difference, tolerance,
       CASE WHEN ABS(calculated - reported) <= tolerance THEN 'PASS' ELSE 'FAIL' END AS result
FROM checks ORDER BY check_name, period DESC, scenario;

-- 4. The profit bridge.
-- Walk from a comparison GOP to actual GOP, against budget and prior year.
-- Volume is valued at the comparison ADR; rate at actual nights. Together they equal the room revenue change.
WITH a AS (SELECT * FROM statement WHERE period = '2025-12' AND scenario = 'actual'),
c AS (SELECT CASE scenario WHEN 'budget' THEN 'budget' ELSE 'prior year' END AS comparison, *
      FROM statement WHERE NOT (period = '2025-12' AND scenario = 'actual'))
SELECT comparison, 1 AS step, 'Starting GOP' AS driver, c.gop AS amount FROM c
UNION ALL SELECT comparison, 2, 'Rooms sold', (a.nights - c.nights) * c.room_revenue / c.nights FROM a, c
UNION ALL SELECT comparison, 3, 'Average daily rate, including mix', (a.room_revenue / a.nights - c.room_revenue / c.nights) * a.nights FROM a, c
UNION ALL SELECT comparison, 4, 'Food and beverage revenue', a.fb_revenue - c.fb_revenue FROM a, c
UNION ALL SELECT comparison, 5, 'Other operated departments revenue', a.other_revenue - c.other_revenue FROM a, c
UNION ALL SELECT comparison, 6, 'Miscellaneous income', a.misc_income - c.misc_income FROM a, c
UNION ALL SELECT comparison, 7, 'Departmental expenses', c.departmental - a.departmental FROM a, c
UNION ALL SELECT comparison, 8, 'Undistributed expenses', c.undistributed - a.undistributed FROM a, c
UNION ALL SELECT comparison, 9, 'Actual GOP', a.gop FROM a, c
ORDER BY comparison, step;

-- 5. Would a full hotel have met budget? Every unsold night at the actual rate, with no added cost.
WITH a AS (SELECT * FROM statement WHERE period = '2025-12' AND scenario = 'actual'),
b AS (SELECT * FROM statement WHERE scenario = 'budget')
SELECT rooms * days - a.nights AS unsold_nights, a.adr AS actual_rate,
       a.gop + (rooms * days - a.nights) * a.adr AS gop_if_full, b.gop AS budgeted_gop,
       b.gop - a.gop - (rooms * days - a.nights) * a.adr AS still_short
FROM a, b, property;
