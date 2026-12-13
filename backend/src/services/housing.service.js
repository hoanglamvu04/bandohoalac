import { propertyDetailsSchema } from '../validators/propertyDetails.validators.js';
import { pool } from '../database/pool.js';
import { SERVICE_AREA_GEOJSON_STRING } from '../config/mapCoverage.js';

const FPT_LNG = 105.52522;
const FPT_LAT = 21.01354;

function booleanValue(value) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

function numberOrNull(value) {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function mapHousingRow(row) {
  if (!row) return null;

  const hasStructuredHousing = row.housing_place_id !== null && row.housing_place_id !== undefined;

  return {
    id: String(row.id),
    name: row.name,
    slug: row.slug,
    description: row.description,
    address: row.address,
    phone: null,
    website: row.website,
    priceLevel: row.price_level,
    openingHours: row.opening_hours,
    rating: Number(row.rating_avg) || 0,
    reviews: Number(row.rating_count) || 0,
    lat: Number(row.lat),
    lng: Number(row.lng),
    category: row.category || 'Bất động sản',
    categorySlug: row.category_slug || 'bat-dong-san',
    isPartner: Boolean(row.is_partner),
    partnerName: row.partner_name || null,
    images: Array.isArray(row.images) ? row.images : [],
    thumbnails: Array.isArray(row.thumbnails) ? row.thumbnails : [],
    cardImages: Array.isArray(row.card_images) ? row.card_images : [],
    distanceToFptM: Number(row.distance_to_fpt_m) || 0,
    updatedAt: row.updated_at,
    ...(row.mirror_external_id ? {
      externalSource:'trohoalac', sourceLabel:'TRỌ HÒA LẠC',
      externalId:row.mirror_external_id, facilityId:row.mirror_facility_id,
      detailUrl:row.mirror_detail_url, roomType:row.mirror_room_type,
      offerKind:row.mirror_offer_kind, sourceStatus:row.mirror_status,
      availableSpots:numberOrNull(row.mirror_available_spots)??0,
      snapshotExpiresAt:row.mirror_expires_at,
      facilityListingCount:Number(row.mirror_facility_count)||1,
      facilityMinRent:numberOrNull(row.mirror_facility_min_rent)
    } : {}),
    housing: hasStructuredHousing ? {
      listingType: row.listing_type || 'RENT',
      listingStatus: row.listing_status || 'ACTIVE',
      lastConfirmedAt: row.last_confirmed_at || null,
      expiresAt: row.expires_at || null,
      propertyType: row.property_type || null,
      details: propertyDetailsSchema.safeParse(row.property_details || {}).data || {},
      roomTypeCount:Number(row.room_type_count)||0,
      totalPriceVnd: numberOrNull(row.total_price_vnd),
      contactName: row.contact_name || null,
      advertiserRole: row.advertiser_role || null,
      viewingAvailable: row.viewing_available === true,
      monthlyRent: numberOrNull(row.monthly_rent),
      depositAmount: numberOrNull(row.deposit_amount),
      areaM2: numberOrNull(row.area_m2),
      availabilityStatus: row.availability_status || 'UNKNOWN',
      availableRooms: numberOrNull(row.available_rooms),
      totalRooms: numberOrNull(row.total_rooms),
      electricityPricePerKwh: numberOrNull(row.electricity_price_per_kwh),
      waterPricePerPersonMonth: numberOrNull(row.water_price_per_person_month),
      parkingFeeMonthly: numberOrNull(row.parking_fee_monthly),
      hasAirConditioner: row.has_air_conditioner,
      hasWaterHeater: row.has_water_heater,
      hasPrivateBathroom: row.has_private_bathroom,
      hasLoft: row.has_loft,
      hasBalcony: row.has_balcony,
      hasParking: row.has_parking,
      allowsPets: row.allows_pets,
      curfewNote: row.curfew_note || null,
      availabilityNote: row.availability_note || null,
      contactZalo: null,
      availableFrom: row.available_from || null,
      lastVerifiedAt: row.housing_last_verified_at || null,
      verificationSource: row.verification_source || 'COMMUNITY'
    } : null
  };
}

const BASE_SELECT = `
  SELECT
    p.id,
    p.name,
    p.slug,
    p.description,
    p.address,
    p.phone,
    p.website,
    p.price_level,
    p.opening_hours,
    p.rating_avg,
    p.rating_count,
    p.updated_at,
    ST_X(p.location) AS lng,
    ST_Y(p.location) AS lat,
    c.name AS category,
    c.slug AS category_slug,
    EXISTS (
      SELECT 1
      FROM place_partners pp
      WHERE pp.place_id = p.id
        AND pp.status = 'ACTIVE'
    ) AS is_partner,
    (
      SELECT pp.partner_name
      FROM place_partners pp
      WHERE pp.place_id = p.id
        AND pp.status = 'ACTIVE'
      LIMIT 1
    ) AS partner_name,
    COALESCE((
      SELECT json_agg(pi.url ORDER BY pi.is_cover DESC, pi.id ASC)
      FROM place_images pi
      WHERE pi.place_id = p.id
    ), '[]'::json) AS images,
    COALESCE((
      SELECT json_agg(COALESCE(pi.thumbnail_url, pi.url) ORDER BY pi.is_cover DESC, pi.id ASC)
      FROM place_images pi
      WHERE pi.place_id = p.id
    ), '[]'::json) AS thumbnails,
    COALESCE((
      SELECT json_agg(COALESCE(pi.card_url, pi.thumbnail_url, pi.url) ORDER BY pi.is_cover DESC, pi.id ASC)
      FROM place_images pi
      WHERE pi.place_id = p.id
    ), '[]'::json) AS card_images,
    ROUND(ST_Distance(
      p.location::geography,
      ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography
    ))::int AS distance_to_fpt_m,
    hl.place_id AS housing_place_id,
    hl.listing_type,
    hl.listing_status,
    hl.last_confirmed_at,
    hl.expires_at,
    hl.property_type,
    hl.property_details,
    COALESCE(jsonb_array_length(hl.room_types),0) AS room_type_count,
    hl.total_price_vnd,
    hl.contact_name,
    hl.advertiser_role,
    (p.source IN ('USER','CTV') AND p.external_source IS NULL
      AND hl.property_type IS NOT NULL AND hl.listing_status='ACTIVE'
      AND (hl.expires_at IS NULL OR hl.expires_at>NOW())
      AND (hl.listing_type='SALE' OR hl.availability_status<>'FULL')
      AND EXISTS (SELECT 1 FROM users au WHERE au.id=p.created_by AND au.account_status='ACTIVE')
    ) AS viewing_available,
    hl.monthly_rent,
    hl.deposit_amount,
    hl.area_m2,
    hl.availability_status,
    hl.available_rooms,
    hl.total_rooms,
    hl.electricity_price_per_kwh,
    hl.water_price_per_person_month,
    hl.parking_fee_monthly,
    hl.has_air_conditioner,
    hl.has_water_heater,
    hl.has_private_bathroom,
    hl.has_loft,
    hl.has_balcony,
    hl.has_parking,
    hl.allows_pets,
    hl.curfew_note,
    hl.availability_note,
    hl.contact_zalo,
    hl.available_from,
    hl.last_verified_at AS housing_last_verified_at,
    hl.verification_source
  FROM places p
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN housing_listings hl ON hl.place_id = p.id
`;


 // Read model only. Negative virtual IDs are disjoint from real place IDs.
 // The mirror never enters native owner, contact, claims, stats or moderation tables.
 const MAP_CTE = `
 WITH hm9_active AS MATERIALIZED (
   SELECT * FROM trohoalac_rentals WHERE source='trohoalac' AND active AND expires_at>NOW()
 ), housing_map_places AS (
   SELECT id,name,slug,description,address,phone,website,price_level,opening_hours,
     rating_avg,rating_count,updated_at,location,category_id,status,source,external_source,created_by
   FROM places
   UNION ALL
   SELECT -r.id,r.title,NULL::text,r.room_type,r.area,NULL::text,NULL::text,NULL::text,NULL::text,
     0::numeric,0::integer,r.updated_at,r.location,c.id,'PUBLISHED','INTEGRATION','trohoalac',NULL::bigint
   FROM hm9_active r JOIN categories c ON c.slug='bat-dong-san'
 ), housing_map_rows AS (
   SELECT place_id,listing_type,listing_status,last_confirmed_at,expires_at,property_type,property_details,room_types,
     total_price_vnd,contact_name,advertiser_role,monthly_rent,deposit_amount,area_m2,availability_status,available_rooms,total_rooms,
     electricity_price_per_kwh,water_price_per_person_month,parking_fee_monthly,has_air_conditioner,has_water_heater,
     has_private_bathroom,has_loft,has_balcony,has_parking,allows_pets,curfew_note,availability_note,contact_zalo,
     available_from,last_verified_at,verification_source FROM housing_listings
   UNION ALL
   SELECT -r.id,'RENT','ACTIVE',NULL::timestamptz,r.expires_at,'HOUSE','{"subtype":"ROOM"}'::jsonb,'[]'::jsonb,
     NULL::bigint,NULL::text,NULL::text,r.price_vnd,NULL::integer,r.area_m2,
     CASE WHEN r.status='available' AND (r.available_rooms>0 OR r.available_spots>0) THEN 'AVAILABLE' ELSE 'UNKNOWN' END,
     r.available_rooms,NULL::integer,NULL::integer,NULL::integer,NULL::integer,
     NULL::boolean,NULL::boolean,NULL::boolean,NULL::boolean,NULL::boolean,NULL::boolean,NULL::boolean,
     NULL::text,r.room_type,NULL::text,NULL::date,NULL::timestamptz,'SOURCE'
   FROM hm9_active r
 ) `;
 const MAP_SELECT = BASE_SELECT
   .replace('FROM places p','FROM housing_map_places p')
   .replace('LEFT JOIN housing_listings hl ON hl.place_id = p.id','LEFT JOIN housing_map_rows hl ON hl.place_id = p.id LEFT JOIN hm9_active tr ON p.id=-tr.id')
   .replace(/COALESCE\(\(\s*SELECT json_agg\(pi\.url[\s\S]*?AS images,/, "COALESCE(tr.images::json, (SELECT json_agg(pi.url ORDER BY pi.is_cover DESC, pi.id ASC) FROM place_images pi WHERE pi.place_id=p.id), '[]'::json) AS images,")
   .replace(/COALESCE\(\(\s*SELECT json_agg\(COALESCE\(pi\.thumbnail_url[\s\S]*?AS thumbnails,/, "COALESCE(tr.images::json, (SELECT json_agg(COALESCE(pi.thumbnail_url,pi.url) ORDER BY pi.is_cover DESC,pi.id ASC) FROM place_images pi WHERE pi.place_id=p.id), '[]'::json) AS thumbnails,")
   .replace(/COALESCE\(\(\s*SELECT json_agg\(COALESCE\(pi\.card_url[\s\S]*?AS card_images,/, "COALESCE(tr.images::json, (SELECT json_agg(COALESCE(pi.card_url,pi.thumbnail_url,pi.url) ORDER BY pi.is_cover DESC,pi.id ASC) FROM place_images pi WHERE pi.place_id=p.id), '[]'::json) AS card_images,")
   .replace('hl.verification_source\n',`hl.verification_source,
     tr.external_id::text AS mirror_external_id,tr.facility_id::text AS mirror_facility_id,
     tr.detail_url AS mirror_detail_url,tr.room_type AS mirror_room_type,tr.offer_kind AS mirror_offer_kind,
     tr.status AS mirror_status,tr.available_spots AS mirror_available_spots,tr.expires_at AS mirror_expires_at,
     CASE WHEN tr.id IS NOT NULL THEN COUNT(*) OVER(PARTITION BY tr.facility_id,ST_X(tr.location),ST_Y(tr.location)) END AS mirror_facility_count,
     CASE WHEN tr.id IS NOT NULL THEN MIN(tr.price_vnd) OVER(PARTITION BY tr.facility_id,ST_X(tr.location),ST_Y(tr.location)) END AS mirror_facility_min_rent
 `);

export async function listHousingListings(filters = {}, db = pool) {
  const conditions = [
    "p.status = 'PUBLISHED'",
    "c.slug = 'bat-dong-san'",
    "(hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE')",
    "(hl.expires_at IS NULL OR hl.expires_at > NOW())"
  ];
  const params = [];
  if(filters.source==='trohoalac')conditions.push('tr.id IS NOT NULL');
  if(filters.source==='native')conditions.push('tr.id IS NULL');
  if(filters.mirrorId!==undefined){params.push(filters.mirrorId);conditions.push('tr.id = , supplied by validated POST area-search; not a query field.
  if (filters.areaPolygon) {
    params.push(filters.areaPolygon, SERVICE_AREA_GEOJSON_STRING);
    conditions.push('ST_Covers(ST_SetSRID(ST_GeomFromGeoJSON(
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push("(COALESCE(hl.available_rooms, 1) > 0 OR (tr.status='available' AND tr.available_spots>0))");
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), filters.fullMirror===true&&filters.source==='trohoalac'?500:100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = MAP_SELECT.replace(
    /^\s*SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = MAP_CTE + pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  if(Number.isSafeInteger(placeId)&&placeId<0){
    const result=await listHousingListings({source:'trohoalac',mirrorId:-placeId,limit:1});
    return result.items[0]||null;
  }
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
+params.length);}
  if(filters.offerKind){params.push(filters.offerKind);conditions.push('tr.offer_kind = , supplied by validated POST area-search; not a query field.
  if (filters.areaPolygon) {
    params.push(filters.areaPolygon, SERVICE_AREA_GEOJSON_STRING);
    conditions.push('ST_Covers(ST_SetSRID(ST_GeomFromGeoJSON($1),4326),p.location)');
    conditions.push('ST_Intersects(p.location,ST_SetSRID(ST_GeomFromGeoJSON($2),4326))');
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push('COALESCE(hl.available_rooms, 1) > 0');
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = BASE_SELECT.replace(
    /^SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
+params.length);}
  if(filters.roomType){params.push(filters.roomType);conditions.push("strpos(lower(public.hola_unaccent(COALESCE(tr.room_type,''))),lower(public.hola_unaccent($"+params.length+"))) > 0");}
  // Internal-only polygon, supplied by validated POST area-search; not a query field.
  if (filters.areaPolygon) {
    params.push(filters.areaPolygon, SERVICE_AREA_GEOJSON_STRING);
    conditions.push('ST_Covers(ST_SetSRID(ST_GeomFromGeoJSON($1),4326),p.location)');
    conditions.push('ST_Intersects(p.location,ST_SetSRID(ST_GeomFromGeoJSON($2),4326))');
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push('COALESCE(hl.available_rooms, 1) > 0');
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = BASE_SELECT.replace(
    /^SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
+(params.length-1)+'),4326),p.location)');
    conditions.push('ST_Intersects(p.location,ST_SetSRID(ST_GeomFromGeoJSON(
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push('COALESCE(hl.available_rooms, 1) > 0');
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = BASE_SELECT.replace(
    /^SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
+params.length);}
  if(filters.offerKind){params.push(filters.offerKind);conditions.push('tr.offer_kind = , supplied by validated POST area-search; not a query field.
  if (filters.areaPolygon) {
    params.push(filters.areaPolygon, SERVICE_AREA_GEOJSON_STRING);
    conditions.push('ST_Covers(ST_SetSRID(ST_GeomFromGeoJSON($1),4326),p.location)');
    conditions.push('ST_Intersects(p.location,ST_SetSRID(ST_GeomFromGeoJSON($2),4326))');
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push('COALESCE(hl.available_rooms, 1) > 0');
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = BASE_SELECT.replace(
    /^SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
+params.length);}
  if(filters.roomType){params.push(filters.roomType);conditions.push("strpos(lower(public.hola_unaccent(COALESCE(tr.room_type,''))),lower(public.hola_unaccent($"+params.length+"))) > 0");}
  // Internal-only polygon, supplied by validated POST area-search; not a query field.
  if (filters.areaPolygon) {
    params.push(filters.areaPolygon, SERVICE_AREA_GEOJSON_STRING);
    conditions.push('ST_Covers(ST_SetSRID(ST_GeomFromGeoJSON($1),4326),p.location)');
    conditions.push('ST_Intersects(p.location,ST_SetSRID(ST_GeomFromGeoJSON($2),4326))');
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push('COALESCE(hl.available_rooms, 1) > 0');
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = BASE_SELECT.replace(
    /^SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
+params.length+'),4326))');
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push('COALESCE(hl.available_rooms, 1) > 0');
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = BASE_SELECT.replace(
    /^SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
+params.length);}
  if(filters.offerKind){params.push(filters.offerKind);conditions.push('tr.offer_kind = , supplied by validated POST area-search; not a query field.
  if (filters.areaPolygon) {
    params.push(filters.areaPolygon, SERVICE_AREA_GEOJSON_STRING);
    conditions.push('ST_Covers(ST_SetSRID(ST_GeomFromGeoJSON($1),4326),p.location)');
    conditions.push('ST_Intersects(p.location,ST_SetSRID(ST_GeomFromGeoJSON($2),4326))');
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push('COALESCE(hl.available_rooms, 1) > 0');
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = BASE_SELECT.replace(
    /^SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
+params.length);}
  if(filters.roomType){params.push(filters.roomType);conditions.push("strpos(lower(public.hola_unaccent(COALESCE(tr.room_type,''))),lower(public.hola_unaccent($"+params.length+"))) > 0");}
  // Internal-only polygon, supplied by validated POST area-search; not a query field.
  if (filters.areaPolygon) {
    params.push(filters.areaPolygon, SERVICE_AREA_GEOJSON_STRING);
    conditions.push('ST_Covers(ST_SetSRID(ST_GeomFromGeoJSON($1),4326),p.location)');
    conditions.push('ST_Intersects(p.location,ST_SetSRID(ST_GeomFromGeoJSON($2),4326))');
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    conditions.push('hl.listing_type = $' + params.length);
  }

  if (filters.propertyType) {
    params.push(filters.propertyType);
    conditions.push('hl.property_type = $' + params.length);
  }

  if (filters.subtype) {
    params.push(filters.subtype);
    conditions.push("hl.property_details->>'subtype' = $" + params.length);
  }
  if (filters.furnishing) {
    params.push(filters.furnishing);
    conditions.push("hl.property_details->>'furnishing' = $" + params.length);
  }
  // Server-side PostGIS viewport predicate runs before pagination.
  if (['west', 'south', 'east', 'north'].every((key) => filters[key] !== undefined)) {
    params.push(
      Number(filters.west), Number(filters.south),
      Number(filters.east), Number(filters.north)
    );
    const n = params.length;
    conditions.push(
      'ST_Intersects(p.location, ST_MakeEnvelope($' + (n - 3) +
      ',$' + (n - 2) + ',$' + (n - 1) + ',$' + n + ',4326))'
    );
  }

  if (filters.q) {
    params.push(String(filters.q).trim());
    const ref = '$' + params.length;
    const folded = 'lower(public.hola_unaccent(' + ref + '))';
    conditions.push(
      "(lower(public.hola_unaccent(COALESCE(p.name, '') || ' ' || COALESCE(p.address, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(hl.availability_note, '') || ' ' || COALESCE(hl.curfew_note, ''))) LIKE '%' || " + folded + " || '%')"
    );
  }

  // Price and area must match the SAME room type.
  const roomCriteria = [
    ['minRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'>='],
    ['maxRent','hl.monthly_rent',"(rt->>'monthlyRentVnd')::numeric",'<='],
    ['minArea','hl.area_m2',"(rt->>'areaM2')::numeric",'>='],
    ['maxArea','hl.area_m2',"(rt->>'areaM2')::numeric",'<=']
  ];
  const legacy = [], rooms = [];
  for(const [key,column,roomColumn,operator] of roomCriteria) {
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));
    const ref='$'+params.length;
    legacy.push(column+' '+operator+' '+ref);
    rooms.push(roomColumn+' '+operator+' '+ref);
  }
  if(rooms.length){
    if(booleanValue(filters.availableOnly)===true)rooms.push("(rt->>'availableRooms')::int>0");
    conditions.push("((COALESCE(jsonb_array_length(hl.room_types),0)=0 AND "+legacy.join(' AND ')+") OR EXISTS (SELECT 1 FROM jsonb_array_elements(hl.room_types) rt WHERE "+rooms.join(' AND ')+"))");
  }
  for(const [key,operator] of [['minPrice','hl.total_price_vnd >='],['maxPrice','hl.total_price_vnd <='],['minAvailableRooms','hl.available_rooms >=']]){
    if(filters[key]===undefined)continue;
    params.push(Number(filters[key]));conditions.push(operator+' $'+params.length);
  }

  if (filters.maxDistanceFpt !== undefined) {
    params.push(Number(filters.maxDistanceFpt));
    conditions.push(
      `ST_DWithin(
         p.location::geography,
         ST_SetSRID(ST_MakePoint(105.52522, 21.01354), 4326)::geography,
         $${params.length}
       )`
    );
  }

  if (filters.verifiedWithinDays !== undefined) {
    params.push(Number(filters.verifiedWithinDays));
    conditions.push("hl.last_verified_at >= NOW() - ($" + params.length + " * INTERVAL '1 day')");
  }

  if (filters.availability) {
    params.push(filters.availability);
    conditions.push('hl.availability_status = $' + params.length);
  }

  if (booleanValue(filters.availableOnly) === true) {
    conditions.push("hl.availability_status IN ('AVAILABLE', 'LIMITED')");
    conditions.push('COALESCE(hl.available_rooms, 1) > 0');
  }

  if (booleanValue(filters.partnerOnly) === true) {
    conditions.push(
      "EXISTS (SELECT 1 FROM place_partners pp WHERE pp.place_id = p.id AND pp.status = 'ACTIVE')"
    );
  }

  const booleanFilters = [
    ['airConditioner', 'hl.has_air_conditioner'],
    ['waterHeater', 'hl.has_water_heater'],
    ['privateBathroom', 'hl.has_private_bathroom'],
    ['loft', 'hl.has_loft'],
    ['balcony', 'hl.has_balcony'],
    ['parking', 'hl.has_parking'],
    ['pets', 'hl.allows_pets']
  ];

  for (const [key, column] of booleanFilters) {
    const value = booleanValue(filters[key]);
    if (value === null) continue;
    params.push(value);
    conditions.push(column + ' = $' + params.length);
  }

  const orderMap = {
    recommended: `is_partner DESC,
      CASE hl.availability_status
        WHEN 'AVAILABLE' THEN 0
        WHEN 'LIMITED' THEN 1
        WHEN 'UNKNOWN' THEN 2
        ELSE 3
      END,
      hl.last_verified_at DESC NULLS LAST,
      p.rating_avg DESC,
      p.updated_at DESC`,
    rent_asc: 'hl.monthly_rent ASC NULLS LAST, p.updated_at DESC',
    rent_desc: 'hl.monthly_rent DESC NULLS LAST, p.updated_at DESC',
    price_asc: 'hl.total_price_vnd ASC NULLS LAST, p.updated_at DESC',
    price_desc: 'hl.total_price_vnd DESC NULLS LAST, p.updated_at DESC',
    distance: 'distance_to_fpt_m ASC, p.updated_at DESC',
    area_desc: 'hl.area_m2 DESC NULLS LAST, p.updated_at DESC',
    freshest: 'hl.last_verified_at DESC NULLS LAST, p.updated_at DESC'
  };

  const safeLimit = Math.min(Math.max(Number(filters.limit) || 30, 1), 100);
  const safeOffset = Math.max(Number(filters.offset) || 0, 0);
  const sort = orderMap[filters.sort] || orderMap.recommended;

  params.push(safeLimit + 1);
  const limitRef = '$' + params.length;
  params.push(safeOffset);
  const offsetRef = '$' + params.length;

  const pagedBaseSelect = BASE_SELECT.replace(
    /^SELECT/,
    'SELECT COUNT(*) OVER() AS total_count,'
  );
  const sql = pagedBaseSelect +
    ' WHERE ' + conditions.join(' AND ') +
    ' ORDER BY ' + sort + ', p.id DESC' +
    ' LIMIT ' + limitRef +
    ' OFFSET ' + offsetRef;

  const { rows } = await db.query(sql, params);
  const hasMore = rows.length > safeLimit;
  const pageRows = rows.slice(0, safeLimit);
  const items = pageRows.map(mapHousingRow);
  const total = Number(rows[0]?.total_count) || safeOffset + items.length;

  return {
    items,
    meta: {
      count: items.length,
      total,
      hasMore,
      nextOffset: safeOffset + items.length,
      structuredCount: items.filter((item) => item.housing).length,
      partnerCount: items.filter((item) => item.isPartner).length,
      fpt: {
        name: 'Trường Đại học FPT',
        lat: FPT_LAT,
        lng: FPT_LNG
      }
    }
  };
}

export async function getHousingListingByPlaceId(placeId) {
  const { rows } = await pool.query(
    BASE_SELECT +
      " WHERE p.id = $1 AND p.status = 'PUBLISHED' AND c.slug = 'bat-dong-san' AND (hl.listing_status IS NULL OR hl.listing_status = 'ACTIVE') AND (hl.expires_at IS NULL OR hl.expires_at > NOW()) LIMIT 1",
    [placeId]
  );

  return mapHousingRow(rows[0] || null);
}
