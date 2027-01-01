// The signs the symptom search understands. One line for each: id | name | words people type | question | what it is.
// In the words, "a+b" means both words close together in any order, and "*" stands for any ending. A leading ! marks a danger sign: it always means care at once.
const S = `fever | Fever | fever*,high temperature,temperature,hot body,body is hot,febrile,burning up | Do you have a fever, or feel hot to the touch? | A temperature of 38 °C (100.4 °F) or more. It is the body fighting something, most often an infection.
chills | Chills or shaking | chill*,shiver*,shaking,rigor* | Do you get chills or shake with cold? | Shaking and feeling cold while the temperature climbs. Strong shaking chills point to malaria or a bacterial infection more than to a cold.
sweats | Night sweats | night sweat*,sweat*+night,sweating a lot,drenching sweat* | Do you wake up with wet clothes from sweating? | Sweat that soaks clothes or sheets at night when the room is not hot. When it goes on for weeks it needs tests.
tired | Tiredness | tired*,fatigue*,weak,weakness,no energy,exhaust*,letharg*,body weak | Are you much more tired than usual? | Being worn out even after rest. Poor sleep, stress, infection and low iron are the usual reasons.
weightloss | Losing weight without trying | weight loss,losing weight,lost weight,weight+los*,becoming thin,getting thin | Have you lost weight without trying? | Losing more than 1 in 20 of your weight in six months without trying always deserves a check.
appetite | Poor appetite | no appetite,loss of appetite,not eating,not hungry,appetite+los*,poor appetite | Have you lost your appetite? | Not wanting to eat. It comes with most infections and with low mood, stomach and liver problems.
aches | Body aches | body ache*,body pain*,muscle pain*,muscle ache*,aching all over,pain*+whole body,body+aching | Do your muscles or whole body ache? | Sore muscles all over. Flu, dengue, malaria and other infections do this.
headache | Headache | headache*,head ache*,head hurts,head+pain*,migraine* | Do you have a headache? | Pain anywhere in the head. Tension headache and migraine cause most of them.
onehead | Throbbing pain on one side of the head | throbbing+head*,one side+head*,pulsing+head* | Is the headache throbbing or on one side? | A pulsing pain on one side that gets worse when you move is typical of migraine.
light | Light hurts the eyes | light+hurt*,sensitive to light,photophobia,bright light*,light sensitiv* | Does bright light hurt your eyes? | Common in migraine. With fever and a stiff neck it can mean meningitis.
!neck | Stiff neck with trouble bending it | stiff neck,neck+stiff*,cannot bend neck | Is it hard to touch your chin to your chest? | With a fever or headache, a stiff neck can be meningitis and needs a hospital at once.
!confused | Confusion or very hard to wake | confus*,disoriented,not making sense,hard to wake,drowsy,delirious | Is there confusion, or is the person hard to wake? | New confusion means the brain is short of something: oxygen, sugar, blood flow, or it is infected. It is an emergency.
!seizure | A fit (seizure) | seizure*,convuls*,fits,had a fit,epileptic | Has there been a fit? | Shaking or stiffness with loss of awareness. A first fit, or one longer than 5 minutes, needs an ambulance.
!worsthead | Sudden, worst headache ever | worst headache,sudden+severe+headache,thunderclap,sudden headache | Did it start suddenly and is it the worst headache of your life? | A headache that peaks within a minute can be bleeding around the brain.
dizzy | Dizziness | dizz*,lightheaded*,light headed,unsteady,woozy | Do you feel dizzy or light-headed? | Feeling faint or unsteady. Standing up quickly, too little water, low sugar and anaemia are common reasons.
spin | The room is spinning | spinning,vertigo,room+spin* | Does the room seem to spin? | A false feeling of turning. It most often comes from the balance part of the inner ear.
faint | Fainting | faint*,passed out,blacked out,collapsed | Have you fainted? | A short loss of consciousness. It is often harmless, but not during exercise, with chest pain or in pregnancy.
numb | Numbness or tingling | numb*,tingl*,pins and needles | Is any part numb or tingling? | Nerves being pressed or short of what they need. Long-standing high sugar and a trapped nerve are common reasons.
!weakside | Weakness on one side, drooping face or slurred speech | one side+weak*,face+droop*,slurred,cannot speak,arm+weak*,paralys*,weak+one side | Is one side of the face or body weak, or is speech slurred? | These are the signs of a stroke. Every minute counts.
vision | Blurred vision | blur*,vision+los*,cannot see,seeing double,double vision,poor vision | Is your sight blurred? | Tired eyes, the need for glasses, migraine and high sugar all blur sight. Sudden loss of sight is an emergency.
cough | Cough | cough* | Do you have a cough? | The body clearing the airways. Most coughs come from a virus and settle in three weeks.
phlegm | Cough with yellow or green phlegm | phlegm,sputum,mucus,cough*+green,cough*+yellow,wet cough,productive cough | Does the cough bring up yellow or green phlegm? | Coloured phlegm comes with both viral and bacterial infections. The colour alone does not mean you need an antibiotic.
longcough | A cough for more than 2 weeks | cough*+weeks,cough*+months,chronic cough,persistent cough,cough*+long time | Has the cough lasted more than 2 weeks? | A cough this long needs a tuberculosis test in many countries, and a look for asthma, reflux and smoking damage.
!bloodcough | Coughing up blood | cough*+blood,blood+sputum,blood+phlegm | Have you coughed up blood? | A few streaks can follow hard coughing, but tuberculosis, a clot or a lung growth must be ruled out quickly.
breathless | Shortness of breath | short* of breath,breathless*,cannot breathe,can't breathe,breath*+difficult*,breath*+trouble,breath*+fast*,fast breathing,not breathing well,hard to breathe,out of breath,breath*+hard | Are you short of breath? | Not getting enough air. New breathlessness at rest is always urgent.
wheeze | Wheezing | wheez*,whistl*+chest,whistl*+breath* | Is there a whistling sound when you breathe? | The sound of narrowed airways. Asthma is the usual reason.
runny | Runny or blocked nose | runny nose,blocked nose,stuffy,nose+block*,nose+run*,congest*,flu,catarrh | Is your nose runny or blocked? | A swollen nose lining, from a cold or an allergy.
sneeze | Sneezing | sneez* | Are you sneezing a lot? | Sneezing with itchy eyes points to allergy. With a sore throat it is usually a cold.
facepain | Pain in the cheeks or forehead | face pain,facial pain,sinus*,cheek*+pain*,forehead+pain*,pressure+face | Is there pain or pressure in your cheeks or forehead? | Blocked sinuses. It feels worse when you bend forward.
throat | Sore throat | sore throat,throat+pain*,throat+hurt*,throat+sore,painful throat | Is your throat sore? | Mostly viral, gone within a week.
swallow | Trouble or pain when swallowing | swallow* | Does it hurt or is it hard to swallow? | Swollen tonsils do this for a few days. If food sticks for weeks, it needs a camera test.
voice | Hoarse voice | hoarse*,lost voice,voice+los*,voice+chang* | Is your voice hoarse? | Swollen vocal cords. A hoarse voice for more than 3 weeks should be looked at.
nosmell | Lost smell or taste | smell+los*,taste+los*,cannot smell,cannot taste,no taste,no smell | Have you lost your smell or taste? | Common in COVID-19, colds and sinus disease.
glands | Swollen glands | swollen gland*,gland*,lymph node*,swollen node*,lump*+neck | Are there tender lumps in your neck, armpit or groin? | Lymph nodes working against an infection nearby. A hard lump that stays over 3 weeks needs a check.
tonsil | White patches on the tonsils | white+tonsil*,pus+tonsil*,white+throat,tonsil* | Can you see white or yellow patches at the back of the throat? | With fever and no cough, this points to a bacterial throat infection.
earpain | Ear pain | ear pain,earache,ear+pain*,ear+hurt*,ears+pain* | Does your ear hurt? | An infection behind the eardrum or in the ear canal, or pain passed on from a tooth or the jaw.
yellowtongue | Yellow coating on the tongue | yellow+tongue,tongue+coat*,coated tongue,tongue+brown | Is there a yellow coating on your tongue? | Usually dead cells and bacteria that build up when the mouth is dry, during a fever, or with smoking. On its own it is harmless.
whitemouth | White patches in the mouth | white+tongue,white+mouth,thrush,white patches | Are there white patches in your mouth that rub off? | Often thrush, a yeast that grows after antibiotics or inhalers, or when immunity is low.
mouthsores | Sores or ulcers in the mouth | mouth+sore*,mouth+ulcer*,mouth+blister*,canker,tongue+sore*,lip+sore*,ulcers+tongue | Are there sores, ulcers or blisters in your mouth? | Small ulcers heal in two weeks. One that stays longer than 3 weeks must be checked.
gumpain | Painful or swollen gums | gum*+pain*,gum*+hurt*,gum*+sore,gum*+swollen,gum*+swelling,painful gums | Are your gums painful or swollen? | Plaque along the teeth makes gums swell. Severe pain with grey ulcers is trench mouth.
gumbleed | Bleeding gums | gum*+bleed*,bleeding gums,blood+gum* | Do your gums bleed? | Gum disease in most people. With bruises or a fever, it can be a blood problem or dengue.
badbreath | Bad breath | bad breath,breath+smell*,mouth+smell* | Has your breath become bad? | Mostly from the tongue and gums. Strong, sudden bad breath with gum pain suggests an infection.
drymouth | Dry mouth | dry mouth,mouth+dry,no saliva | Is your mouth very dry? | Too little water, breathing through the mouth, some medicines, or high sugar.
toothache | Toothache | tooth*+pain*,toothache*,tooth ache,teeth+pain*,teeth+hurt* | Do you have a painful tooth? | Decay that has reached the nerve. Swelling of the face with it needs a dentist the same day.
chestpain | Chest pain | chest pain*,chest+pain*,chest+hurt*,chest+tight* | Do you have chest pain? | It can be a muscle, acid, the lungs or the heart. New chest pain must be checked.
!pressure | Chest pressure spreading to the arm, jaw or back | chest+arm,chest+jaw,crushing,chest+pressure,squeezing+chest | Does it feel like pressure, or spread to your arm, jaw or back? | This is how a heart attack often feels. Call an ambulance.
breathpain | Chest pain that is worse on breathing in | pain+breathe in,breath*+pain*,deep breath+pain* | Is the pain sharper when you breathe in? | The lining of the lung is irritated: an infection, a clot, or a strained chest muscle.
palpit | Racing or pounding heartbeat | palpitation*,heart+racing,heart+pound*,heart+fast,heartbeat | Is your heart racing or pounding? | Worry, coffee, fever, anaemia and an overactive thyroid are common reasons.
heartburn | Heartburn | heartburn,acid*,reflux,burning+chest,burning+throat,sour taste | Do you get burning behind the breastbone or a sour taste? | Stomach acid moving up. It is worse after meals and when lying down.
legswell | Swelling of both legs | swollen legs,swollen feet,leg*+swell*,feet+swell*,ankle*+swell*,swollen ankles | Are both your legs or ankles swollen? | Fluid collecting: long standing, heart, kidney or liver disease, and some blood pressure tablets.
oneleg | One swollen, painful calf | calf+pain*,calf+swell*,one leg+swollen,one leg+pain*,swollen+one leg | Is one calf swollen or painful? | A clot in a deep vein can do this and can travel to the lungs.
nausea | Feeling sick (nausea) | nausea*,nauseous,feel sick,feeling sick,queasy,want to vomit | Do you feel like vomiting? | An upset stomach, but also migraine, pregnancy, pain and many medicines.
vomit | Vomiting | vomit*,throwing up,puk* | Are you vomiting? | The risk is losing water. Small, frequent sips stay down best.
diarrhoea | Diarrhoea | diarrh*,diarh*,diarea,diarrea,loose stool*,running stomach,watery stool*,loose motion* | Do you have diarrhoea? | Three or more loose stools a day. Water and salts matter more than any medicine.
bloodystool | Blood in the stool | blood*+stool*,blood*+poop,blood+toilet,bloody diarrh*,rectal bleeding,blood+faeces | Is there blood in your stool? | Bright drops on the paper are usually piles. Blood mixed in the stool needs tests.
!blackstool | Black, sticky stool | black stool*,black+stool*,black poop,tarry | Is your stool black and sticky? | Digested blood from the stomach. Iron tablets also darken stool.
!vomitblood | Vomiting blood | vomit*+blood,blood+vomit* | Have you vomited blood? | Bleeding in the stomach or gullet. Go to hospital now.
constipation | Constipation | constipat*,cannot poop,hard stool*,no bowel movement | Are you constipated? | Fewer than three stools a week, or hard ones. Water, fibre and movement help most people.
bloating | Bloating or gas | bloat*,gas,gassy,belching,fullness,burp* | Do you feel bloated? | Gas or slow bowels. Bloating on most days for weeks in a woman over 50 needs a check.
belly | Stomach pain | stomach pain*,stomach ache*,stomachache*,belly+pain*,abdom*+pain*,tummy+pain*,stomach+hurt*,belly ache*,tummy ache* | Does your stomach hurt? | Where it hurts tells the most: upper middle, right side or low down.
cramps | Cramps that come and go | cramp*,colic* | Does the pain come and go in waves? | The gut, a kidney stone or the womb squeezing.
upperbelly | Pain in the upper middle belly | upper stomach,upper abdom*,upper belly,epigastri*,below+ribs,stomach+burning | Is the pain in the upper middle of your belly? | The place of the stomach and pancreas.
rightupper | Pain under the right ribs | right+ribs,upper right,right upper | Is the pain under your right ribs? | The place of the liver and gallbladder. It is often worse after fatty food.
rightlower | Pain low on the right side | lower right,right lower,right side+pain*,right+abdom* | Is the pain low on the right side? | Appendicitis often starts at the navel and settles here.
lowerbelly | Pain in the lower belly | lower abdom*,lower belly,lower stomach,pelvic pain,pelvi*,below navel | Is the pain low in your belly? | The place of the bladder, womb and ovaries.
jaundice | Yellow eyes or skin | yellow+eye*,yellow+skin,jaundice,eyes+yellow | Are the whites of your eyes yellow? | Bilirubin building up, from the liver, the bile ducts or broken red blood cells. It always needs a blood test.
darkurine | Dark urine | dark urine,urine+dark,brown urine,cola+urine,urine+tea | Is your urine dark like tea? | Too little water, or bile in the urine when the liver is ill.
palestool | Pale stool | pale stool*,white stool*,clay+stool*,grey stool* | Is your stool pale? | Bile is not reaching the gut, so a duct may be blocked.
itch | Itching | itch* | Is your skin itchy? | Dry skin, allergy or scabies. Itching all over without a rash can come from the liver, kidneys or thyroid.
burnpee | Burning when passing urine | burn*+urin*,burn*+pee*,pain*+urin*,pain*+pee*,dysuria,burn*+urine | Does it burn when you pass urine? | A bladder infection is the usual reason, and infections passed on during sex are another.
oftenpee | Passing urine often | urinat*+often,pee*+often,frequent urin*,urinat*+lot,pee*+lot,peeing all night,urinat*+night,pee*+night,wak*+urinat*,wak*+pee | Do you pass urine more often than usual? | With burning, think of infection. With great thirst, think of high sugar.
bloodpee | Blood in the urine | blood*+urine,blood*+pee,red urine,pink urine | Is there blood in your urine? | An infection or a stone in most people. It always needs a urine test, even if it stops.
flank | Pain in the side or back below the ribs | flank,side+back+pain*,kidney pain,kidney*+pain* | Is there pain in your side, below the ribs at the back? | The place of the kidneys. With fever it suggests an infection there.
discharge | Unusual genital discharge | discharge+vagina*,vaginal discharge,discharge+penis,penis+discharge,discharge+smell*,discharge* | Is there unusual discharge from the vagina or penis? | Some discharge is normal in women. A new smell, colour or itch is not.
genitalsore | A sore on the genitals | genital*+sore*,genital*+ulcer*,penis+sore*,vagina*+sore*,sore+private,genital blister* | Is there a sore or blister on your genitals? | Herpes hurts. Syphilis is painless and easy to miss.
testicle | Pain in a testicle | testic*,scrot*,balls+pain* | Does a testicle hurt? | Sudden, severe pain can be a twisted testicle. It must be treated within 6 hours.
periodmiss | A missed period | missed period*,period+late,late period*,no period*,period+miss* | Have you missed a period? | Pregnancy first. Stress, weight change and hormone problems follow.
heavyperiod | Heavy periods | heavy period*,heavy bleed*,period*+heavy,clots+period* | Are your periods very heavy? | Changing a pad every hour or two, or passing large clots. It is a common reason for low iron.
periodpain | Painful periods | period pain*,period*+pain*,menstrual cramp*,painful period* | Do your periods hurt? | Cramps for a day or two are common. Pain that stops you from working or studying is not normal.
vbleed | Vaginal bleeding outside a period | bleeding between period*,spotting,bleed*+after sex,vagina*+bleed*,bleed*+pregnan* | Is there vaginal bleeding outside your period? | In pregnancy, after sex or after the change of life it needs a check soon.
backpain | Back pain | back pain*,backache,back+pain*,back+hurt*,waist pain | Does your back hurt? | Strained muscles and joints in nine of ten people. It improves faster if you keep moving.
legshoot | Pain shooting down one leg | sciatica,shoot*+leg,pain*+down+leg,leg+electric | Does the pain shoot down one leg? | A nerve root pressed in the lower back.
jointpain | Joint pain | joint*+pain*,joint*+ache*,painful joints,knee*+pain*,arthritis,joint*+swollen | Do your joints hurt? | Wear, inflammation or an infection. How many joints, and which, gives the answer.
hotjoint | One hot, swollen, very painful joint | big toe,toe+swollen,joint+hot,swollen toe,gout | Is one joint hot, red and very painful? | Gout, or an infection inside the joint, which is an emergency.
morningstiff | Stiff joints for over 30 minutes in the morning | morning stiff*,stiff*+morning | Are your joints stiff for more than half an hour in the morning? | Points to inflammation such as rheumatoid arthritis, not wear.
rash | Skin rash | rash*,spots+skin,skin+spots,red spots,skin eruption | Do you have a rash? | Its shape, place and itch tell more than its colour.
butterfly | Butterfly rash (malar rash) | malar*,mallar*,butterfly rash,butterfly+rash,butterfly+face,cheek*+rash,cheek*+red*,red cheeks,rash+nose | Is the rash or redness across both cheeks and the nose? | A butterfly rash is a red, pink or darker patch across both cheeks and the bridge of the nose.
hotskin | A hot, red, spreading patch of skin | skin+hot+red,red+spreading,cellulitis,skin+infection,red+swollen+skin | Is a patch of skin hot, red and spreading? | A bacterial skin infection. Draw round it with a pen to see whether it grows.
blisters | Itchy blisters all over | blister*,fluid filled,chicken pox | Are there small blisters on the skin? | In crops all over the body they suggest chickenpox.
bandrash | Painful blisters in a band on one side | shingles,one side+blister*,one side+rash,band+rash | Is the rash painful and only on one side of the body? | The pattern of shingles. Treatment works best in the first 3 days.
ringrash | A ring-shaped, scaly patch | ringworm,ring+rash,round patch*,circular+rash | Is there a round, scaly patch with a clearer centre? | A fungus on the skin. A cream for some weeks clears it.
nightitch | Itching that is worse at night | itch*+night | Is the itching worst at night, and do others at home itch? | Typical of scabies. Everyone in the home needs treatment on the same day.
hives | Raised itchy welts that come and go | hives,welts,urticaria,raised+itch* | Are there raised, itchy welts that move around? | An allergic reaction in the skin. With swelling of the face or trouble breathing, it is an emergency.
!faceswell | Swelling of the face, lips or tongue | face+swell*,swollen face,lips+swell*,swollen lips,tongue+swell*,throat closing | Are your face, lips or tongue swelling? | Can close the airway. Call an ambulance if it is new.
redeye | Red eye | red eye*,eye*+red,pink eye,bloodshot | Is your eye red? | Mostly a virus or allergy. With pain or poor sight, it needs a doctor today.
eyedischarge | Sticky or watery eyes | sticky eye*,eye*+discharge,watery eye*,eye*+water*,eye*+pus | Are your eyes sticky or watering? | Sticky eyes suggest an infection. Itchy, watery eyes suggest allergy.
eyepain | Eye pain | eye*+pain*,eye*+hurt*,pain behind eye* | Does the eye itself hurt? | Pain deep in a red eye with poor sight can be glaucoma. Pain behind the eyes with fever suggests dengue.
thirst | Great thirst | thirst*,drink*+lot+water,drink*+lots,drink*+too much | Are you very thirsty? | With frequent urine and tiredness, test your blood sugar.
hairloss | Hair loss | hair loss,hair+fall*,losing hair,hair+los* | Are you losing hair? | Stress, low iron and thyroid problems cause thinning all over. Round bald patches are different.
cold | Always feeling cold | always cold,feel* cold,cold hands,cold intolerance | Do you feel cold when others do not? | An underactive thyroid or low iron.
heat | Cannot stand the heat | heat intolerance,always hot,cannot stand heat | Do you feel too hot when others do not? | An overactive thyroid, or the change of life.
tremor | Shaking hands | tremor*,hand*+shak*,shaky | Do your hands shake? | Worry, coffee or an overactive thyroid. A shake at rest on one side is different.
weightgain | Gaining weight | weight gain,gaining weight,weight+gain* | Have you gained weight without a change in food? | Hormones, some medicines, or fluid.
pale | Pale skin or gums | pale skin,looks pale,pale,paleness | Do you look paler than usual? | Too few red blood cells. Look at the inside of the lower eyelid.
bruises | Easy bruising | bruis*,bleed easily | Do you bruise easily? | Fragile skin with age, some medicines, or too few platelets.
sad | Low mood | sad*,depress*,hopeless*,low mood,crying,feeling down,feel empty | Have you felt down or hopeless on most days? | When it lasts two weeks or more it is an illness that can be treated.
worry | Worry that will not stop | anxi*,worr*,stress*,overthink*,nervous | Do you worry a lot and find it hard to stop? | Worry becomes a condition when it is there on most days and gets in the way.
panic | Sudden waves of terror | panic*,sudden fear | Do you get sudden attacks of fear with a racing heart? | A panic attack peaks in ten minutes and passes. It feels like a heart attack but is not one.
nosleep | Trouble sleeping | insomnia,cannot sleep,can't sleep,trouble sleeping,sleepless*,not sleeping,sleep+problem* | Do you struggle to fall or stay asleep? | Screens, stress, caffeine and low mood are the most common reasons.
snore | Loud snoring | snor*,stop breathing+sleep | Do you snore loudly or stop breathing in your sleep? | With sleepiness by day it can be sleep apnoea.`;

/** Facts about the person that change what is likely. */
const R = `malariaarea | In or back from a malaria area | malaria area,travelled,traveled,mosquito* | Have you been in an area with malaria in the last month?
pregnant | Pregnant | pregnan* | Are you pregnant, or could you be?
smoker | Smoking | smok*,cigarette* | Do you smoke?
child | A child under 5 | my baby,my child,toddler,infant,my son,my daughter,baby | Is this about a child under 5?
older | Over 60 | elderly,my grandmother,my grandfather,years old | Are you over 60?
unsafe | Unsafe food or water, or others ill too | bad food,food poison*,ate+outside,street food,dirty water,ate something | Did you eat or drink something that may have been unsafe, or are others ill too?
sex | A new partner or sex without a condom | unprotected sex,new partner,without condom,sex | Have you had sex without a condom recently?
effort | Comes on with effort, eases with rest | when i walk,climb* stairs,exercis*,exertion | Does it come when you walk or climb, and ease when you rest?
injury | After an injury or heavy lifting | injur*,fell,accident,lift*+heavy,hit my | Did it start after an injury or lifting something heavy?`;

/** The words people search with, where the full name of a sign is longer. */
const SHORT = { effort: "pain that comes with effort", pregnant: "pregnancy", older: "age over 60", child: "a child under 5", malariaarea: "a stay in a malaria area", smoker: "smoking", unsafe: "unsafe food or water", sex: "unprotected sex", injury: "an injury or heavy lifting", periodmiss: "missed period", yellowtongue: "yellow tongue", gumpain: "painful gums", neck: "stiff neck", jaundice: "yellow eyes", hotskin: "red, hot skin", weakside: "weakness on one side", worsthead: "sudden severe headache", pressure: "chest pressure", breathpain: "chest pain when breathing in", chills: "chills", onehead: "headache on one side", light: "sensitivity to light", confused: "confusion", seizure: "seizure", phlegm: "cough with phlegm", longcough: "cough for weeks", facepain: "face pain", swallow: "trouble swallowing", nosmell: "loss of smell", tonsil: "white patches on the tonsils", palpit: "heart palpitations", legswell: "swollen legs", oneleg: "swollen, painful calf", nausea: "nausea", bloating: "bloating", cramps: "stomach cramps", upperbelly: "upper stomach pain", rightupper: "pain under the right ribs", rightlower: "lower right stomach pain", lowerbelly: "lower stomach pain", burnpee: "burning when you pee", oftenpee: "peeing often", flank: "side pain below the ribs", discharge: "genital discharge", genitalsore: "genital sore", testicle: "testicle pain", vbleed: "bleeding between periods", legshoot: "pain down one leg", hotjoint: "hot, swollen joint", morningstiff: "morning stiffness in the joints", blisters: "blisters", bandrash: "blisters on one side", ringrash: "ring-shaped rash", hives: "hives", faceswell: "swollen face or lips", eyedischarge: "sticky or watery eyes", cold: "always feeling cold", heat: "feeling hot all the time", worry: "constant worry", panic: "panic attack", weightloss: "unexplained weight loss", weightgain: "weight gain", spin: "vertigo", mouthsores: "mouth sores", whitemouth: "white patches in the mouth", butterfly: "butterfly (malar) rash", numb: "numbness and tingling", eyepain: "eye pain", itch: "itching" };
const say = (id, name) => SHORT[id] ?? (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
const rows = (t, risk) => t.split("\n").map((l) => { const [id, name, words, ask, about = ""] = l.split("|").map((x) => x.trim()), danger = id.startsWith("!"), key = id.replace("!", ""); return { id: key, name, words: words.replace(/'/g, "").split(","), ask, about, danger, risk, say: say(key, name), slug: say(key, name).toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }; });
export const SIGNS = [...rows(S, false), ...rows(R, true)];
export const signOf = Object.fromEntries(SIGNS.map((s) => [s.id, s]));

const FILLER = new Set("my i im am is are was a an the and of in on at to have has had having got get feel feeling some very really so been with from for it that this me also since days day week what could be".split(" "));
const flat = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['\u2019]/g, "").replace(/[^a-z0-9,.;]+/g, " ").trim();
/** One letter wrong is forgiven in words of six letters or more: "diarhoea", "headach". */
function close(a, b) {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 6 || a[0] !== b[0]) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
const same = (word, want) => (want.endsWith("*") ? word.startsWith(want.slice(0, -1)) || (want.length > 6 && close(word.slice(0, want.length - 1), want.slice(0, -1))) : word === want || close(word, want));
const NO = new Set(["no", "not", "without", "never", "dont", "isnt", "deny", "denies"]);

/** Where a phrase stands in the words of a sentence: [first, last], or null. */
function findPhrase(words, phrase) {
  if (phrase.includes("+")) {
    const parts = phrase.split("+").map((p) => p.split(" "));
    const spots = parts.map((p) => words.flatMap((_, i) => (p.every((w, k) => words[i + k] !== undefined && same(words[i + k], w)) ? [i] : [])));
    if (spots.some((s) => !s.length)) return null;
    for (const first of spots[0]) { const all = [first, ...spots.slice(1).map((s) => s.reduce((b, x) => (Math.abs(x - first) < Math.abs(b - first) ? x : b)))]; if (new Set(all).size === all.length && Math.max(...all) - Math.min(...all) <= 6) return [Math.min(...all), Math.max(...all)]; }
    return null;
  }
  const p = phrase.split(" ");
  for (let i = 0; i + p.length <= words.length; i++) if (p.every((w, k) => same(words[i + k], w))) return [i, i + p.length - 1];
  return null;
}
/** Reads a sentence such as "yellow tongue, high fever and painful gums, no cough". { yes, no, rest }: signs named, signs denied, and words nobody understood. */
export function readSigns(text) {
  const yes = new Set(), no = new Set(), rest = [];
  // each part between commas or joining words is read by itself, so that "stomach pain and yellow eyes" does not become "yellow stomach"
  for (const part of flat(text).split(/[,.;]| and | but | also | plus | then /).map((p) => p.trim()).filter(Boolean)) {
    const words = part.split(" "), used = new Set();
    for (const s of SIGNS) for (const w of s.words) {
      const at = findPhrase(words, w); if (!at) continue;
      const before = words.slice(Math.max(0, at[0] - 3), at[0]);
      (before.some((b) => NO.has(b)) ? no : yes).add(s.id);
      for (let i = at[0]; i <= at[1]; i++) used.add(i);
      break;
    }
    words.forEach((w, i) => { if (!used.has(i) && !FILLER.has(w) && !NO.has(w) && w.length > 3) rest.push(w); });
  }
  // the exact sign makes the general one double: "painful periods" is not also stomach pain
  if (yes.has("jaundice") && !/tongue|mouth/.test(flat(text))) yes.delete("yellowtongue");
  if (yes.has("longcough") || yes.has("phlegm") || yes.has("bloodcough")) yes.add("cough");
  for (const x of ["upperbelly", "rightupper", "rightlower", "lowerbelly"]) if (yes.has(x)) yes.add("belly");
  if (yes.has("butterfly")) yes.delete("rash");
  if (yes.has("pressure")) yes.add("chestpain");
  if (yes.has("onehead") || yes.has("worsthead")) yes.add("headache");
  if (yes.has("bloodystool") && yes.has("vomitblood") && !/vomit/.test(flat(text))) yes.delete("vomitblood");
  for (const x of yes) no.delete(x);
  return { yes: [...yes], no: [...no], rest };
}
