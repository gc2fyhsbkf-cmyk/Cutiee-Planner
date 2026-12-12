/*
 * Built-in recipes for "What can we cook?". Short, everyday UK dinners. Add your own in the app.
 * Ingredient codes:  "?name" = optional · "~name" = cupboard staple (assumed you have it)
 *                    "a|b"   = either one counts
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MealsData = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const R = (id, name, emoji, time, ingredients, steps) => ({ id, name, emoji, time, ingredients, steps, custom: false });
  const RECIPES = [
    R('spag-bol', 'Spaghetti bolognese', '🍝', '40 min', ['beef mince|lamb mince', 'spaghetti|pasta', 'onion', 'chopped tomatoes|passata', '?carrot', '?garlic', '?cheddar|parmesan', '~olive oil', '~stock cube'],
      ['Soften chopped onion (and carrot) in oil for 5 min, add garlic.', 'Brown the mince, breaking it up.', 'Add tomatoes and a crumbled stock cube; simmer 20–25 min.', 'Cook the pasta, drain and serve with the sauce and cheese.']),
    R('chilli', 'Chilli con carne', '🌶️', '45 min', ['beef mince', 'kidney beans', 'chopped tomatoes', 'onion', 'rice', '?pepper', '?garlic', '~chilli powder', '~stock cube'],
      ['Fry onion (and pepper) until soft, add garlic and chilli powder.', 'Brown the mince.', 'Add tomatoes, drained beans and stock; simmer 25 min.', 'Serve with rice.']),
    R('stir-fry', 'Chicken stir fry', '🥢', '20 min', ['chicken', 'noodles|rice', 'pepper', '?broccoli', '?mushroom', '?spring onion', '~soy sauce', '~oil'],
      ['Slice chicken and veg thinly.', 'Stir fry the chicken in a very hot pan until cooked.', 'Add veg for 3–4 min, then noodles and soy sauce. Toss and serve.']),
    R('curry', 'Chicken curry', '🍛', '40 min', ['chicken', 'onion', 'chopped tomatoes|coconut milk', 'rice', '?spinach', '?garlic', '~curry paste|curry powder'],
      ['Soften onion, add garlic and curry paste for a minute.', 'Add chicken pieces and brown.', 'Pour in tomatoes or coconut milk; simmer 20 min.', 'Stir in spinach at the end. Serve with rice.']),
    R('fajitas', 'Chicken fajitas', '🌯', '25 min', ['chicken', 'pepper', 'onion', 'wraps|tortilla', '?cheddar', '?sour cream', '?salsa', '~fajita seasoning'],
      ['Slice chicken, peppers and onion into strips.', 'Fry with seasoning until chicken is cooked.', 'Warm the wraps and fill with chicken, cheese and sour cream.']),
    R('carbonara', 'Carbonara', '🥓', '20 min', ['spaghetti|pasta', 'bacon|pancetta', 'eggs', 'parmesan|cheddar', '~black pepper'],
      ['Cook pasta. Meanwhile fry chopped bacon until crisp.', 'Beat eggs with grated cheese and lots of pepper.', 'Toss hot drained pasta with bacon off the heat, stir in egg mix with a splash of pasta water until creamy.']),
    R('mac-cheese', 'Mac and cheese', '🧀', '30 min', ['pasta', 'cheddar', 'milk', 'butter', 'flour', '?bacon'],
      ['Cook pasta.', 'Melt butter, stir in flour, then whisk in milk until thick.', 'Stir in most of the cheese, mix with pasta, top with the rest and grill until golden.']),
    R('omelette', 'Omelette', '🍳', '10 min', ['eggs', '?cheddar', '?ham', '?mushroom', '?spinach', '?tomato', '~butter'],
      ['Beat 2–3 eggs per person.', 'Cook any fillings first, then pour eggs into a buttered pan.', 'When nearly set, add cheese, fold and serve.']),
    R('jacket', 'Jacket potatoes', '🥔', '1 hr', ['potato', 'baked beans|cheddar|tuna', '?butter', '?salad'],
      ['Prick potatoes, microwave 8 min then bake at 200°C for 40–50 min until crisp.', 'Split, butter and fill with beans, cheese or tuna mayo.']),
    R('sausage-mash', 'Sausage and mash', '🌭', '35 min', ['sausage', 'potato', 'milk|butter', '?onion', '?peas', '~gravy granules'],
      ['Cook sausages in the oven (about 25 min at 200°C).', 'Boil peeled potatoes 15–20 min, mash with butter and milk.', 'Fry onion slowly for gravy, or make it from granules. Serve with peas.']),
    R('pesto-pasta', 'Pesto pasta', '🌿', '15 min', ['pasta', 'pesto', '?chicken', '?spinach', '?parmesan|cheddar', '?tomato'],
      ['Cook pasta.', 'Stir through pesto (and cooked chicken, spinach or tomatoes).', 'Top with cheese.']),
    R('pasta-bake', 'Tomato pasta bake', '🍅', '35 min', ['pasta', 'chopped tomatoes|passata', 'cheddar|mozzarella', 'onion', '?pepper', '?sausage|chicken'],
      ['Part-cook pasta for 8 min.', 'Make a quick sauce: soften onion and pepper, add tomatoes, simmer 10 min.', 'Mix, put in a dish, cover with cheese, bake 20 min at 200°C.']),
    R('fish-finger', 'Fish finger sandwiches', '🐟', '20 min', ['fish fingers', 'bread', '?lettuce', '?ketchup|mayonnaise'],
      ['Oven-cook fish fingers per the pack.', 'Butter bread, add lettuce and sauce, stack in the fish fingers.']),
    R('beans-toast', 'Cheesy beans on toast', '🫘', '10 min', ['baked beans', 'bread', '?cheddar', '~butter'],
      ['Heat beans. Toast and butter the bread.', 'Pour beans over and grate cheese on top.']),
    R('shepherds', 'Shepherd\'s / cottage pie', '🥧', '1 hr', ['lamb mince|beef mince', 'potato', 'onion', 'carrot', '?peas', '?cheddar', '~stock cube'],
      ['Brown mince with onion and carrot, add stock and simmer 20 min.', 'Boil and mash potatoes.', 'Put mince in a dish, top with mash (and cheese), bake 25 min at 200°C.']),
    R('traybake', 'Chicken & veg traybake', '🍗', '50 min', ['chicken', 'potato|sweet potato', 'pepper|carrot|broccoli', 'onion', '~olive oil', '~herbs'],
      ['Chop potatoes and veg, toss with oil and herbs on a tray.', 'Add chicken on top and roast at 200°C for 40–45 min until cooked through.']),
    R('fried-rice', 'Egg fried rice', '🍚', '15 min', ['rice', 'eggs', 'peas|sweetcorn', '?spring onion', '?chicken|prawns|ham', '~soy sauce'],
      ['Best with cold cooked rice. Fry peas and any meat for 2 min.', 'Add rice, stir fry until hot.', 'Push to the side, scramble eggs, mix through with soy sauce.']),
    R('tuna-pasta', 'Tuna pasta', '🐟', '15 min', ['pasta', 'tuna', 'sweetcorn', '?mayonnaise', '?cheddar'],
      ['Cook pasta and let it cool a little.', 'Mix with drained tuna, sweetcorn and mayo (or bake with cheese on top).']),
    R('burgers', 'Homemade burgers', '🍔', '25 min', ['beef mince|burgers', 'buns|bread', '?cheddar', '?lettuce', '?tomato', '?onion'],
      ['Shape seasoned mince into patties.', 'Fry or grill 4–5 min each side.', 'Serve in buns with cheese and salad.']),
    R('wrap-pizza', 'Wrap pizzas', '🍕', '15 min', ['wraps|tortilla|pizza base', 'chopped tomatoes|passata', 'mozzarella|cheddar', '?ham', '?pepper', '?mushroom'],
      ['Spread tomato on the wraps, add cheese and toppings.', 'Bake at 200°C for 8–10 min until crisp.']),
    R('dal', 'Lentil dal', '🍲', '35 min', ['lentils', 'onion', 'chopped tomatoes', 'rice|naan', '?spinach', '?coconut milk', '?garlic', '~curry powder'],
      ['Soften onion, add garlic and spices.', 'Add rinsed lentils, tomatoes and water; simmer 20–25 min until soft.', 'Stir in spinach. Serve with rice or naan.']),
    R('salmon', 'Salmon, rice & greens', '🍣', '25 min', ['salmon', 'rice|potato', 'broccoli|green beans|peas', '?lemon', '~soy sauce'],
      ['Cook rice.', 'Bake salmon at 200°C for 12–15 min (soy or lemon on top).', 'Steam the greens and serve together.']),
    R('toad', 'Toad in the hole', '🌭', '45 min', ['sausage', 'eggs', 'flour', 'milk', '?onion', '~gravy granules', '~oil'],
      ['Brown sausages in a hot oiled tin, 10 min at 220°C.', 'Whisk eggs, flour and milk into a batter.', 'Pour over sausages and bake 25 min without opening the oven.']),
    R('risotto', 'Mushroom risotto', '🍄', '35 min', ['rice', 'mushroom', 'onion', 'parmesan|cheddar', '?spinach', '~stock cube', '~butter'],
      ['Soften onion and mushrooms in butter.', 'Add rice, then hot stock a ladle at a time, stirring, for about 20 min.', 'Stir in cheese (and spinach) and serve.']),
    R('soup', 'Vegetable soup', '🥣', '35 min', ['carrot', 'onion', 'potato', '?leek', '?celery', '?bread', '~stock cube'],
      ['Chop veg and soften onion in a large pan.', 'Add the rest of the veg and stock to cover; simmer 20 min.', 'Blend or leave chunky. Serve with bread.']),
    R('pancakes', 'Pancakes', '🥞', '20 min', ['eggs', 'flour', 'milk', '?lemon', '?banana', '~sugar'],
      ['Whisk 2 eggs, 100 g flour and 300 ml milk into a smooth batter.', 'Cook thin ladlefuls in a hot oiled pan, about 1 min each side.', 'Serve with lemon and sugar or banana.']),
    R('quesadillas', 'Quesadillas', '🫓', '15 min', ['wraps|tortilla', 'cheddar|mozzarella', '?kidney beans|baked beans', '?pepper', '?chicken', '?salsa'],
      ['Scatter cheese and fillings on half a wrap, fold over.', 'Dry-fry 2–3 min each side until crisp and melted. Cut into wedges.']),
    R('caesar', 'Chicken caesar salad', '🥗', '20 min', ['chicken', 'lettuce|salad', '?bread', '?parmesan', '?caesar dressing|mayonnaise'],
      ['Cook and slice the chicken.', 'Toast cubes of bread in the oven for croutons.', 'Toss lettuce with dressing, chicken, croutons and cheese.'])
  ];
  return { RECIPES };
});
