-- Built-in categories (owner_id NULL). Names are German defaults; the app shows them
-- translated via their slug. Users can add their own categories in addition.
INSERT INTO "categories" ("id", "owner_id", "name", "slug", "icon", "sort_key") VALUES
  (gen_random_uuid(), NULL, 'Frühstück', 'breakfast', 'egg-fried', 'a0'),
  (gen_random_uuid(), NULL, 'Vorspeise', 'starter', 'utensils-crossed', 'a1'),
  (gen_random_uuid(), NULL, 'Suppe', 'soup', 'soup', 'a2'),
  (gen_random_uuid(), NULL, 'Salat', 'salad', 'salad', 'a3'),
  (gen_random_uuid(), NULL, 'Hauptgericht', 'main', 'beef', 'a4'),
  (gen_random_uuid(), NULL, 'Vegetarisch', 'vegetarian', 'leaf', 'a5'),
  (gen_random_uuid(), NULL, 'Fisch & Meeresfrüchte', 'seafood', 'fish', 'a6'),
  (gen_random_uuid(), NULL, 'Beilage', 'side', 'carrot', 'a7'),
  (gen_random_uuid(), NULL, 'Saucen & Dips', 'sauce', 'droplets', 'a8'),
  (gen_random_uuid(), NULL, 'Snack', 'snack', 'sandwich', 'a9'),
  (gen_random_uuid(), NULL, 'Dessert', 'dessert', 'ice-cream-cone', 'aA'),
  (gen_random_uuid(), NULL, 'Kuchen & Torten', 'cake', 'cake-slice', 'aB'),
  (gen_random_uuid(), NULL, 'Gebäck & Plätzchen', 'cookies', 'cookie', 'aC'),
  (gen_random_uuid(), NULL, 'Brot & Brötchen', 'bread', 'croissant', 'aD'),
  (gen_random_uuid(), NULL, 'Getränk', 'drink', 'cup-soda', 'aE')
ON CONFLICT ("owner_id", "slug") DO NOTHING;
