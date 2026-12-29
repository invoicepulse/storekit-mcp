-- seed-demo.sql — 30 demo products across 6 categories, with realistic descriptions.
-- Local dev demo data (separate from seed.sql). Re-runnable: every insert is
-- guarded so a second run is a no-op. First-run setup also installs the bundled
-- photographs in public/demo-products/ and links them to these products. Direct D1
-- execution seeds the text catalog only; use the setup wizard for the complete demo.
--   wrangler d1 execute minshop-db --local --file=./seed-demo.sql

-- ── Categories ───────────────────────────────────────────────────────────────
INSERT INTO categories (name, slug) SELECT 'Apparel','apparel'         WHERE NOT EXISTS (SELECT 1 FROM categories WHERE slug='apparel');
INSERT INTO categories (name, slug) SELECT 'Kitchen','kitchen'         WHERE NOT EXISTS (SELECT 1 FROM categories WHERE slug='kitchen');
INSERT INTO categories (name, slug) SELECT 'Outdoors','outdoors'       WHERE NOT EXISTS (SELECT 1 FROM categories WHERE slug='outdoors');
INSERT INTO categories (name, slug) SELECT 'Electronics','electronics' WHERE NOT EXISTS (SELECT 1 FROM categories WHERE slug='electronics');
INSERT INTO categories (name, slug) SELECT 'Home & Living','home'      WHERE NOT EXISTS (SELECT 1 FROM categories WHERE slug='home');
INSERT INTO categories (name, slug) SELECT 'Stationery','stationery'   WHERE NOT EXISTS (SELECT 1 FROM categories WHERE slug='stationery');

-- ── Products (photos are installed by first-run setup) ────────────────────────
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Merino Wool Beanie','merino-wool-beanie','A ribbed-knit merino wool beanie with a folded cuff for extra coverage around the ears. Its close, classic shape pairs easily with a coat or jacket, while the mustard color adds a bright accent to neutral outfits. A simple cold-weather layer for commutes, winter walks, and weekends outdoors.',3200,60
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='merino-wool-beanie');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Canvas Tote Bag','canvas-tote-bag','Made from heavyweight cotton canvas, this plain tote is designed for everyday carrying. Reinforced straps help support groceries, books or daily essentials, while the open interior keeps contents easy to reach. Take it along for errands, work, market trips and casual days when you want a practical reusable bag.',2400,120
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='canvas-tote-bag');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Organic Cotton Tee','organic-cotton-tee','Made from organic cotton, this plain white T-shirt has a classic crew neckline and short sleeves. Its relaxed shape offers an easy everyday fit, while the simple, unprinted design pairs naturally with jeans, shorts, or a jacket. A versatile wardrobe staple for casual days and effortless layering.',2800,90
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='organic-cotton-tee');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Linen Button-Up Shirt','linen-button-up-shirt','This lightweight linen button-up is made for warm days and relaxed dressing. The breathable weave feels comfortable in hot weather, while the full button front lets you wear it closed or open over a tee. Wear it with shorts, chinos, or denim for a simple warm-weather outfit.',6800,40
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='linen-button-up-shirt');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Wool Crew Socks (3-Pack)','wool-crew-socks','Stay warm with three pairs of cushioned merino wool crew socks. Each pair features a different patterned knit, and the crew length works easily with boots or casual shoes. Keep all three in rotation for weekday wear, relaxed weekends and colder days when you want soft cushioning and a little extra warmth.',2200,150
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='wool-crew-socks');

INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Cast Iron Skillet','cast-iron-skillet','Pre-seasoned and ready for everyday cooking, this 10-inch cast iron skillet moves easily from searing and sautéing to baking. Its sturdy construction holds heat steadily for a reliable cooking surface. Use it for vegetables, cornbread or a weekend steak, then dry it thoroughly and apply a light coat of oil after cleaning.',4500,35
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='cast-iron-skillet');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Ceramic Pour-Over Coffee Set','pour-over-coffee-set','This ceramic pour-over set brings the dripper and carafe together for a simple, hands-on brewing routine. Place the dripper over the carafe, add your preferred filter and grounds, then pour hot water in a slow, steady stream. The two-piece format keeps preparation straightforward and makes serving freshly brewed coffee easy.',5400,25
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='pour-over-coffee-set');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Acacia Wood Cutting Board','acacia-cutting-board','Made from acacia wood with an end-grain surface, this cutting board brings warm, natural grain to everyday prep. The knife-friendly surface suits chopping vegetables, slicing fruit or arranging snacks, while the shaped handle makes it easy to carry from worktop to table. A practical piece for daily cooking and informal serving.',3800,50
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='acacia-cutting-board');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Stainless Steel French Press','stainless-french-press','Brew full-bodied coffee in this double-wall stainless steel French press. The insulated body helps keep coffee hot between cups, while the plunger separates grounds for a smooth pour. Use it for a quiet breakfast or a relaxed weekend pot, then rinse the filter assembly clean after use.',4200,30
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='stainless-french-press');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Matte Black Flatware Set','matte-flatware-set','Set a coordinated table with this 16-piece matte black stainless steel flatware set. The dark finish pairs easily with plain ceramics, patterned dishes and linen napkins, while the balanced shapes suit everyday meals and small gatherings. Arrange a complete place setting for dinner, then use the same pieces for casual lunches.',7600,20
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='matte-flatware-set');

INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Insulated Water Bottle','insulated-water-bottle','Keep drinks close at hand on commutes, walks and long desk days with this vacuum-insulated bottle. It keeps drinks cold for 24 hours and hot for 12 hours, while the matte green finish brings a calm, outdoors-ready look. Fill it before heading out and enjoy your drink at the temperature you intended.',3400,100
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='insulated-water-bottle');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Packable Down Jacket','packable-down-jacket','This ultralight down jacket packs into its own pocket, making it easy to keep an extra layer in your bag. The quilted design provides warmth without feeling bulky, and the full zip makes it simple to adjust as the weather changes. Take it on cool commutes, trail days and trips.',12900,28
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='packable-down-jacket');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Trail Daypack 20L','trail-daypack','Carry a day’s essentials in this 20-liter trail daypack. The main compartment leaves room for layers, food and small gear, while the hydration sleeve keeps a reservoir separate and easy to reach. Its streamlined shape makes it a practical companion for hikes, weekend exploring and everyday outings.',8900,22
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='trail-daypack');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Enamel Camp Mug','enamel-camp-mug','Bring a classic touch to camp breakfasts with this speckled enamel mug. The rolled rim and sturdy handle make it easy to enjoy coffee, tea or cocoa around the fire, and the durable finish suits life outdoors. Pack it for weekends away or keep it ready for garden mornings.',1600,200
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='enamel-camp-mug');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Merino Hiking Socks','merino-hiking-socks','Cushioned merino hiking socks bring soft, temperature-regulating comfort to long walks. The supportive knit helps reduce rubbing and blister risk, while the crew height sits neatly with hiking boots. Wear them on day hikes, multi-day trips or cold-weather commutes, and air them between outings to keep them fresh.',2600,80
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='merino-hiking-socks');

INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Wireless Earbuds','wireless-earbuds','These true wireless earbuds come with a compact charging case for listening at home, at work or on the move. Pair them with your device for music, podcasts and calls, then return the earbuds to the case between sessions. The cable-free design keeps your pocket or bag free of tangles.',9900,45
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='wireless-earbuds');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Bamboo Wireless Charger','bamboo-wireless-charger','Charge your Qi-compatible device on this wireless pad, finished with a warm bamboo top. The low-profile shape sits neatly on a desk or bedside table, while the cable-free charging surface keeps everyday top-ups simple. Place your phone on the pad and let the natural wood finish blend into your space.',3900,60
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='bamboo-wireless-charger');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Mechanical Keyboard','mechanical-keyboard','Make more room on your desk with this compact 75% mechanical keyboard. The layout keeps essential keys close without the footprint of a full-size board, and hot-swappable switches let you change the feel without replacing the keyboard. Use it for focused writing, everyday work or an uncluttered gaming setup.',11900,18
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='mechanical-keyboard');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Portable Bluetooth Speaker','bluetooth-speaker','Take music beyond your desk with this pocket-sized Bluetooth speaker. Pair it with your phone or laptop for podcasts, playlists and shared listening, and the water-resistant design is ready for everyday splashes. Its compact shape slips easily into a bag for picnics, weekends away or time in the garden.',7900,33
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='bluetooth-speaker');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'USB-C Desk Hub','usb-c-desk-hub','Expand a laptop’s connectivity with this 7-in-1 USB-C desk hub. Its compact body keeps connections organized in one place and reduces the need to swap adapters as you move between devices. Leave it on your desk or pack it with your laptop for a simpler setup at work, home or away.',4900,40
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='usb-c-desk-hub');

INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Linen Throw Blanket','linen-throw-blanket','Add a soft, breathable layer to your sofa with this stonewashed linen throw. Its relaxed texture and fringed ends bring an informal look to a living room or reading corner, while the natural drape works across seasons. Fold it over an armrest so it is always ready for quiet evenings.',7200,30
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='linen-throw-blanket');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Ceramic Table Lamp','ceramic-table-lamp','Bring a warm pool of light to a side table or reading corner with this hand-glazed ceramic lamp. The gently textured base gives each piece a crafted feel, while the linen shade softens the light. Its simple proportions sit comfortably alongside books, plants and both modern and traditional furnishings.',8800,15
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='ceramic-table-lamp');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Scented Soy Candle','soy-candle','Fill a room with the warm, woody scent of cedar and amber with this hand-poured soy candle. The simple container suits a bedside table, shelf or bath-side tray, and the clean design works even when the candle is not lit. Light it for quiet evenings, relaxed dinners or an unhurried morning.',2400,110
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='soy-candle');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Woven Seagrass Basket','seagrass-basket','Keep everyday items tidy in this handwoven seagrass basket. The natural fibres bring warm texture to a shelf or corner, while the open shape makes blankets, toys or household essentials easy to reach. Move it between rooms wherever you need simple storage that does not hide its handcrafted character.',4400,25
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='seagrass-basket');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Stoneware Plant Pot','stoneware-plant-pot','Give a favourite plant a simple home in this matte stoneware pot. The understated finish works with leafy greens and flowering plants alike, while the drainage opening helps excess water escape after watering. Place it on a bright windowsill, desk or shelf to bring a little greenery into your day.',2900,70
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='stoneware-plant-pot');

INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Leather Bound Notebook','leather-notebook','Keep notes, lists and sketches in this refillable leather-bound notebook. The full-grain leather cover develops character with use, while the replaceable insert lets you keep the same cover for future pages. Its classic format sits comfortably on a desk or in a bag for meetings, travel and everyday planning.',2800,90
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='leather-notebook');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Brass Fountain Pen','brass-fountain-pen','Enjoy the deliberate feel of writing with this solid brass fountain pen. The fine nib produces precise lines for notes, letters and journaling, while the metal body brings a reassuring weight to the hand. Its warm brass finish makes it a distinctive addition to a desk or daily carry.',5800,35
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='brass-fountain-pen');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Recycled Sticky Notes Set','sticky-notes-set','Keep reminders visible with this set of six recycled-paper sticky note pads. Use different pads for lists, page markers or quick messages, then place them where you work, study or plan. The compact format fits neatly beside a keyboard or inside a desk drawer, so a fresh note is always close.',1200,200
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='sticky-notes-set');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Walnut Desk Organizer','walnut-desk-organizer','Give pens, clips and small daily essentials a dedicated place in this walnut desk organizer. Separate compartments keep frequently used items visible and easy to reach, while the warm wood grain adds a natural finish to your workspace. Use it on a writing desk, office table or hallway console.',5200,24
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='walnut-desk-organizer');
INSERT INTO products (name, slug, description, price_cents, stock)
SELECT 'Linen Hardcover Journal','linen-hardcover-journal','Capture plans, ideas and daily notes in this linen-wrapped hardcover journal. The cloth cover brings a subtle texture, and the dotted pages provide a flexible guide for writing, lists or simple sketches. Keep it on your desk or carry it with you for meetings, travel and quiet creative time.',3400,65
WHERE NOT EXISTS (SELECT 1 FROM products WHERE slug='linen-hardcover-journal');

-- ── Product ↔ category links ─────────────────────────────────────────────────
INSERT INTO product_categories (product_id, category_id)
SELECT p.id, c.id FROM products p JOIN categories c
WHERE c.slug = CASE p.slug
  WHEN 'merino-wool-beanie' THEN 'apparel'   WHEN 'canvas-tote-bag' THEN 'apparel'
  WHEN 'organic-cotton-tee' THEN 'apparel'   WHEN 'linen-button-up-shirt' THEN 'apparel'
  WHEN 'wool-crew-socks' THEN 'apparel'
  WHEN 'cast-iron-skillet' THEN 'kitchen'    WHEN 'pour-over-coffee-set' THEN 'kitchen'
  WHEN 'acacia-cutting-board' THEN 'kitchen' WHEN 'stainless-french-press' THEN 'kitchen'
  WHEN 'matte-flatware-set' THEN 'kitchen'
  WHEN 'insulated-water-bottle' THEN 'outdoors' WHEN 'packable-down-jacket' THEN 'outdoors'
  WHEN 'trail-daypack' THEN 'outdoors'       WHEN 'enamel-camp-mug' THEN 'outdoors'
  WHEN 'merino-hiking-socks' THEN 'outdoors'
  WHEN 'wireless-earbuds' THEN 'electronics' WHEN 'bamboo-wireless-charger' THEN 'electronics'
  WHEN 'mechanical-keyboard' THEN 'electronics' WHEN 'bluetooth-speaker' THEN 'electronics'
  WHEN 'usb-c-desk-hub' THEN 'electronics'
  WHEN 'linen-throw-blanket' THEN 'home'     WHEN 'ceramic-table-lamp' THEN 'home'
  WHEN 'soy-candle' THEN 'home'              WHEN 'seagrass-basket' THEN 'home'
  WHEN 'stoneware-plant-pot' THEN 'home'
  WHEN 'leather-notebook' THEN 'stationery'  WHEN 'brass-fountain-pen' THEN 'stationery'
  WHEN 'sticky-notes-set' THEN 'stationery'  WHEN 'walnut-desk-organizer' THEN 'stationery'
  WHEN 'linen-hardcover-journal' THEN 'stationery'
END
AND NOT EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id = p.id AND pc.category_id = c.id);

-- Fixture normalization: give every seeded row a valid public_id so the
-- public serializers (which refuse to emit rows without one) work out of the
-- box. Hex chars are a subset of the Crockford base32 alphabet, so
-- 10 hex chars is a valid token. Real production data is backfilled by
-- scripts/backfill-public-ids.mjs with the Web Crypto generator instead.
UPDATE products         SET public_id = 'prod_' || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL;
UPDATE product_variants SET public_id = 'var_'  || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL;
UPDATE product_extras   SET public_id = 'xtra_' || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL;
UPDATE categories       SET public_id = 'cat_'  || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL;
UPDATE pages            SET public_id = 'page_' || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL;
UPDATE media            SET public_id = 'med_'  || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL;
UPDATE product_images   SET public_id = 'pimg_' || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL;
UPDATE menu_items       SET public_id = 'nav_'  || lower(substr(hex(randomblob(10)),1,10)) WHERE public_id IS NULL;
