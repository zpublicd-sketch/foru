-- ============================================================================
-- LOOPA — Realistic Morocco Demo Seed Data (Virtual Users, Items & Reviews)
-- Safe & Idempotent: Run once in Supabase Dashboard -> SQL Editor -> Run.
-- Note: Uses fixed deterministic UUIDs so re-running updates/skips cleanly.
-- To remove all demo data later, run:
--   DELETE FROM auth.users WHERE email LIKE '%@loopa-demo.ma';
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. VIRTUAL MOROCCAN USERS (auth.users + public.profiles)
-- ----------------------------------------------------------------------------
INSERT INTO auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    'a1000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'youssef.creator@loopa-demo.ma',
    '$2a$10$7EqJtq98hPqEX7fNZaFWoO5r5Q5v4oP5E6Q7zH8p2iQ9jF0G1K2L.',
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Youssef Bennani","city":"Casablanca","role":"user"}'::jsonb,
    NOW(),
    NOW(),
    '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'a1000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'salma.atlas@loopa-demo.ma',
    '$2a$10$7EqJtq98hPqEX7fNZaFWoO5r5Q5v4oP5E6Q7zH8p2iQ9jF0G1K2L.',
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Salma El Fassi","city":"Marrakech","role":"user"}'::jsonb,
    NOW(),
    NOW(),
    '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'a1000000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'karim.diy@loopa-demo.ma',
    '$2a$10$7EqJtq98hPqEX7fNZaFWoO5r5Q5v4oP5E6Q7zH8p2iQ9jF0G1K2L.',
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Karim Tazi","city":"Casablanca","role":"user"}'::jsonb,
    NOW(),
    NOW(),
    '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'a1000000-0000-4000-8000-000000000004',
    'authenticated',
    'authenticated',
    'nadia.events@loopa-demo.ma',
    '$2a$10$7EqJtq98hPqEX7fNZaFWoO5r5Q5v4oP5E6Q7zH8p2iQ9jF0G1K2L.',
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Nadia Chraibi","city":"Rabat","role":"business","business_name":"Rabat Sound & Vision"}'::jsonb,
    NOW(),
    NOW(),
    '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'a1000000-0000-4000-8000-000000000005',
    'authenticated',
    'authenticated',
    'mehdi.north@loopa-demo.ma',
    '$2a$10$7EqJtq98hPqEX7fNZaFWoO5r5Q5v4oP5E6Q7zH8p2iQ9jF0G1K2L.',
    NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Mehdi Alami","city":"Tangier","role":"user"}'::jsonb,
    NOW(),
    NOW(),
    '', '', '', ''
  )
ON CONFLICT (id) DO NOTHING;

-- Enrich the virtual profiles (created automatically by handle_new_user trigger)
INSERT INTO public.profiles (
  id, email, full_name, phone, city, neighborhood, bio, avatar_url,
  role, account_mode, account_status, kyc_status, verified_owner,
  wallet_balance_mad, loopa_points, membership_tier, rating_avg, total_rentals,
  purchases_avoided, co2_saved_kg, business_name, business_category
)
VALUES
  (
    'a1000000-0000-4000-8000-000000000001',
    'youssef.creator@loopa-demo.ma',
    'Youssef Bennani',
    '+212661234501',
    'Casablanca',
    'Maarif',
    'Commercial filmmaker & Sony Alpha creator based in Maarif. All gear cleaned and battery-charged before every handover.',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=300&q=80',
    'user', 'owner', 'active', 'approved', TRUE,
    1450.00, 1280, 'plus', 4.95, 28, 9, 64.50, '', ''
  ),
  (
    'a1000000-0000-4000-8000-000000000002',
    'salma.atlas@loopa-demo.ma',
    'Salma El Fassi',
    '+212662234502',
    'Marrakech',
    'Gueliz',
    'Atlas hiking guide & outdoor gear host. Rent clean camping kits and drones for weekend escapes.',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    'user', 'owner', 'active', 'approved', TRUE,
    920.00, 840, 'none', 4.92, 19, 7, 51.20, '', ''
  ),
  (
    'a1000000-0000-4000-8000-000000000003',
    'karim.diy@loopa-demo.ma',
    'Karim Tazi',
    '+212663234503',
    'Casablanca',
    'Anfa',
    'DIY & home renovation specialist. Why buy a Bosch drill for one shelf? Loop mine in Casablanca!',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80',
    'user', 'owner', 'active', 'approved', TRUE,
    2100.00, 1920, 'pro', 4.88, 34, 14, 112.00, '', ''
  ),
  (
    'a1000000-0000-4000-8000-000000000004',
    'nadia.events@loopa-demo.ma',
    'Nadia Chraibi',
    '+212664234504',
    'Rabat',
    'Agdal',
    'Official partner fleet for speakers, 4K projectors, and corporate event AV across Rabat & Casablanca.',
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80',
    'business', 'business', 'active', 'approved', TRUE,
    4800.00, 3200, 'business', 4.97, 42, 18, 145.80, 'Rabat Sound & Vision', 'Events & Audio'
  ),
  (
    'a1000000-0000-4000-8000-000000000005',
    'mehdi.north@loopa-demo.ma',
    'Mehdi Alami',
    '+212665234505',
    'Tangier',
    'Malabata',
    'Surf, coastal road trips, and weekend DIY gear across Tangier and Agadir.',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
    'user', 'owner', 'active', 'approved', TRUE,
    640.00, 560, 'none', 4.85, 14, 5, 38.40, '', ''
  )
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  phone = EXCLUDED.phone,
  city = EXCLUDED.city,
  neighborhood = EXCLUDED.neighborhood,
  bio = EXCLUDED.bio,
  avatar_url = EXCLUDED.avatar_url,
  role = EXCLUDED.role,
  account_mode = EXCLUDED.account_mode,
  kyc_status = EXCLUDED.kyc_status,
  verified_owner = EXCLUDED.verified_owner,
  business_name = EXCLUDED.business_name,
  business_category = EXCLUDED.business_category;

-- ----------------------------------------------------------------------------
-- 2. REALISTIC MOROCCAN MARKETPLACE LISTINGS (public.items)
-- ----------------------------------------------------------------------------
INSERT INTO public.items (
  id, owner_id, title, description, category, condition,
  daily_price_mad, weekend_price_mad, retail_value_mad, deposit_mad, quality_score,
  city, neighborhood, latitude, longitude, photos,
  delivery_available, delivery_fee_mad, instant_booking, last_minute_discount_pct,
  blocked_dates, resell_enabled, resell_price_mad, is_featured, status
)
VALUES
  (
    'b1000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000001',
    'Sony A7 III + 24-70mm f/2.8 GM Creator Kit',
    'Full-frame mirrorless kit with 2 NP-FZ100 batteries, 128GB V60 SD card, Peak Design strap, and weather-sealed travel bag. Ideal for weddings, reels, and commercial shoots.',
    'Photography & Tech', 'Mint',
    180.00, 320.00, 24000.00, 2000.00, 98,
    'Casablanca', 'Maarif', 33.5865, -7.6322,
    '["https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1000&q=80","https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 15,
    '[]'::jsonb, FALSE, NULL, TRUE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000002',
    'a1000000-0000-4000-8000-000000000003',
    'Bosch GSB 18V-50 Brushless Hammer Drill Kit',
    'Cordless 18V Pro hammer drill with two 4.0Ah batteries, fast charger, and 35-piece masonry/wood bit case. Perfect for apartment mounting and DIY woodwork.',
    'Home & DIY', 'Mint',
    65.00, 110.00, 2600.00, 400.00, 96,
    'Casablanca', 'Anfa', 33.5912, -7.6584,
    '["https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 0,
    '[]'::jsonb, FALSE, NULL, TRUE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000003',
    'a1000000-0000-4000-8000-000000000002',
    'DJI Mini 3 Pro 4K Drone (Fly More Combo)',
    'Sub-249g 4K/60fps vertical & landscape drone with DJI RC screen controller, 3 intelligent flight batteries, ND filter pack, and hard shell carrying case.',
    'Photography & Tech', 'New',
    145.00, 260.00, 9800.00, 1200.00, 97,
    'Marrakech', 'Gueliz', 31.6347, -8.0089,
    '["https://images.unsplash.com/photo-1507582020474-9a35b7d455d9?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 10,
    '[]'::jsonb, FALSE, NULL, TRUE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000004',
    'a1000000-0000-4000-8000-000000000002',
    'Quechua 4-Person Atlas Camping Tent + Sleeping Kit',
    'Fresh & Black blackout 4-person waterproof tent with 2 inflatable mattresses, 2 zero-degree sleeping bags, and rechargeable solar lantern for Toubkal or Agafay trips.',
    'Leisure & Trip', 'Mint',
    90.00, 160.00, 3400.00, 500.00, 95,
    'Marrakech', 'Hivernage', 31.6225, -8.0061,
    '["https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 15,
    '[]'::jsonb, FALSE, NULL, FALSE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000005',
    'a1000000-0000-4000-8000-000000000004',
    'JBL PartyBox 310 Portable Speaker + 2 Wireless Mics',
    '240W room-filling sound with dynamic RGB light ring, 18-hour battery, telescopic handle, and dual UHF wireless microphones for birthdays, weddings, and rooftop sets.',
    'Events & Audio', 'Mint',
    130.00, 230.00, 5800.00, 900.00, 97,
    'Casablanca', 'Anfa', 33.5905, -7.6540,
    '["https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 10,
    '[]'::jsonb, FALSE, NULL, TRUE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000006',
    'a1000000-0000-4000-8000-000000000004',
    'Epson 4K Event Projector + 100" Tripod Screen',
    'Bright 3,600-lumen Full HD / 4K-compatible projector with HDMI/USB-C cables and foldable 100-inch screen. Ideal for movie nights, football matches, and client pitches.',
    'Events & Audio', 'Good',
    175.00, 310.00, 8200.00, 1200.00, 95,
    'Rabat', 'Hay Riad', 33.9625, -6.8685,
    '["https://images.unsplash.com/photo-1478720568477-152d9b164e26?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 0,
    '[]'::jsonb, TRUE, 6800.00, FALSE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000007',
    'a1000000-0000-4000-8000-000000000004',
    'Canon EOS R6 + 50mm f/1.8 RF Portrait Kit',
    '20MP Dual Pixel AF mirrorless camera with crisp 50mm f/1.8 lens, 2 batteries, and Rode VideoMicro mic for crisp YouTube and portrait sessions.',
    'Photography & Tech', 'Mint',
    160.00, 290.00, 19500.00, 1800.00, 96,
    'Rabat', 'Agdal', 34.0007, -6.8480,
    '["https://images.unsplash.com/photo-1516724562728-afc824a36e84?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 0,
    '[]'::jsonb, FALSE, NULL, FALSE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000008',
    'a1000000-0000-4000-8000-000000000003',
    'Kärcher K5 Full Control Pressure Washer',
    'High-pressure 145 bar car, terrace, and facade washer with Dirt Blaster lance, Vario Power spray wand, and 8m high-pressure hose.',
    'Home & DIY', 'Good',
    85.00, 150.00, 3800.00, 500.00, 93,
    'Casablanca', 'Gauthier', 33.5898, -7.6261,
    '["https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, FALSE, 10,
    '[]'::jsonb, TRUE, 2900.00, FALSE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000009',
    'a1000000-0000-4000-8000-000000000001',
    'Thule Motion XT L Rooftop Cargo Box (450L)',
    'Aerodynamic dual-side opening 450L rooftop luggage box with universal roof bar clamps. Adds massive storage for family road trips across Morocco.',
    'Leisure & Trip', 'Mint',
    110.00, 195.00, 6900.00, 1000.00, 94,
    'Casablanca', 'Maarif', 33.5840, -7.6355,
    '["https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    FALSE, 0.00, TRUE, 0,
    '[]'::jsonb, FALSE, NULL, FALSE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000010',
    'a1000000-0000-4000-8000-000000000005',
    '6''8" Soft-Top Surfboard + 3/2mm Rip Curl Wetsuit',
    'Stable beginner-to-intermediate 6''8" surfboard with leash, fins, wax, and size L 3/2mm wetsuit ready for Taghazout or Agadir swells.',
    'Leisure & Trip', 'Good',
    80.00, 140.00, 3200.00, 450.00, 92,
    'Agadir', 'Founty', 30.4024, -9.5964,
    '["https://images.unsplash.com/photo-1502680390469-be75c86b636f?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 0,
    '[]'::jsonb, FALSE, NULL, FALSE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000011',
    'a1000000-0000-4000-8000-000000000005',
    'DeWalt 18V Circular Saw + 4m Telescopic Ladder',
    'Compact aluminum telescopic ladder (4.1m) paired with a brushless cordless circular saw and 24T wood blade for quick carpentry and painting jobs.',
    'Home & DIY', 'Good',
    95.00, 170.00, 4100.00, 600.00, 91,
    'Tangier', 'Malabata', 35.7768, -5.7740,
    '["https://images.unsplash.com/photo-1572981779307-38b8cabb2407?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, TRUE, 0,
    '[]'::jsonb, FALSE, NULL, FALSE, 'available'
  ),
  (
    'b1000000-0000-4000-8000-000000000012',
    'a1000000-0000-4000-8000-000000000001',
    'MacBook Pro 14" M3 Pro (18GB / 512GB) Creator Station',
    'Space Black M3 Pro laptop prepped for 4K DaVinci Resolve, Premiere, and Lightroom workflows. Includes 96W MagSafe charger and protective sleeve.',
    'Photography & Tech', 'New',
    220.00, 390.00, 22500.00, 2500.00, 99,
    'Casablanca', 'Racine', 33.5891, -7.6382,
    '["https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1000&q=80"]'::jsonb,
    TRUE, 15.00, FALSE, 0,
    '[]'::jsonb, TRUE, 18500.00, TRUE, 'available'
  )
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition = EXCLUDED.condition,
  daily_price_mad = EXCLUDED.daily_price_mad,
  weekend_price_mad = EXCLUDED.weekend_price_mad,
  retail_value_mad = EXCLUDED.retail_value_mad,
  deposit_mad = EXCLUDED.deposit_mad,
  quality_score = EXCLUDED.quality_score,
  city = EXCLUDED.city,
  neighborhood = EXCLUDED.neighborhood,
  photos = EXCLUDED.photos,
  delivery_available = EXCLUDED.delivery_available,
  delivery_fee_mad = EXCLUDED.delivery_fee_mad,
  instant_booking = EXCLUDED.instant_booking,
  last_minute_discount_pct = EXCLUDED.last_minute_discount_pct,
  resell_enabled = EXCLUDED.resell_enabled,
  resell_price_mad = EXCLUDED.resell_price_mad,
  is_featured = EXCLUDED.is_featured,
  status = EXCLUDED.status;

-- ----------------------------------------------------------------------------
-- 3. SAMPLE REVIEWS ON LISTINGS (public.reviews)
-- ----------------------------------------------------------------------------
INSERT INTO public.reviews (
  id, booking_id, item_id, reviewer_id, reviewee_id, review_type, rating, comment
)
VALUES
  (
    'c1000000-0000-4000-8000-000000000001',
    NULL,
    'b1000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000002',
    'a1000000-0000-4000-8000-000000000001',
    'item', 5,
    'Spotless Sony A7 III kit! Saved me thousands of MAD for a 2-day commercial shoot in Casablanca.'
  ),
  (
    'c1000000-0000-4000-8000-000000000002',
    NULL,
    'b1000000-0000-4000-8000-000000000002',
    'a1000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000003',
    'item', 5,
    'Delivered right to Maarif with both batteries full. Finished installing all my shelves in 2 hours.'
  ),
  (
    'c1000000-0000-4000-8000-000000000003',
    NULL,
    'b1000000-0000-4000-8000-000000000004',
    'a1000000-0000-4000-8000-000000000005',
    'a1000000-0000-4000-8000-000000000002',
    'item', 5,
    'خيمة ممتازة ونظيفة جداً، أمضينا عطلة نهاية أسبوع رائعة في نواحي مراكش!'
  ),
  (
    'c1000000-0000-4000-8000-000000000004',
    NULL,
    'b1000000-0000-4000-8000-000000000005',
    'a1000000-0000-4000-8000-000000000003',
    'a1000000-0000-4000-8000-000000000004',
    'item', 5,
    'Son incroyable et micros sans fil au top pour notre soirée entre amis à Anfa.'
  )
ON CONFLICT (id) DO NOTHING;

-- Quick summary verification output
SELECT
  (SELECT COUNT(*) FROM public.profiles WHERE email LIKE '%@loopa-demo.ma') AS virtual_users_seeded,
  (SELECT COUNT(*) FROM public.items WHERE id::text LIKE 'b1000000-%') AS marketplace_items_seeded,
  (SELECT COUNT(*) FROM public.reviews WHERE id::text LIKE 'c1000000-%') AS sample_reviews_seeded;
