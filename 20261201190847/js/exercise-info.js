/* Exercise descriptions: a generated summary from the muscle data, plus how-to steps and a tip
 * per movement family, plus notes for specific variations and equipment. */
(function () {
  const F = (names, steps, tip) => ({ names, steps, tip });

  const FAMILIES = [
    F(['Close-Grip Bench Press', 'JM Press'], [
      'Lie on the bench and take a grip about shoulder-width apart.',
      'Lower the bar to your lower chest, keeping your elbows tucked close to your sides.',
      'Press back up by straightening your arms, focusing on driving with the triceps.',
    ], 'Don’t grip so narrow that your wrists bend — shoulder-width is plenty.'),
    F(['Bench Press', 'Incline Bench Press', 'Decline Bench Press', 'Floor Press', 'Guillotine Press', 'Chest Press', 'Incline Chest Press', 'Squeeze Press'], [
      'Set up with your feet planted and your shoulder blades pulled back and down into the bench.',
      'Lower the weight under control to your chest, elbows roughly 45–70° from your torso.',
      'Press back up until your arms are straight, keeping your upper back tight the whole time.',
    ], 'Touch the same spot on your chest every rep and keep your wrists stacked over your elbows.'),
    F(['Chest Fly', 'Incline Chest Fly', 'Decline Chest Fly', 'Pec Deck', 'Cable Crossover', 'Low-to-High Cable Fly', 'High-to-Low Cable Fly', 'Suspension Fly'], [
      'Start with your arms in front of you and a slight, fixed bend in your elbows.',
      'Open your arms out wide in an arc until you feel a deep stretch across your chest.',
      'Bring your hands back together along the same arc, as if hugging a big tree, and squeeze.',
    ], 'Keep the elbow angle constant — if your elbows bend and straighten, it turns into a press.'),
    F(['Push-up', 'Weighted Push-up', 'Incline Push-up', 'Decline Push-up', 'Wide Push-up', 'Archer Push-up', 'Clap Push-up', 'Suspension Push-up', 'Diamond Push-up'], [
      'Get into a straight-arm plank with hands under or slightly outside your shoulders.',
      'Brace your core and glutes so your body stays in one straight line from head to heels.',
      'Lower your chest towards the floor, then push the ground away to return to the top.',
    ], 'If your hips sag or pike, make it easier (hands on a bench) rather than shortening the range.'),
    F(['Chest Dip', 'Triceps Dip', 'Bench Dip'], [
      'Support yourself with straight arms, shoulders pulled down away from your ears.',
      'Bend your elbows to lower your body until your upper arms are about parallel to the floor.',
      'Press back up to straight arms without shrugging.',
    ], 'Only go as deep as your shoulders feel comfortable.'),
    F(['Pullover'], [
      'Lie across or along a bench holding the weight over your chest with slightly bent arms.',
      'Lower it back over your head in an arc until you feel a stretch through your lats and chest.',
      'Pull it back over your chest along the same arc.',
    ], 'Keep your ribs down so the movement comes from your shoulders, not your lower back.'),
    F(['Svend Press'], [
      'Squeeze one or two plates together between your palms in front of your chest.',
      'Press them straight out in front of you while squeezing as hard as you can.',
      'Bring them back to your chest without letting the squeeze relax.',
    ], 'The squeeze is the exercise — the plates should never slip.'),
    F(['Landmine Press'], [
      'Hold the end of the landmine bar at shoulder height, standing or half-kneeling.',
      'Press it up and forward until your arm is straight, letting your shoulder blade move forward.',
      'Lower it back to your shoulder under control.',
    ], 'A shoulder-friendly pressing option thanks to the angled path.'),
    F(['Pull-up', 'Weighted Pull-up', 'Chin-up', 'Weighted Chin-up', 'Neutral-Grip Pull-up', 'Wide-Grip Pull-up', 'Assisted Pull-up'], [
      'Hang from the bar with straight arms and your shoulders engaged (not fully relaxed).',
      'Drive your elbows down towards your ribs and pull until your chin clears the bar.',
      'Lower all the way back to a dead hang under control.',
    ], 'Think “elbows to back pockets” to bring the lats into it instead of just the arms.'),
    F(['Lat Pulldown', 'Close-Grip Lat Pulldown', 'Single-Arm Lat Pulldown'], [
      'Sit with your thighs locked under the pads and grab the handle with straight arms.',
      'Lean back slightly and pull the handle down to your upper chest, driving your elbows down.',
      'Let it rise back up until your arms are straight and your lats are stretched.',
    ], 'Avoid swinging your torso to move the weight — keep the lean fixed.'),
    F(['Straight-Arm Pulldown'], [
      'Stand facing a high cable, hinge slightly forward and hold the bar or rope with straight arms.',
      'Keeping your arms straight, sweep the handle down until it reaches your thighs.',
      'Let it travel back up until you feel a stretch in your lats.',
    ], 'A good lat isolation exercise to pre-exhaust before rows or pull-ups.'),
    F(['Rear Delt Row'], [
      'Set up for a row with your elbows flared out wide, roughly 70–90° from your torso.',
      'Pull the weight towards your upper chest, leading with your elbows.',
      'Lower under control until your arms are straight.',
    ], 'Flared elbows shift the work from your lats to the rear delts and upper back.'),
    F(['Bent-Over Row', 'Pendlay Row', 'Yates Row', 'One-Arm Row', 'Kroc Row', 'Seated Cable Row', 'Wide-Grip Seated Row', 'Seated Row', 'Chest-Supported Row', 'T-Bar Row', 'Meadows Row', 'Seal Row', 'Inverted Row', 'Renegade Row'], [
      'Set your torso position (hinged, seated or supported) and start with straight arms.',
      'Pull the weight towards your lower ribs, driving your elbows back and squeezing your shoulder blades together.',
      'Lower it under control until your arms are straight and your shoulder blades spread apart.',
    ], 'Keep your torso still — if you have to heave, the weight is too heavy.'),
    F(['Face Pull', 'Band Pull-Apart', 'Rear Delt Fly', 'Reverse Pec Deck'], [
      'Start with your arms in front of you at shoulder height.',
      'Pull your hands back and apart, leading with the backs of your hands, until your arms are in line with your body.',
      'Pause and squeeze between your shoulder blades, then return slowly.',
    ], 'Use a light weight — these are about control and squeeze, not load.'),
    F(['Shrug'], [
      'Stand tall holding the weight at your sides or in front of you with straight arms.',
      'Lift your shoulders straight up towards your ears as high as possible.',
      'Pause for a moment at the top, then lower all the way down.',
    ], 'Don’t roll your shoulders — straight up and down is all you need.'),
    F(['Deadlift', 'Sumo Deadlift', 'Deficit Deadlift', 'Rack Pull'], [
      'Stand with the bar over mid-foot, grip it, and pull your chest up so your back is flat.',
      'Push the floor away with your legs while keeping the bar against your body.',
      'Stand tall with hips and knees locked out, then lower the bar back down the same path.',
    ], 'Take the slack out of the bar and brace your core before every rep.'),
    F(['Romanian Deadlift', 'Stiff-Leg Deadlift', 'Single-Leg Romanian Deadlift', 'Good Morning'], [
      'Stand tall with soft knees and the weight close to your body.',
      'Push your hips back and lower your torso with a flat back until you feel a strong hamstring stretch.',
      'Drive your hips forward to stand back up, squeezing your glutes at the top.',
    ], 'The range ends where your back would start to round — not at the floor.'),
    F(['Back Extension', 'Reverse Hyperextension', 'Superman', 'Bird Dog'], [
      'Set up with your hips supported and your body in a straight line.',
      'Lower (or relax) under control while keeping your spine neutral.',
      'Lift back up using your lower back and glutes until your body is straight again — not hyperextended.',
    ], 'Slow and controlled beats fast and high.'),
    F(['Overhead Press', 'Seated Overhead Press', 'Arnold Press', 'Push Press', 'Z Press', 'Bradford Press', 'Handstand Push-up', 'Pike Push-up'], [
      'Start with the weight at shoulder height, elbows slightly in front of the bar or handles.',
      'Brace your core and glutes, then press straight up until your arms are locked out overhead.',
      'Lower back to your shoulders under control.',
    ], 'Move your head out of the way and finish with the weight over the middle of your head.'),
    F(['Lateral Raise', 'Single-Arm Lateral Raise', 'Lean-Away Lateral Raise', 'Egyptian Lateral Raise', 'Landmine Lateral Raise', 'Y-Raise', 'Cuban Press'], [
      'Stand tall with the weight at your sides and a slight bend in your elbows.',
      'Raise your arms out to the sides until they reach about shoulder height, leading with your elbows.',
      'Lower slowly — the way down is half the work.',
    ], 'Think of pushing the weight out wide rather than up; stop before your traps take over.'),
    F(['Front Raise'], [
      'Stand tall holding the weight in front of your thighs.',
      'Raise it straight in front of you to about eye level, keeping a slight bend in your elbows.',
      'Lower slowly back to your thighs.',
    ], 'Your front delts already get a lot of work from presses, so this is usually optional.'),
    F(['Upright Row'], [
      'Hold the weight in front of your thighs with a grip at least shoulder-width apart.',
      'Pull it up along your body, leading with your elbows, until your upper arms are about parallel to the floor.',
      'Lower back down under control.',
    ], 'A wider grip and stopping at shoulder height keep it comfortable for most shoulders.'),
    F(['Hammer Curl', 'Cross-Body Hammer Curl', 'Reverse Curl', 'Zottman Curl'], [
      'Hold the weight with a neutral (palms facing in) or overhand grip, arms straight.',
      'Curl it up by bending your elbows while keeping your upper arms still.',
      'Lower all the way back down under control.',
    ], 'These grips bring in the brachialis and forearms, which add thickness to the arm.'),
    F(['Bicep Curl', 'Incline Curl', 'Preacher Curl', 'Concentration Curl', 'Spider Curl', 'Bayesian Curl', 'High Cable Curl', 'Drag Curl', '21s', 'Suspension Curl'], [
      'Start with your arms straight and palms facing up.',
      'Curl the weight up by bending your elbows, keeping your upper arms still.',
      'Squeeze at the top, then lower slowly until your arms are fully straight again.',
    ], 'No swinging — if your body moves, lower the weight.'),
    F(['Triceps Pushdown', 'Rope Pushdown', 'Single-Arm Pushdown'], [
      'Stand facing a high cable with your elbows pinned to your sides.',
      'Push the handle down until your arms are fully straight, squeezing your triceps.',
      'Let it come back up until your forearms are about parallel to the floor, elbows staying put.',
    ], 'Only your forearms should move.'),
    F(['Overhead Triceps Extension', 'Cross-Body Triceps Extension', 'Skull Crusher', 'Tate Press', 'Triceps Extension'], [
      'Start with your arms extended and your upper arms fixed in place.',
      'Bend only at the elbows to lower the weight behind your head (or towards your forehead).',
      'Extend your arms back to straight, squeezing the triceps.',
    ], 'Overhead positions stretch the long head of the triceps — great for growth.'),
    F(['Triceps Kickback'], [
      'Hinge forward and hold your upper arm tight to your side, parallel to the floor.',
      'Straighten your elbow to kick the weight back until your arm is fully extended.',
      'Return slowly to a 90° elbow bend.',
    ], 'Keep the upper arm high and still — it’s easy to let it drop.'),
    F(['Wrist Curl', 'Reverse Wrist Curl', 'Wrist Roller'], [
      'Rest your forearms on your thighs or a bench with your wrists hanging off the edge.',
      'Curl the weight up using only your wrists.',
      'Lower it slowly as far as is comfortable.',
    ], 'High reps work well for forearms.'),
    F(["Farmer's Walk", 'Dead Hang', 'Plate Pinch'], [
      'Grab the weight (or bar) and set your posture: tall chest, shoulders down.',
      'Hold — or walk with short, steady steps — without letting your grip open.',
      'Finish the time or distance, then put the weight down with control.',
    ], 'Great for grip strength, traps and core stability all at once.'),
    F(['Sissy Squat'], [
      'Stand tall, holding onto something for balance, and rise onto your toes.',
      'Bend your knees forward while leaning your torso back, keeping a straight line from knees to shoulders.',
      'Go as low as you can control, then push back up through your quads.',
    ], 'Very quad-focused — start with bodyweight only.'),
    F(['Wall Sit'], [
      'Lean your back against a wall and slide down until your thighs are about parallel to the floor.',
      'Keep your knees over your ankles and your back flat on the wall.',
      'Hold the position for time.',
    ], 'Log the seconds held in the reps column.'),
    F(['Squat', 'Front Squat', 'Goblet Squat', 'Box Squat', 'Pause Squat', 'Zercher Squat', 'Hack Squat', 'Pendulum Squat', 'Belt Squat', 'Bodyweight Squat', 'Pistol Squat', 'Jump Squat'], [
      'Stand with feet about shoulder-width apart, toes slightly out, and brace your core.',
      'Sit down between your heels by bending knees and hips together, keeping your chest up.',
      'Go as deep as you can with a neutral back, then drive up through your whole foot.',
    ], 'Let your knees travel forward over your toes — it’s normal and keeps you upright.'),
    F(['Leg Press', 'Single-Leg Leg Press'], [
      'Sit with your back flat against the pad and feet about shoulder-width on the platform.',
      'Lower the platform by bending your knees towards your chest as far as your lower back stays down.',
      'Press it back up without locking your knees out hard.',
    ], 'Higher foot placement = more glutes/hamstrings, lower = more quads.'),
    F(['Lateral Lunge'], [
      'Stand with your feet together, then take a big step out to the side.',
      'Sit back into the stepping leg, keeping the other leg straight, until you feel a stretch in the inner thigh.',
      'Push off to return to standing.',
    ], 'Keep the heel of the working leg flat on the floor.'),
    F(['Bulgarian Split Squat', 'Split Squat', 'Lunge', 'Reverse Lunge', 'Walking Lunge', 'Step-up'], [
      'Get into a split stance (or step onto the box) with your torso upright.',
      'Lower your back knee towards the floor until your front thigh is about parallel.',
      'Drive through your front foot to stand back up.',
    ], 'A longer stance hits glutes more; a shorter stance hits quads more.'),
    F(['Leg Extension', 'Single-Leg Extension'], [
      'Sit with your back against the pad and the roller just above your ankles; line your knee up with the machine’s pivot.',
      'Straighten your legs until they’re fully extended and squeeze your quads.',
      'Lower slowly back to the start.',
    ], 'Leaning back slightly stretches the rectus femoris for more quad work.'),
    F(['Lying Leg Curl', 'Seated Leg Curl', 'Standing Leg Curl', 'Nordic Hamstring Curl', 'Glute-Ham Raise'], [
      'Set up with the pad just above your heels and your knees lined up with the pivot.',
      'Curl your heels towards your glutes as far as possible.',
      'Lower slowly until your legs are straight again.',
    ], 'Point your toes up (dorsiflex) to get a little more out of the hamstrings.'),
    F(['Hip Thrust', 'Single-Leg Hip Thrust', 'Glute Bridge', 'Frog Pump'], [
      'Set your upper back on a bench (or lie on the floor) with feet flat and knees bent.',
      'Drive through your heels and lift your hips until your body is straight from shoulders to knees.',
      'Squeeze your glutes hard at the top, then lower under control.',
    ], 'Tuck your chin and keep your ribs down so the glutes — not the lower back — do the work.'),
    F(['Glute Kickback'], [
      'Attach the cable to your ankle (or set up in the machine) and hinge slightly forward.',
      'Kick your leg back and up by squeezing your glute, keeping your torso still.',
      'Return slowly without letting the weight stack touch.',
    ], 'Avoid arching your lower back to get more range.'),
    F(['Pull-Through', 'Kettlebell Swing'], [
      'Stand with feet a bit wider than hips and hinge your hips back with a flat back.',
      'Snap your hips forward powerfully to stand up, squeezing your glutes.',
      'Let the weight swing or pull back between your legs as you hinge again.',
    ], 'It’s a hip hinge, not a squat — your shins stay nearly vertical.'),
    F(['Hip Abduction', 'Lateral Band Walk'], [
      'Set your knees or band at the start position with your torso upright.',
      'Push your knees (or step) outwards against the resistance.',
      'Return slowly without letting the tension go.',
    ], 'Leaning forward slightly puts more emphasis on the glutes.'),
    F(['Hip Adduction', 'Copenhagen Plank'], [
      'Set up with your legs apart against the pads (or top leg on the bench for Copenhagen).',
      'Squeeze your legs together (or lift your hips) using your inner thighs.',
      'Return slowly to the start.',
    ], 'Your adductors help a lot in squats — they’re worth training.'),
    F(['Tibialis Raise'], [
      'Lean your back against a wall with your heels about a foot in front of you.',
      'Pull your toes up towards your shins as high as possible.',
      'Lower them slowly without touching the floor.',
    ], 'Great for knee and shin health; go for high reps.'),
    F(['Standing Calf Raise', 'Seated Calf Raise', 'Leg Press Calf Raise', 'Single-Leg Calf Raise', 'Donkey Calf Raise'], [
      'Put the balls of your feet on the edge of a step or platform with heels hanging off.',
      'Lower your heels as far as possible to stretch your calves and pause for a second.',
      'Rise up onto your toes as high as you can and squeeze.',
    ], 'Pause in the bottom stretch — skipping it is the most common calf mistake.'),
    F(['Crunch', 'Decline Crunch', 'Reverse Crunch', 'Bicycle Crunch', 'Sit-up', 'Decline Sit-up', 'V-Up'], [
      'Lie on your back with knees bent (or legs in position) and hands by your head or across your chest.',
      'Curl your spine to bring your ribs towards your hips, exhaling as you go.',
      'Lower back down slowly without fully relaxing.',
    ], 'Think of rolling your spine up one vertebra at a time rather than yanking your neck.'),
    F(['Plank', 'Side Plank', 'Hollow Body Hold', 'Dead Bug', 'L-Sit'], [
      'Get into position and brace your core as if about to be punched.',
      'Keep your body in a straight, rigid line and breathe steadily.',
      'Hold for time (log the seconds as reps), or perform slow, controlled reps for dead bugs.',
    ], 'Squeeze your glutes to stop your lower back from arching.'),
    F(['Hanging Leg Raise', 'Hanging Knee Raise', "Captain's Chair Leg Raise", 'Lying Leg Raise', 'Toes-to-Bar', 'Dragon Flag'], [
      'Hang or lie with your legs straight and your core braced.',
      'Raise your legs (or knees) by curling your pelvis up, not just lifting with the hip flexors.',
      'Lower slowly without swinging.',
    ], 'The last bit — tilting your pelvis up — is what really hits the abs.'),
    F(['Ab Wheel Rollout', 'Suspension Pike', 'Mountain Climber'], [
      'Start in a kneeling or plank position with your core braced and back flat.',
      'Extend away (or drive the knees in) while keeping your hips from sagging.',
      'Pull back to the start using your abs.',
    ], 'Only go as far as you can without your lower back arching.'),
    F(['Pallof Press'], [
      'Stand side-on to a cable at chest height, holding the handle at your chest.',
      'Press it straight out in front of you and resist the cable pulling you round.',
      'Hold for a second, bring it back, and repeat; then switch sides.',
    ], 'An anti-rotation exercise — the goal is to not move.'),
    F(['Russian Twist', 'Woodchopper', 'Landmine Rotation', 'Side Bend', 'Medicine Ball Slam'], [
      'Set your stance and brace your core.',
      'Rotate (or bend) through your torso under control, moving the weight across your body.',
      'Return to the start and repeat, alternating sides where applicable.',
    ], 'Move with control — the obliques work hardest when you don’t rely on momentum.'),
    F(['Clean', 'Power Clean', 'Hang Clean', 'Clean and Jerk', 'Snatch'], [
      'Start with the weight close to your body and your back flat.',
      'Extend explosively through hips, knees and ankles, then pull yourself under the weight.',
      'Catch it in the rack (or overhead) position and stand up.',
    ], 'A technical lift — keep weights light until the movement is smooth, ideally with coaching.'),
    F(['Thruster', 'Wall Ball'], [
      'Hold the weight at shoulder height and squat down.',
      'Drive up out of the squat and use that momentum to press the weight overhead.',
      'Bring it back to your shoulders as you go into the next squat.',
    ], 'One fluid movement — don’t pause between the squat and the press.'),
    F(['Turkish Get-up'], [
      'Lie on your back holding the weight straight up over your shoulder.',
      'Stand up step by step (elbow, hand, hip bridge, kneel, stand) while keeping the arm locked out.',
      'Reverse the steps to lie back down.',
    ], 'Keep your eyes on the weight for the whole movement.'),
    F(['Burpee', 'Bear Crawl', 'Battle Ropes', 'Box Jump', 'Sled Push'], [
      'Set up in your starting position and brace.',
      'Move explosively but with good form for the set reps, time or distance.',
      'Land softly and reset between reps when jumping.',
    ], 'Great for conditioning — log reps, or seconds in the reps column.'),
  ];

  const NOTES = {
    'Incline Bench Press': 'The incline (about 30°) shifts the emphasis to the upper chest and front delts.',
    'Incline Chest Press': 'The incline shifts the emphasis to the upper chest and front delts.',
    'Incline Chest Fly': 'The incline shifts the emphasis to the upper chest.',
    'Decline Bench Press': 'The decline angle emphasises the lower chest and usually lets you lift a bit more.',
    'Decline Chest Fly': 'The decline angle emphasises the lower chest.',
    'Floor Press': 'Pressing from the floor shortens the range, sparing the shoulders and emphasising the lockout.',
    'Guillotine Press': 'Lowering the bar to the neck gives a big chest stretch — use a light weight and a spotter.',
    'Squeeze Press': 'Press the dumbbells together the whole time to keep the chest working.',
    'JM Press': 'A hybrid of a close-grip bench and a skull crusher: let the bar travel towards your chin as the elbows bend.',
    'Low-to-High Cable Fly': 'Sweeping from low to high targets the upper chest.',
    'High-to-Low Cable Fly': 'Sweeping from high to low targets the lower chest.',
    'Wide Push-up': 'A wider hand position puts more stretch on the chest.',
    'Diamond Push-up': 'Hands close together under your chest shifts the work to the triceps.',
    'Decline Push-up': 'Feet elevated makes it harder and works the upper chest and shoulders more.',
    'Incline Push-up': 'Hands elevated makes it easier — a great way to build up to full push-ups.',
    'Archer Push-up': 'Shift your weight onto one arm while the other stays straight — a step towards one-arm push-ups.',
    'Chest Dip': 'Lean your torso forward to bias the chest.',
    'Triceps Dip': 'Keep your torso upright to bias the triceps.',
    'Bench Dip': 'Hands on a bench behind you; bend your knees to make it easier.',
    'Chin-up': 'The underhand grip brings the biceps in more.',
    'Neutral-Grip Pull-up': 'Palms facing each other is usually the most joint-friendly grip.',
    'Wide-Grip Pull-up': 'A wider grip shortens the range and emphasises the upper lats.',
    'Assisted Pull-up': 'The assistance takes some of your bodyweight — reduce it over time.',
    'Pendlay Row': 'Each rep starts from a dead stop on the floor with your torso parallel to it.',
    'Yates Row': 'A more upright torso and underhand grip let you handle more weight.',
    'Kroc Row': 'High-rep, heavy one-arm rows with a bit of body English allowed.',
    'Chest-Supported Row': 'The pad removes lower-back strain so you can focus on your upper back.',
    'Seal Row': 'Lying face down on a high bench removes all momentum.',
    'Inverted Row': 'Walk your feet forward to make it harder.',
    'Renegade Row': 'Row from a push-up position — keep your hips square to the floor.',
    'Meadows Row': 'A one-arm landmine row with an overhand grip on the end of the bar.',
    'Sumo Deadlift': 'A wide stance with hands inside the knees — more quads and adductors, less lower back.',
    'Deficit Deadlift': 'Standing on a plate increases the range and builds strength off the floor.',
    'Rack Pull': 'Pulling from knee height lets you overload the top half of the deadlift.',
    'Stiff-Leg Deadlift': 'Knees stay straighter than in the Romanian deadlift and each rep starts from the floor.',
    'Single-Leg Romanian Deadlift': 'Also trains balance — hold onto something if needed.',
    'Good Morning': 'The bar sits on your upper back as in a squat.',
    'Arnold Press': 'Start palms facing you and rotate them forward as you press.',
    'Push Press': 'Use a short dip and drive from your legs to get the weight moving.',
    'Z Press': 'Seated on the floor with legs straight — no help from your lower body.',
    'Handstand Push-up': 'Against a wall to start with; lower your head to the floor between your hands.',
    'Pike Push-up': 'Hips high in a V shape; lower your head towards the floor.',
    'Lean-Away Lateral Raise': 'Hold onto a post and lean away to make the bottom of the movement harder.',
    'Egyptian Lateral Raise': 'Lean away from the cable to keep tension on the side delt across the whole range.',
    'Y-Raise': 'Raise your arms in a Y shape, thumbs up — great for lower traps and shoulder health.',
    'Cuban Press': 'Upright row to shoulder height, rotate the forearms up, then press — a rotator-cuff favourite.',
    'Incline Curl': 'Lying back on an incline bench puts the biceps in a stretched position.',
    'Preacher Curl': 'The pad locks your upper arms in place and emphasises the bottom of the curl.',
    'Spider Curl': 'Lying chest-down on an incline bench emphasises the top of the curl.',
    'Bayesian Curl': 'Facing away from the cable stretches the biceps behind your body.',
    'Drag Curl': 'Drag the bar up along your torso with your elbows moving back.',
    '21s': '7 reps bottom half, 7 reps top half, 7 full reps — log it as one set of 21.',
    'Reverse Curl': 'An overhand grip targets the brachioradialis and forearm extensors.',
    'Zottman Curl': 'Curl up palms-up, rotate at the top, lower palms-down.',
    'Skull Crusher': 'Lower the bar towards your forehead or just behind your head.',
    'Tate Press': 'Elbows flared, lower the dumbbells to your chest and extend.',
    'Front Squat': 'The bar sits on the front of your shoulders, so you stay more upright and use more quads.',
    'Goblet Squat': 'Holding a weight at your chest makes it easy to stay upright — a great learning squat.',
    'Box Squat': 'Sit back onto a box, pause briefly, then drive up.',
    'Pause Squat': 'Pause 2–3 seconds at the bottom to remove the bounce.',
    'Zercher Squat': 'The bar sits in the crook of your elbows.',
    'Hack Squat': 'The fixed path lets you push your quads hard with less balance needed.',
    'Belt Squat': 'The load hangs from your hips, sparing your spine.',
    'Pistol Squat': 'A single-leg squat with the other leg held out in front.',
    'Jump Squat': 'Explode up into a jump and land softly.',
    'Bulgarian Split Squat': 'Rear foot elevated on a bench.',
    'Walking Lunge': 'Step forward into each rep and keep travelling.',
    'Reverse Lunge': 'Stepping backwards is easier on the knees.',
    'Step-up': 'Use a box about knee height and don’t push off the back leg.',
    'Nordic Hamstring Curl': 'Anchor your ankles and lower your body forward as slowly as you can.',
    'Glute-Ham Raise': 'On a GHD, curl your body up from horizontal using hamstrings and glutes.',
    'Seated Leg Curl': 'The seated position stretches the hamstrings more than the lying version.',
    'Frog Pump': 'Soles of the feet together, knees out — short-range high-rep glute bridges.',
    'Seated Calf Raise': 'Bent knees put more focus on the soleus.',
    'Donkey Calf Raise': 'Hinged at the hips, giving the calves a big stretch.',
    'Reverse Crunch': 'Curl your hips up off the floor towards your ribs.',
    'Bicycle Crunch': 'Bring opposite elbow and knee together, alternating sides.',
    'V-Up': 'Lift your legs and torso at the same time to touch your toes.',
    'Side Plank': 'Stack your feet and lift your hips so your body is straight from head to feet.',
    'Hollow Body Hold': 'Lower back pressed into the floor, arms and legs extended just off it.',
    'Dead Bug': 'Lower opposite arm and leg while keeping your lower back pressed into the floor.',
    'L-Sit': 'Support yourself on parallettes or a dip station with legs held straight out in front.',
    'Dragon Flag': 'An advanced move — lower your rigid body from the shoulders down.',
    'Toes-to-Bar': 'Raise your toes all the way to the bar.',
    'Woodchopper': 'Rotate diagonally from high to low (or low to high).',
    'Side Bend': 'Bend sideways, away from the weight, and come back up.',
    'Medicine Ball Slam': 'Lift the ball overhead and slam it into the floor as hard as you can.',
    'Power Clean': 'Caught above parallel — no full front squat at the bottom.',
    'Hang Clean': 'Starts from just above the knees rather than the floor.',
    'Clean and Jerk': 'After the clean, dip and drive the bar overhead in a split or power jerk.',
    'Snatch': 'The weight goes from the floor to overhead in one movement with a wide grip.',
    'Burpee': 'Squat, kick back to a plank, push-up, jump the feet in and jump up.',
    'Sled Push': 'Lean into the sled with straight arms and drive with short, powerful steps.',
    'Box Jump': 'Step down rather than jumping down to save your knees.',
    'Reverse Hyperextension': 'Your torso is supported and your legs swing up behind you.',
    'Bird Dog': 'On hands and knees, extend opposite arm and leg and hold briefly.',
    'Superman': 'Lying face down, lift your arms, chest and legs off the floor.',
    'Band Pull-Apart': 'Hold a band at shoulder height and pull it apart until it touches your chest.',
    'Reverse Pec Deck': 'Sit facing the pad and open your arms backwards.',
    'Copenhagen Plank': 'A side plank with your top leg on a bench, bottom leg hanging.',
    'Farmer\'s Walk': 'Walk with heavy weights at your sides for distance or time.',
    'Dead Hang': 'Hang from the bar for time — log the seconds in the reps column.',
  };

  const EQUIPMENT_NOTES = {
    Barbell: 'The barbell lets you load the heaviest and progress in small steps.',
    Dumbbell: 'Dumbbells let each side work independently and allow a slightly bigger range of motion.',
    Cable: 'The cable keeps tension on the muscle through the whole range of motion.',
    Machine: 'The machine guides the path, so you can push close to failure safely — adjust the seat so the joint lines up with the pivot.',
    'Smith Machine': 'The bar runs on fixed rails, so balance matters less and you can focus on the target muscles.',
    Kettlebell: 'The kettlebell’s offset handle adds a stability challenge.',
    Bodyweight: 'No equipment needed — make it harder with more reps, slower tempo or added weight.',
    Band: 'Band resistance increases as it stretches, so the top of the movement is hardest.',
    'EZ Bar': 'The angled grip of the EZ bar is easier on the wrists and elbows.',
    'Trap Bar': 'The trap bar keeps the load in line with your body, which is easier on the lower back.',
    Plate: 'A weight plate is all you need.',
    'Medicine Ball': 'A medicine ball works well for explosive, athletic movements.',
    Landmine: 'The landmine’s arc is joint-friendly and easy to learn.',
    Suspension: 'Suspension straps add instability; change your body angle to adjust the difficulty.',
    Other: '',
  };

  const familyOf = {};
  FAMILIES.forEach(f => f.names.forEach(n => { if (!familyOf[n]) familyOf[n] = f; }));

  const list = arr => {
    const names = arr.map(m => ExerciseDB.MUSCLES[m].toLowerCase());
    return names.length <= 1 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  };

  /** Returns {kind, summary, steps[], tip, note, equipmentNote} for an exercise object. */
  function get(e) {
    const groups = [...new Set(e.primary.map(m => ExerciseDB.MUSCLE_GROUP[m]))];
    const allMuscles = new Set(e.primary.concat(e.secondary));
    const compound = allMuscles.size >= 3 || new Set([...allMuscles].map(m => ExerciseDB.MUSCLE_GROUP[m])).size > 1;
    const kind = compound ? 'Compound' : 'Isolation';
    let summary = `${compound ? 'A compound' : 'An isolation'} ${groups.join(' & ').toLowerCase() || 'full-body'} exercise that mainly works the ${list(e.primary) || 'whole body'}`;
    summary += e.secondary.length ? `, with the ${list(e.secondary)} assisting.` : '.';
    const fam = familyOf[e.base || e.name];
    return {
      kind,
      summary,
      custom: e.description || '',
      steps: fam ? fam.steps : [],
      tip: fam ? fam.tip : '',
      note: NOTES[e.base || e.name] || '',
      equipmentNote: EQUIPMENT_NOTES[e.equipment] || '',
    };
  }

  window.ExerciseInfo = { get, FAMILIES, NOTES };
})();
