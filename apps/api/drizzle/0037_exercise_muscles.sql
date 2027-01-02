-- Worked muscles of the built-in exercises, checked against published sources. Exercises people made themselves stay as they are.
UPDATE "exercises" AS e
SET "primary_muscle" = v.main::"muscle_group", "secondary_muscles" = v.also::text[], "updated_at" = now()
FROM (VALUES
  ('chin-up', 'lats', '{biceps,upper_back,forearms}'),
  ('assisted-pull-up', 'lats', '{biceps,upper_back,forearms}'),
  ('t-bar-row', 'upper_back', '{lats,biceps,traps,lower_back}'),
  ('one-arm-kettlebell-row', 'lats', '{upper_back,biceps}'),
  ('banded-pull-apart', 'upper_back', '{shoulders,traps}'),
  ('conventional-deadlift', 'lower_back', '{glutes,hamstrings,quads,upper_back,traps,forearms}'),
  ('sumo-deadlift', 'glutes', '{quads,adductors,hamstrings,lower_back,traps,forearms}'),
  ('trap-bar-deadlift', 'quads', '{glutes,hamstrings,lower_back,traps,forearms}'),
  ('good-morning', 'hamstrings', '{lower_back,glutes}'),
  ('kettlebell-swing', 'glutes', '{hamstrings,lower_back,shoulders}'),
  ('barbell-clean-and-press', 'shoulders', '{quads,glutes,hamstrings,triceps,traps,upper_back}'),
  ('farmers-walk', 'forearms', '{traps,shoulders,abs}'),
  ('superman', 'lower_back', '{glutes,hamstrings,upper_back}'),
  ('burpee', 'full_body', '{chest,quads,triceps,shoulders,abs,glutes}'),
  ('hanging-leg-raise', 'abs', '{obliques,forearms}'),
  ('hanging-knee-raise', 'abs', '{obliques,forearms}'),
  ('incline-push-ups', 'chest', '{triceps,shoulders,abs}'),
  ('decline-push-up', 'chest', '{triceps,shoulders,abs}'),
  ('concentration-curl', 'biceps', '{forearms}'),
  ('machine-bicep-curl', 'biceps', '{forearms}'),
  ('walking', 'cardio', '{quads,calves,glutes,hamstrings}'),
  ('treadmill-run', 'cardio', '{quads,calves,glutes,hamstrings}'),
  ('outdoor-run', 'cardio', '{quads,calves,glutes,hamstrings}'),
  ('hiking', 'cardio', '{quads,glutes,hamstrings,calves}'),
  ('outdoor-cycling', 'cardio', '{quads,glutes,hamstrings,calves}'),
  ('stationary-cycling', 'cardio', '{quads,glutes,hamstrings,calves}'),
  ('rowing-machine', 'cardio', '{quads,lats,upper_back,lower_back,biceps,glutes,hamstrings}'),
  ('stair-climber', 'cardio', '{quads,glutes,calves}'),
  ('jump-rope', 'cardio', '{calves,quads,shoulders,forearms}'),
  ('assault-bike', 'cardio', '{quads,glutes,hamstrings,calves,shoulders,chest,triceps}'),
  ('swimming', 'cardio', '{lats,shoulders,chest,triceps}')
) AS v(slug, main, also)
WHERE e."user_id" IS NULL AND e."slug" = v.slug;
