-- Track options: drop "Operation", add "Bracket" (Standard / Extended).
--
-- Decided 2026-12-01:
--   * Every track is hand drawn, so Operation (one choice, HD) is no longer
--     asked. No recipe line hangs off HD, so deleting it removes no parts.
--   * In its place, face-fixed tracks are asked Standard or Extended bracket.
--     Top fix keeps the ceiling bracket and is not asked.
--   * TCO50 Standard = TCO50 85-110mm single F/Fix bracket 40mm foot
--                      + 40mm Foot Cover   (what Face fix supplied until now)
--     TCO50 Extended = Series 50 165mm single bracket 60mm foot
--                      + 60mm Foot Cover   (same quantity rule)
--
-- Options are shared by every track product. TCO51's face-fix brackets stay
-- on Face fix, so for TCO51 the new question changes nothing.
--
-- Run once, in the Supabase SQL editor. Applied 2026-12-01.

begin;

-- 1. Remove Operation (its single choice cascades with it).
delete from product_options
 where product_type = 'track' and code = 'operation';

-- 2. Add Bracket, asked only when Fixing = Face fix, in Operation's old slot.
insert into product_options
  (product_type, code, name, selection, required, sort_order,
   depends_on_code, depends_on_value)
values
  ('track', 'bracket', 'Bracket', 'single', true, 4, 'fixing', 'FACE');

insert into product_option_choices (option_id, value, label, sort_order, is_default)
select o.id, v.value, v.label, v.sort_order, v.is_default
  from product_options o,
       (values ('STD', 'Standard', 1, true),
               ('EXT', 'Extended', 2, false)) as v(value, label, sort_order, is_default)
 where o.product_type = 'track' and o.code = 'bracket';

-- 3. TCO50: the face-fix bracket and its 40mm cover move from Face fix to
--    Standard.
update product_components
   set option_choice_id = (select c.id from product_option_choices c
                             join product_options o on o.id = c.option_id
                            where o.product_type = 'track' and o.code = 'bracket'
                              and c.value = 'STD')
 where id in ('d491d6e1-40b7-46a8-813a-154060819fe6',   -- 85-110mm F/Fix bracket
              '1b7f655d-fdf2-48c0-9e9a-78eab3241f3b');  -- 40mm Foot Cover

-- 4. TCO50 Extended: 165mm bracket + 60mm cover, same spacing rule as the
--    standard bracket (2 + one per 1000mm).
insert into product_components
  (product_id, component_id, cost_type, formula_deduction, formula_buffer,
   formula_divisor, formula_interval, sort_order, discount, option_choice_id)
select '158bc9ff-12cd-4445-954f-9e96af51c8b0', comp.id, 'per_interval', 0, 2,
       75, 1000, 5, 0, ch.id
  from (values ('c18170ab-9f45-42cc-9060-d60188a718dd'::uuid),   -- Series 50 165mm single bracket 60mm foot
               ('a25e8a3d-45b8-4989-9d57-143b8749c736'::uuid))   -- 60mm Foot Cover
         as comp(id),
       product_option_choices ch
  join product_options o on o.id = ch.option_id
 where o.product_type = 'track' and o.code = 'bracket' and ch.value = 'EXT';

-- 5. Existing face-fixed windows had the standard bracket; record that, so
--    they keep their bracket and aren't flagged as missing an answer.
--    (fixing = 'FACE' is track-only; blinds use 'face_fix'.)
update mfg_windows
   set config = jsonb_set(config, '{options,bracket}', '"STD"')
 where config->'options'->>'fixing' = 'FACE'
   and not (config->'options' ? 'bracket');

commit;

-- ============================================================================
-- VERIFY
-- ============================================================================
-- select coalesce(c.value, 'BASE') as choice, comp.name
--   from product_components pc
--   join components comp on comp.id = pc.component_id
--   left join product_option_choices c on c.id = pc.option_choice_id
--  where pc.product_id = '158bc9ff-12cd-4445-954f-9e96af51c8b0'
--  order by 1, 2;
-- Expect STD: 85-110mm bracket + 40mm Foot Cover;
--        EXT: 165mm bracket + 60mm Foot Cover; FACE: nothing.
