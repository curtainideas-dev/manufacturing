-- TCO51: give the Bracket option real parts.
--
-- 20261201090000_track_bracket_option.sql added Bracket (Standard / Extended)
-- to every track, but only wired TCO50's recipe to it. TCO51's face-fix
-- bracket stayed on Face fix, so an Extended TCO51 was priced and built as a
-- Standard one.
--
-- Decided 2026-12-01:
--   TCO51 Standard = Single 75-110mm F/Fix Bracket + 40mm Foot Cover
--                    (what Face fix supplied until now)
--   TCO51 Extended = Single 165mm Bracket 60mm Foot + 60mm Foot Cover
--                    (same quantity rule: 2 + one per 1000mm)
--
-- Existing face-fixed TCO51 windows were already set to Standard by the
-- earlier script, so they keep their bracket.
--
-- Run once, in the Supabase SQL editor. Applied 2026-12-01.

begin;

-- 1. The face-fix bracket and its 40mm cover move from Face fix to Standard.
update product_components
   set option_choice_id = (select c.id from product_option_choices c
                             join product_options o on o.id = c.option_id
                            where o.product_type = 'track' and o.code = 'bracket'
                              and c.value = 'STD')
 where id in ('25f31736-05d8-4e59-9b67-b93d72bfcd25',   -- Single 75-110mm F/Fix Bracket
              'e70211a7-dfb6-49c7-bea7-c78ab5050206');  -- 40mm Foot Cover

-- 2. Extended: 165mm bracket + 60mm cover, same spacing rule.
insert into product_components
  (product_id, component_id, cost_type, formula_deduction, formula_buffer,
   formula_divisor, formula_interval, sort_order, discount, option_choice_id)
select '0644925a-60c0-4ff7-8fbb-c17ffc8a2f93', comp.id, 'per_interval', 0, 2,
       75, 1000, 5, 0, ch.id
  from (values ('2af0f7ad-1e89-4251-aff9-b9f4cbbd5d3e'::uuid),   -- Single 165mm Bracket 60mm Foot
               ('a25e8a3d-45b8-4989-9d57-143b8749c736'::uuid))   -- 60mm Foot Cover
         as comp(id),
       product_option_choices ch
  join product_options o on o.id = ch.option_id
 where o.product_type = 'track' and o.code = 'bracket' and ch.value = 'EXT';

commit;

-- ============================================================================
-- VERIFY
-- ============================================================================
-- select coalesce(c.value, 'BASE') as choice, comp.name
--   from product_components pc
--   join components comp on comp.id = pc.component_id
--   left join product_option_choices c on c.id = pc.option_choice_id
--  where pc.product_id = '0644925a-60c0-4ff7-8fbb-c17ffc8a2f93'
--    and c.value in ('FACE', 'TOP', 'STD', 'EXT')
--  order by 1, 2;
-- Expect STD: 75-110mm bracket + 40mm Foot Cover;
--        EXT: Single 165mm bracket + 60mm Foot Cover;
--        TOP: Ceiling Fix Bracket + Ceiling Bracket Cover; FACE: nothing.
