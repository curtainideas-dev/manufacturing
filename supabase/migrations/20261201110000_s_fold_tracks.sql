-- S-Fold tracks: TCO50 and TCO51 each split into a Wave and an S-Fold product.
--
-- Decided 2026-12-01:
--   * Heading is a product, not an option. Carrier counts depend on heading
--     AND opening, and a recipe line can only depend on one answer, so a
--     Heading option would have needed an engine change. Part prices live on
--     the part, so both products still move together when a price changes;
--     a change to the recipe itself has to be made in both.
--   * TCO50 → "TCO50 Wave", TCO51 → "TCO51 Wave". Every existing job points
--     at these, and all of them are Wave.
--   * "TCO50 S-Fold" and "TCO51 S-Fold" are exact copies (brackets, options,
--     everything), except the three carrier lines: 54mm S-Fold Carrier on
--     the S-Fold charts instead of 60mm S-Wave Carrier on the Wave charts.
--   * 54mm S-Fold Carrier is priced the same as the Wave carrier: $0.50
--     ($250 per pack of 500), was $0.44.
--
-- Carrier charts: Track Co "Snap Stud Tape S-Fold" guide, 54mm sliders,
-- 108mm stud spacing (1 Feb 2019). Keys are each band's upper bound in mm,
-- as for the Wave charts; a width between two bands takes the next band up.
--   One Way          — carriers for the whole track (also Free hanging).
--   Centre Close     — carriers per curtain; the recipe line doubles it.
--
-- Run once, in the Supabase SQL editor. Applied 2026-12-01.

begin;

-- 1. Price the S-Fold carrier like the Wave one.
update components
   set pack_price = 250, unit_cost = 0.50
 where id = '4482a693-a62e-4def-af2c-f6e64d6b8a70';   -- 54mm S-Fold Carrier

-- 2. The two S-Fold carrier charts.
insert into width_schedules (name, qty_map) values
  ('S-Fold 54mm Sliders — One Way',
   '{"540":12,"650":14,"760":16,"870":18,"980":20,"1080":22,"1190":24,"1300":26,"1410":28,"1520":30,"1620":32,"1740":34,"1840":36,"1950":38,"2060":40,"2160":42,"2270":44,"2380":46,"2490":48,"2600":50,"2700":52,"2810":54,"2920":56,"3030":58,"3140":60,"3240":62,"3350":64,"3460":66,"3570":68,"3680":70,"3780":72,"3890":74,"4000":76,"4110":78,"4220":80,"4320":82,"4430":84,"4540":86,"4650":88,"4760":90,"4860":92,"4970":94,"5080":96,"5190":98,"5300":100,"5400":102,"5510":104,"5620":106,"5730":108,"5840":110,"5940":112,"6050":114,"6160":116,"6270":118,"6380":120,"6500":122}'::jsonb),
  ('S-Fold 54mm Sliders — Centre Close (per leaf)',
   '{"440":6,"660":8,"870":10,"1090":12,"1300":14,"1520":16,"1740":18,"1950":20,"2170":22,"2380":24,"2600":26,"2820":28,"3030":30,"3250":32,"3460":34,"3680":36,"3900":38,"4110":40,"4330":42,"4540":44,"4760":46,"4980":48,"5190":50,"5410":52,"5620":54,"5840":56,"6060":58,"6280":60,"6500":62}'::jsonb);

-- 3. The existing products become the Wave versions.
update products set name = 'TCO50 Wave' where id = '158bc9ff-12cd-4445-954f-9e96af51c8b0';
update products set name = 'TCO51 Wave' where id = '0644925a-60c0-4ff7-8fbb-c17ffc8a2f93';

-- 4. Copy each into an S-Fold product, then swap its carrier lines.
--    Copied column-for-column via jsonb, so nothing on a product or a recipe
--    line (discounts, kinds, roles, bands) is left behind.
do $$
declare
  src          record;
  new_id       uuid;
  wave_carrier uuid := '708ad56c-6789-4a3d-9657-1f75df4a4fc8';   -- 60mm S-Wave Carrier
  fold_carrier uuid := '4482a693-a62e-4def-af2c-f6e64d6b8a70';   -- 54mm S-Fold Carrier
  ow_wave      uuid := 'a8573fc7-b29b-4ea9-b18c-e83612f75644';   -- S-Wave One Way
  cc_wave      uuid := 'cab44b3d-0049-476d-b0c2-511e662eab46';   -- S-Wave Centre Close
  ow_fold      uuid;
  cc_fold      uuid;
  swapped      int;
begin
  select id into ow_fold from width_schedules where name = 'S-Fold 54mm Sliders — One Way';
  select id into cc_fold from width_schedules where name = 'S-Fold 54mm Sliders — Centre Close (per leaf)';

  for src in
    select * from products
     where id in ('158bc9ff-12cd-4445-954f-9e96af51c8b0', '0644925a-60c0-4ff7-8fbb-c17ffc8a2f93')
  loop
    new_id := gen_random_uuid();

    insert into products
    select * from jsonb_populate_record(null::products,
      to_jsonb(src) || jsonb_build_object(
        'id', new_id, 'created_at', now(),
        'name', replace(src.name, ' Wave', ' S-Fold')));

    insert into product_components
    select (jsonb_populate_record(null::product_components,
      to_jsonb(pc) || jsonb_build_object(
        'id', gen_random_uuid(), 'created_at', now(), 'product_id', new_id))).*
      from product_components pc
     where pc.product_id = src.id;

    update product_components
       set component_id      = fold_carrier,
           width_schedule_id = case width_schedule_id
                                 when ow_wave then ow_fold
                                 when cc_wave then cc_fold
                               end
     where product_id = new_id
       and component_id = wave_carrier
       and width_schedule_id in (ow_wave, cc_wave);
    get diagnostics swapped = row_count;

    -- Centre open, One way and Free hanging. Anything else means the Wave
    -- recipe isn't what this script expects; stop rather than half-convert.
    if swapped <> 3 then
      raise exception '% S-Fold: expected 3 carrier lines to swap, found %', src.name, swapped;
    end if;
  end loop;
end $$;

commit;

-- ============================================================================
-- VERIFY
-- ============================================================================
-- select p.name, c.value as opening, comp.name as carrier, ws.name as chart,
--        pc.formula_buffer as multiplier
--   from product_components pc
--   join products p         on p.id = pc.product_id
--   join components comp    on comp.id = pc.component_id
--   left join width_schedules ws on ws.id = pc.width_schedule_id
--   left join product_option_choices c on c.id = pc.option_choice_id
--  where p.name like 'TCO5%' and not p.archived
--    and pc.cost_type = 'fixed_per_width'
--  order by 1, 2;
-- Expect 12 rows: each of TCO50/TCO51 Wave/S-Fold with CO (×2, Centre
-- Close chart), FREE and OW (×1, One Way chart). Wave rows on 60mm S-Wave
-- Carrier and the S-Wave charts; S-Fold rows on 54mm S-Fold Carrier and the
-- S-Fold charts.
