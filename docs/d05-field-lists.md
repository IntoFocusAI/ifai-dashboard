# D-05 Amazon required field lists per product type

**Approved 16 Nov 2026 by Brian Magazu (decision 100).** Built by worker 26.9, 11 Nov 2026;
updated by worker 28.3, 16 Nov 2026. Launched on these lists 8 Dec 2026 (decision 221). The lists
live only in the shared table `public.amazon_required_fields` (migration 20261117150000); the app
reads them from there (`lib/findability/amazon-field-lists.ts` keeps no copy). This page is the
evidence behind them.

## How the lists were built

- **One list per Amazon product type**, shared by every client. The product type is Keepa's
  `product_type_name` (Amazon's product type, for example GUITARS or FLASHLIGHT).
- **Sample:** the current Amazon best sellers in the product type's main category (Keepa best
  sellers, 11 Nov 2026), other brands only. Fender and Squier listings were dropped from the
  guitar sample; no Ledlenser listing was in the lighting samples. Each page was read with the
  Toolbelt Amazon scraper (`scrape_product`, raw fields), and the field set is the page's
  "Product details" and "Technical details" table (`product_details`).
- **Rule:** a field is on the list when at least 30% of the sampled competitor pages fill it.
- **Left off as identifiers or page facts** (the brief's list): `upc`, `ean`,
  `manufacturer_part_number`, `model_number`, `asin`, `brand_name`, `manufacturer`,
  `item_dimensions`, `item_weight`, `number_of_items`, `customer_reviews`,
  `warranty_description`.
- **Also left off (approved with the lists):** `best_sellers_rank`, `global_trade_identification_number`,
  `item_dimensions_l_x_w_x_h`, `item_dimensions_d_x_w_x_h` (dimension variants), `unit_count`
  and `number_of_packs` (counts, like `number_of_items`), `manufacturer_warranty_description`
  and `warranty_type` (warranty variants), `model_name`, `model_series`, `set_name` (naming),
  `item_type_name` (Amazon's category label), and `item_highlight` (a marketing line).
- **Spec check records it:** whether the current Amazon spec check stores the field for that
  client (Fender: 13 fields, Ledlenser: 13 fields). Amazon Specs judges only those fields as
  missing or present. The rest show as not checked, named in the asterisk tooltip.
- **Decision 100 (16 Nov 2026):** competitor product types judged by title are accepted;
  `white_brightness` and `light_output_maximum` are one field (filled when either is); beam
  distance stays off (under 30% fill); the variation fields `style_name` and `size` stay off;
  ELECTRIC_LIGHT and ELECTRIC_LANTERN have no list yet.

## Coverage of each client's listings (11 Nov 2026)

| Client | Product type | Listings | Share | List |
|---|---|---|---|---|
| Fender | GUITARS | 1,031 of 1,059 | 97.4% | Yes |
| Ledlenser | FLASHLIGHT | 152 of 181 | 84.0% | Yes |
| Ledlenser | ELECTRIC_LIGHT | 6 of 181 | 3.3% | No (decision 100) |
| Ledlenser | ELECTRIC_LANTERN | 5 of 181 | 2.8% | No (decision 100) |

Covered: Fender 97.4%, Ledlenser 84.0% (152 of 181).

**No approved list yet (decision 100):** the 6 ELECTRIC_LIGHT and 5 ELECTRIC_LANTERN Ledlenser
listings read "Not available*" for required fields, with a tooltip saying there is no approved
field list for that product type yet. They do not use another list and are not counted as
complete.

**Other types not covered** (from 8 Dec 2026 these listings also read "Not available*"; the
interim top-10-by-fill-rate rule is gone):

- Fender (28): STRINGED_INSTRUMENTS 16, no product type recorded 4,
  INSTRUMENT_PARTS_AND_ACCESSORIES 3, SHIRT 2, MUSICAL_INSTRUMENT_STRING 1, CAPACITOR 1,
  CARRIER_BAG_CASE 1.
- Ledlenser (18): UTILITY_HOLSTER_POUCH 4, OUTDOOR_RECREATION_PRODUCT 4, POWER_BANK 1,
  CHARGING_ADAPTER 1, HOME_LIGHTING_AND_LAMPS 1, CAMERA_LENS_FILTERS 1, WALL_PLATE 1,
  BICYCLE_LIGHT 1, CARRIER_BAG_CASE 1, LIGHT_FIXTURE 1, ELECTRONIC_CABLE 1,
  VEHICLE_LIGHT_ASSEMBLY 1.

## The lists

### GUITARS (guitars): 17 fields, 15 competitor listings

| Field id | Label | Competitors filling | Fill rate | Spec check records it |
|---|---|---|---|---|
| `back_material_type` | Back material | 15 of 15 | 100% | No |
| `body_material_type` | Body | 15 of 15 | 100% | Yes |
| `color` | Color | 15 of 15 | 100% | Yes |
| `guitar_bridge_system` | Bridge | 15 of 15 | 100% | Yes |
| `guitar_pickup_configuration` | Pickups | 15 of 15 | 100% | Yes |
| `hand_orientation` | Handedness | 15 of 15 | 100% | Yes |
| `instrument` | Instrument | 15 of 15 | 100% | No |
| `neck_material_type` | Neck | 15 of 15 | 100% | Yes |
| `top_material_type` | Top material | 15 of 15 | 100% | No |
| `fretboard_material_type` | Fretboard | 14 of 15 | 93% | Yes |
| `number_of_strings` | Strings | 14 of 15 | 93% | Yes |
| `string_material_type` | String material | 13 of 15 | 87% | No |
| `included_components` | Included components | 9 of 15 | 60% | No |
| `instrument_size` | Instrument size | 8 of 15 | 53% | No |
| `scale_length` | Scale length | 8 of 15 | 53% | Yes |
| `connector_type` | Connector type | 6 of 15 | 40% | No |
| `material_type` | Material | 5 of 15 | 33% | No |

### FLASHLIGHT (flashlights): 22 fields, 17 competitor listings

| Field id | Label | Competitors filling | Fill rate | Spec check records it |
|---|---|---|---|---|
| `additional_features` | Additional features | 17 of 17 | 100% | No |
| `color` | Color | 17 of 17 | 100% | Yes |
| `light_source_type` | Light source | 17 of 17 | 100% | Yes |
| `number_of_light_sources` | Number of light sources | 17 of 17 | 100% | No |
| `power_source` | Power source | 17 of 17 | 100% | Yes |
| `light_source_special_features` | Light special features | 16 of 17 | 94% | No |
| `water_resistance_level` | Water resistance | 16 of 17 | 94% | Yes |
| `white_brightness` or `light_output_maximum` | Brightness | 16 of 17 (`white_brightness` alone; either id counts) | 94% | Yes (`light_output_maximum`) |
| `battery_type` | Battery type | 15 of 17 | 88% | Yes |
| `included_components` | Included components | 15 of 17 | 88% | No |
| `material_type` | Material | 15 of 17 | 88% | Yes |
| `mounting_type` | Mounting type | 15 of 17 | 88% | No |
| `number_of_batteries` | Number of batteries | 15 of 17 | 88% | No |
| `item_shape` | Shape | 14 of 17 | 82% | No |
| `recommended_uses_for_product` | Recommended uses | 14 of 17 | 82% | No |
| `runtime` | Runtime | 13 of 17 | 76% | Yes |
| `battery_description` | Battery description | 12 of 17 | 71% | No |
| `finish_types` | Finish | 12 of 17 | 71% | No |
| `voltage` | Voltage | 9 of 17 | 53% | No |
| `battery_life` | Battery life | 7 of 17 | 41% | No |
| `light_source_wattage` | Light wattage | 7 of 17 | 41% | No |
| `wattage` | Wattage | 6 of 17 | 35% | No |

### ELECTRIC_LIGHT and ELECTRIC_LANTERN: no list yet

The lists first built for these two types (21 fields each, 12 and 17 competitor listings) were removed
by decision 100. The sampled ASINs below stay as the record of what was read.

## ASINs sampled

The ASIN is the one the scraped page returned (a variation link can land on a sibling ASIN).

- **GUITARS** (best sellers in Solid Body Electric Guitars, node 11971421; 15): B0010X7LF8 Yamaha,
  B001UR0TVM Yamaha, B07MLGTGXS Ibanez, B0943WH72B SAYHA, B0B3C32DDH Ktaxon, B0BYJD9ZWG Soulmate,
  B0CW8RF9JD AODSK, B0D5TSLBHB Leo Jaymz, B0D7PY7RRB Leo Jaymz, B0DCFWK4C7 EART, B0DCMKDZ35 Leo Jaymz,
  B0DQP56TT6 Enya, B0GGYTMN1Q AKLOT, B0H29CZ7FT Tostar, B0H8X4C5F9 Grote. Dropped: B0C24D1VXW and
  B0GY5CTYPM (Fender Squier).
- **FLASHLIGHT** (best sellers in Handheld Flashlights, node 2445457011, and Headlamps, node 3401361;
  17): B01DNDMSLY Lepro, B071SJ6NBS EverBrite, B08D66HCXW LHKNL, B08YM5S28F Eveready, B09WDGNHCY
  EverBrite, B0B4KJ3MWK BIAT, B0B9GVXLKB Blukar, B0BJPTVCRH Faxins, B0BL3ZVLLH WopkDupk, B0CBPHGWJ2
  Blukar, B0DJQF83C2 TrixHub, B0DT6SS412 Wuben, B0F4KXRGVT Klein Tools, B0GHR5DXFC Olight,
  B0GXYN6KJD Olight, B0H7W1Z2JQ ATFIXM, B0H82TDJFG Victoper.
- **ELECTRIC_LIGHT** (best sellers in Job Site Lighting, node 553504, where Ledlenser's
  ELECTRIC_LIGHT listings sit; 12): B00KWRM78E DeWalt, B08LQQN7VL EZRED, B0CC51Q3K2 Hotligh,
  B0D37LRKJ7 PacoLit, B0FGQ27B34 MechaniLite, B0GHF5Y4J3 Fibrave, B0GQ6VHMWM LNRYY, B0H4QGM83C
  ATFIXM, B0H73MVHD9 Ruboliy, B0H7QRS93P Jinlite, B0HCNFNRXM Ruboliy, B0HFJNVCWN Livowalny.
  Dropped as not portable lights: B01MDLWVRQ Globe Electric clamp lamp, B0DYDW1GNS Adiding and
  B0H7W3FJ5D Tanbaby ceiling garage lights.
- **ELECTRIC_LANTERN** (best sellers in Electric Lanterns, node 21222469011; 17): B0078ZTWP4 Lepro,
  B01C5QSENQ Etekcity, B0716JV1SG LuminAID, B07MKBKN4H FLY2SKY, B082HD5JDH Consciot, B083TXB5QY
  Lepro, B08BFC87D2 Lepro, B08YF4VY7P AlpsWolf, B0915B6X66 XTAUTO, B09329QHWN Energizer, B0BNZB7WNX
  ILEEDear, B0DKY1TY48 SSAV, B0DRR3GGY6 SAMUUN, B0DW48CVCY Lichamp, B0FL22QSGP Glocusent,
  B0GGHCPRVQ Glocusent, B0GTYWCJHX Westinghouse.

## Decisions (Brian Magazu, 16 Nov 2026, decision 100)

1. **Competitor product types** judged by title are accepted. No per-ASIN Keepa check is needed.
2. **Lumens appears twice on lighting pages:** `white_brightness` (16 of 17 flashlights) and
   `light_output_maximum` (10 of 17) count as one field. Either filled means filled. One entry in
   the list, in the required-field count, and in the missing-fields display. The 16 of 17 shown is
   `white_brightness` alone; the count of pages filling either id was not re-read.
3. **Beam distance** stays off the list: the spec check records `beam_distance`, which no competitor
   page shows under that id; Amazon pages use `light_path_distance` (under 30% of the flashlight sample).
4. **Variation fields** (`style_name`, `size`) stay off.
5. **ELECTRIC_LIGHT and ELECTRIC_LANTERN** get no list yet.

## Judging every field (live 8 Dec 2026)

From 8 Dec 2026 the spec checks (`fender_spec_readiness_audit` v17, `ledlenser_spec_readiness_audit`
v12) read every field on the listing's product type list from the Amazon page and store the result
in `amazon_spec_values.d05` (`product_type`, `list_source`, `expected`, `found`, `missing`, `fields`).
Specs Complete, Amazon attribute completeness and the Amazon Specs tab count each listing against
its list. A listing not yet read by the new check, or whose product type has no list, is left out
and the figure carries an asterisk saying how many were left out. With no listing judged the figure
reads "Not available*". The totals are computed in the app; the `canvas_metrics` view is unchanged.
