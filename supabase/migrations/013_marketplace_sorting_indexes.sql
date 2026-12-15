-- ============================================================================
-- LOOPA — Marketplace Server-Side Sorting, Performance Indexes & RPC
-- Supports: newest, featured, nearest (geospatial Haversine), price_asc, rating_desc
-- Tie-breaker: ALWAYS includes id DESC for deterministic offset pagination.
-- ============================================================================

-- 1. Composite Performance Indexes
CREATE INDEX IF NOT EXISTS idx_items_status_created_at
  ON public.items (status, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_items_status_daily_price
  ON public.items (status, daily_price_mad ASC, id DESC);

CREATE INDEX IF NOT EXISTS idx_items_city_created_at
  ON public.items (city_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_items_status_quality_score
  ON public.items (status, quality_score DESC, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_items_category_status_created
  ON public.items (category, status, created_at DESC, id DESC);

-- 2. Server-Side Marketplace Discovery RPC (Search + Filters + Sort + Pagination)
CREATE OR REPLACE FUNCTION public.get_marketplace_items(
  p_search TEXT DEFAULT '',
  p_category TEXT DEFAULT 'All',
  p_city TEXT DEFAULT 'All',
  p_neighborhood TEXT DEFAULT 'All',
  p_max_price NUMERIC DEFAULT 2000,
  p_instant_only BOOLEAN DEFAULT FALSE,
  p_deals_only BOOLEAN DEFAULT FALSE,
  p_verified_only BOOLEAN DEFAULT FALSE,
  p_delivery_only BOOLEAN DEFAULT FALSE,
  p_resell_only BOOLEAN DEFAULT FALSE,
  p_saved_ids UUID[] DEFAULT NULL,
  p_sort TEXT DEFAULT 'newest',
  p_user_lat DOUBLE PRECISION DEFAULT NULL,
  p_user_lng DOUBLE PRECISION DEFAULT NULL,
  p_limit INTEGER DEFAULT 6,
  p_offset INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_search TEXT := lower(trim(COALESCE(p_search, '')));
  v_category TEXT := COALESCE(NULLIF(trim(p_category), ''), 'All');
  v_city TEXT := lower(trim(COALESCE(NULLIF(trim(p_city), ''), 'All')));
  v_neighborhood TEXT := lower(trim(COALESCE(NULLIF(trim(p_neighborhood), ''), 'All')));
  v_sort TEXT := lower(trim(COALESCE(NULLIF(trim(p_sort), ''), 'newest')));
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 6), 100));
  v_offset INTEGER := GREATEST(0, COALESCE(p_offset, 0));
  v_has_geo BOOLEAN := (
    p_user_lat IS NOT NULL
    AND p_user_lng IS NOT NULL
    AND p_user_lat BETWEEN -90 AND 90
    AND p_user_lng BETWEEN -180 AND 180
  );
  v_total INTEGER := 0;
  v_items JSONB := '[]'::jsonb;
BEGIN
  WITH base AS (
    SELECT
      i.*,
      p.full_name AS owner_full_name,
      p.avatar_url AS owner_avatar_url,
      p.verified_owner AS owner_verified_owner,
      COALESCE(p.rating_avg, 5.00) AS owner_rating_avg,
      COALESCE(p.total_rentals, 0) AS owner_total_rentals,
      p.role AS owner_role,
      p.business_name AS owner_business_name,
      COALESCE(i.approx_lat, i.latitude) AS pub_lat,
      COALESCE(i.approx_lng, i.longitude) AS pub_lng,
      CASE
        WHEN v_has_geo AND COALESCE(i.approx_lat, i.latitude) IS NOT NULL AND COALESCE(i.approx_lng, i.longitude) IS NOT NULL THEN
          ROUND(
            (
              6371.0 * 2.0 * asin(
                LEAST(
                  1.0,
                  sqrt(
                    power(sin(radians((COALESCE(i.approx_lat, i.latitude) - p_user_lat) / 2.0)), 2) +
                    cos(radians(p_user_lat)) *
                    cos(radians(COALESCE(i.approx_lat, i.latitude))) *
                    power(sin(radians((COALESCE(i.approx_lng, i.longitude) - p_user_lng) / 2.0)), 2)
                  )
                )
              )
            )::NUMERIC,
            1
          )::DOUBLE PRECISION
        ELSE NULL
      END AS distance_km
    FROM public.items i
    LEFT JOIN public.profiles p ON p.id = i.owner_id
    WHERE i.status IN ('available')
      AND (v_category = 'All' OR i.category = v_category)
      AND (
        v_city = 'all'
        OR lower(COALESCE(i.city, '')) = v_city
        OR lower(COALESCE(i.city_id, '')) = replace(v_city, ' ', '_')
      )
      AND (
        v_neighborhood = 'all'
        OR lower(COALESCE(i.neighborhood, '')) = v_neighborhood
        OR lower(COALESCE(i.neighborhood_id, '')) = replace(v_neighborhood, ' ', '_')
      )
      AND (p_max_price IS NULL OR p_max_price >= 2000 OR COALESCE(i.daily_price_mad, 0) <= p_max_price)
      AND (NOT COALESCE(p_instant_only, FALSE) OR i.instant_booking = TRUE)
      AND (NOT COALESCE(p_deals_only, FALSE) OR COALESCE(i.last_minute_discount_pct, 0) > 0)
      AND (NOT COALESCE(p_verified_only, FALSE) OR COALESCE(p.verified_owner, FALSE) = TRUE)
      AND (NOT COALESCE(p_delivery_only, FALSE) OR (COALESCE(i.allows_delivery, TRUE) = TRUE AND COALESCE(i.delivery_available, TRUE) = TRUE))
      AND (NOT COALESCE(p_resell_only, FALSE) OR i.resell_enabled = TRUE)
      AND (p_saved_ids IS NULL OR i.id = ANY(p_saved_ids))
      AND (
        v_search = ''
        OR lower(
          COALESCE(i.title, '') || ' ' ||
          COALESCE(i.description, '') || ' ' ||
          COALESCE(i.category, '') || ' ' ||
          COALESCE(i.city, '') || ' ' ||
          COALESCE(i.neighborhood, '')
        ) LIKE '%' || v_search || '%'
      )
  ),
  counted AS (
    SELECT COUNT(*)::INTEGER AS total_count FROM base
  ),
  sorted AS (
    SELECT *
    FROM base
    ORDER BY
      CASE WHEN v_sort = 'featured' THEN (CASE WHEN is_featured THEN 0 ELSE 1 END) ELSE 0 END ASC,
      CASE WHEN v_sort = 'featured' THEN COALESCE(quality_score, 0) ELSE 0 END DESC,
      CASE WHEN v_sort = 'nearest' THEN distance_km ELSE NULL END ASC NULLS LAST,
      CASE WHEN v_sort = 'price_asc' THEN COALESCE(daily_price_mad, 0) ELSE 0 END ASC,
      CASE WHEN v_sort = 'rating_desc' THEN COALESCE(quality_score, 0) ELSE 0 END DESC,
      CASE WHEN v_sort = 'rating_desc' THEN COALESCE(owner_rating_avg, 5.00) ELSE 0 END DESC,
      created_at DESC,
      id DESC
    LIMIT v_limit
    OFFSET v_offset
  )
  SELECT
    (SELECT total_count FROM counted),
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', s.id,
            'owner_id', s.owner_id,
            'title', s.title,
            'description', s.description,
            'category', s.category,
            'condition', s.condition,
            'daily_price_mad', s.daily_price_mad,
            'weekend_price_mad', s.weekend_price_mad,
            'retail_value_mad', s.retail_value_mad,
            'deposit_mad', s.deposit_mad,
            'quality_score', s.quality_score,
            'city', s.city,
            'city_id', s.city_id,
            'neighborhood', s.neighborhood,
            'neighborhood_id', s.neighborhood_id,
            'latitude', s.pub_lat,
            'longitude', s.pub_lng,
            'approx_lat', s.approx_lat,
            'approx_lng', s.approx_lng,
            'distance_km', s.distance_km,
            'photos', s.photos,
            'delivery_available', s.delivery_available,
            'allows_delivery', s.allows_delivery,
            'allows_pickup', s.allows_pickup,
            'delivery_fee_mad', s.delivery_fee_mad,
            'instant_booking', s.instant_booking,
            'last_minute_discount_pct', s.last_minute_discount_pct,
            'blocked_dates', s.blocked_dates,
            'resell_enabled', s.resell_enabled,
            'resell_price_mad', s.resell_price_mad,
            'is_featured', s.is_featured,
            'status', s.status,
            'created_at', s.created_at,
            'updated_at', s.updated_at,
            'owner', CASE
              WHEN s.owner_id IS NOT NULL THEN jsonb_build_object(
                'id', s.owner_id,
                'full_name', s.owner_full_name,
                'avatar_url', s.owner_avatar_url,
                'verified_owner', s.owner_verified_owner,
                'rating_avg', s.owner_rating_avg,
                'total_rentals', s.owner_total_rentals,
                'role', s.owner_role,
                'business_name', s.owner_business_name
              )
              ELSE NULL
            END
          )
        )
        FROM sorted s
      ),
      '[]'::jsonb
    )
  INTO v_total, v_items;

  RETURN jsonb_build_object(
    'ok', true,
    'total_count', COALESCE(v_total, 0),
    'items', COALESCE(v_items, '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_marketplace_items(
  TEXT, TEXT, TEXT, TEXT, NUMERIC, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, UUID[], TEXT, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, INTEGER
) TO anon, authenticated;
