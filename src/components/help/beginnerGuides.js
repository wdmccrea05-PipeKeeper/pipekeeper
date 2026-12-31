// Single source for onboarding, Help, searchable documentation, FAQ and How-To.
const task = (id, title, description, route, linkLabel) => ({id,title,description,route,linkLabel});
const topic = (title, text) => ({title,text});
const source = (label, url) => ({label,url});
const tobaccoSafety = source('CDC — tobacco and cancer','https://www.cdc.gov/cancer/risk-factors/tobacco.html');
const alcoholSafety = source('CDC — alcohol and health','https://www.cdc.gov/alcohol/about-alcohol-use/');
const profile = task('preferences','Set your preferences','Open Profile, find your module’s preference settings, and save only preferences you already know. Leave unfamiliar fields blank.','/Profile','Open Profile');
const curator = task('curator','Explore Curator','Ask a catalog question, such as which records are missing measurements or storage information. Review sources and proposed edits before approving.','/Curator','Open Curator');
const report = module => task('report','Review your collection report','Open the Reporting Center, select the module and report, and inspect the underlying records. Export options depend on your access.','/ReportingCenter?module='+module,'Open reports');
export const BEGINNER_GUIDES = {
  pipekeeper: {
    module:'pipekeeper', name:'PipeKeeper', title:'For New Pipe Smokers', home:'/PipeKeeper',
    summary:'Learn pipe and tobacco terminology, document your collection, manage storage, and use the session journal and analysis tools.',
    tasks:[
      profile,
      task('pipe','Catalog a pipe','Record maker, model, shape, bowl material, condition, chamber diameter and depth if known. Add photos and edition documentation; do not guess missing measurements.','/Pipes','Open Pipes'),
      task('blend','Catalog your tobacco records','Record manufacturer, blend family, cut, components and inventory. Keep sealed and opened quantities separate.','/Tobacco','Open Tobacco'),
      task('storage','Document containers and dates','In the blend record, record tins, pouches or bulk containers, opened versus sealed status, quantity, location and cellaring date. Check the quantity before any automatic adjustment.','/Tobacco','Open tobacco inventory'),
      task('journal','Learn the session journal and stopwatch','Open Log Session. The Start timer control opens a large stopwatch. Pause, resume, reset, minimize, or tap Done to return elapsed time. You can enter time manually, leave it blank, or cancel without saving.','/PipeKeeper?action=log-smoke','Open session form'),
      task('history','Review your existing history','Open Session History to view recorded duration, condition, rating and notes. Comparing records does not require a new session.','/SessionHistory?module=pipe','Open pipe history'),
      task('balancing','Explore collection balancing','Open Insights → Pairings → Balancing & Specialization. Choose a goal, create suggestions, inspect before/after and historical cautions, and approve only changes you want.','/Insights?tab=pairings&balancing=1','Open balancing'),
      curator,report('pipekeeper')
    ],
    topics:[
      topic('Pipe parts and measurements','The bowl surrounds the tobacco chamber. Chamber diameter is its internal width; chamber depth is its internal depth. The shank connects the bowl to the stem. Briar, meerschaum and other materials, different shapes, and interchangeable bowls are separate catalog attributes. Record the specific bowl and measured dimensions rather than assuming all pipes of one shape are identical.'),
      topic('Understanding tobacco labels','A blend family describes composition or style (Virginia, Burley, English, aromatic and others). Cut describes the physical form, such as ribbon, flake, or plug. Component leaves, flavoring, strength and cut are distinct fields. A specialization is a collector’s designation, not a guarantee of suitability.'),
      topic('Containers and preservation','Intact factory-sealed tins are distinguishable from opened tins. Clean, tightly closing glass jars are commonly used for longer-term preservation; ordinary pouches and loose-fitting containers are less protective. Keep distinct blends in separate labeled containers, away from heat, direct light and large environmental changes. Document seal condition and inventory; do not use a cigar humidor’s humidity target for all pipe tobacco.'),
      topic('Cellaring and aging records','Enter the packaging, acquisition or cellaring date, whether sealed or opened, storage location and any condition changes. Aging is elapsed time, not a promise of improvement or a deadline to use an item. Avoid assuming every blend ages alike; record the manufacturer’s guidance when available. If a seal fails or contamination is suspected, isolate the record and note the condition; do not treat a timer or app score as a safety check.'),
      topic('Journal, timer and observations','The stopwatch records elapsed time only, without cadence targets or reminders. Optional journal tips explain record accuracy. Record a condition observation, residual aroma, rating, and measured quantity only if known. When enabled, inventory adjustment uses the recorded quantity or a clearly identified estimate against opened stock; review the receipt if confirmation is needed.'),
      topic('Specialization, scores and condition','Basic and Advanced Pairings use the same catalog model; measured geometry, material, recorded blend properties and saved preferences matter. Scores and evidence confidence are different. Balancing goals compare fit, representation and overlap. Residual aroma (sometimes called ghosting) is a condition consideration: historical labels and linked notes may warrant review, but do not prove residue. No suggested designation is saved until you confirm.'),
      topic('Health and safety','Pipe tobacco contains nicotine and smoke carries serious health risks. No smoking method, pipe shape, duration or app score makes tobacco safe. If you do not use tobacco, do not start. Keep tobacco away from children and pets; the app is a collection journal, not a smoking coach or medical device.')
    ],
    sources:[source('Tobacconist University — Pipe tobacco storage (preservation reference)','https://tobacconistuniversity.org/campus/pipe-tobacco-storage/'),tobaccoSafety]
  },
  cigarkeeper: {
    module:'cigarkeeper',name:'CigarKeeper',title:'For New Cigar Smokers',home:'/CigarKeeper',
    summary:'Understand cigar labels, record your collection and humidors, and learn the journal and condition tools.',
    tasks:[
      profile,
      task('cigar','Catalog a cigar','Record brand, line, vitola, length, ring gauge, wrapper, country, box date and quantity as documented. Keep individual sticks and boxes distinguishable.','/Cigars','Open cigar collection'),
      task('humidor','Set up storage records','From CigarKeeper select Humidors, add or select your storage container, record capacity, readings and maintenance, and assign existing records to it.','/Cigars?tab=humidors','Open Humidors'),
      task('condition','Review existing condition data','Check recorded temperature/RH, fill counts and condition observations. Add dated readings and note suspected seal issues; a reading is not a safety guarantee.','/Cigars?tab=humidors','Review storage'),
      task('journal','Learn the session journal and stopwatch','From CigarKeeper select Log Session. Start timer opens a large popup; pause, resume, reset, minimize or tap Done. A single duration field accepts recorded or manual time. Cancel without saving if you are just exploring.','/CigarKeeper','Open CigarKeeper'),
      task('history','Review history and insights','See recorded duration, notes and ratings in Session History. Review inventory and environmental trends in Insights.','/SessionHistory?module=cigar','Open cigar history'),
      curator,report('cigarkeeper')
    ],
    topics:[
      topic('Cigar 101: anatomy and labels','Wrapper is the outer leaf, binder holds the filler together, and filler forms the interior. Vitola describes a format or size; ring gauge is the diameter in sixty-fourths of an inch. Strength and body are different descriptive concepts, not safety ratings. Record the actual label rather than inferring origin or strength from wrapper color.'),
      topic('What a humidor does','A humidor is a storage enclosure, with a humidification element and a hygrometer to measure relative humidity (RH). Temperature and RH are separate readings. Wood boxes, well-sealed acrylic or other suitable enclosures have different seal and maintenance characteristics. Create a distinct storage record for each enclosure.'),
      topic('Temperature and humidity as preservation references','A common traditional storage reference is about 70°F (21°C) and 70% RH; specialist preservation literature also discusses roughly 65–70% RH and stable temperatures below about 72°F (22°C). These are product-preservation references, not health or smoking targets. Follow the enclosure and manufacturer’s guidance, check the measuring device, and record actual readings rather than entering a target as a measurement. Excess moisture can contribute to mold; large swings warrant inspection.'),
      topic('Aging, box dates and condition','Distinguish a manufacturer box date, acquisition date, and storage start date. Aging is not automatically a quality improvement and no universal aging duration applies. Document seal, packaging, readings and observations over time; check manufacturer guidance. Isolate suspected mold or pest damage and do not use a possibly contaminated item.'),
      topic('Journal and stopwatch','Use the single optional duration field or Start timer. The popup offers pause/resume, reset, minimize and Done. The form also supports existing condition and construction notes, subjective observations, and ratings. You can keep a record without reopening or consuming an item; comparisons are based on records, not use targets.'),
      topic('Curator and reports','Ask which inventory records lack vitola, box date, location or condition data. The humidor and collection analytics report on recorded storage, classification and history. Missing readings are unknown; no report certifies safety.'),
      topic('Health and safety','Cigar tobacco and smoke carry serious health risks, including without inhalation. Nicotine can be addictive. No humidor setting, session duration or cigar format makes smoking safe. If you do not use tobacco, do not start. Keep tobacco away from children and pets.')
    ],
    sources:[source('Tobacconist University — Humidity and temperature (preservation reference)','https://tobacconistuniversity.org/campus/faq/cigar-humidifiers/'),source('CDC — Cigars','https://www.cdc.gov/tobacco/other-tobacco-products/cigars.html'),tobaccoSafety]
  },
  whiskeykeeper: {
    module:'whiskeykeeper',name:'WhiskeyKeeper',title:'Whiskey, Bourbon & Scotch Basics',home:'/WhiskeyKeeper',
    summary:'Read whiskey labels, understand the main classifications, and manage a bottle collection and tasting records.',
    tasks:[
      profile,task('bottles','Catalog your bottles','Record distillery, expression, type, region, volume, ABV, age statement, batch or edition and acquisition details from the label.','/Whiskey','Open bottles'),
      task('storage','Document storage and condition','Keep a distinct record for each edition or bottle when appropriate. Record storage location, seal or open status, fill level and condition; preserve receipts and provenance.','/Whiskey','Review bottles'),
      task('journal','Explore tasting records','Open Tastings to review existing notes. Record only actual observations, not suggested quantities or targets.','/Tastings','Open tastings'),
      curator,report('whiskeykeeper')
    ],
    topics:[
      topic('Whiskey versus bourbon versus Scotch','Whiskey (also spelled whisky) is a category of spirits distilled from fermented grain. Bourbon is a particular US whiskey type; its mash contains at least 51% corn and it is stored in new charred oak. Straight bourbon has at least two years of qualifying storage. Scotch whisky is produced and matured in Scotland for at least three years, with a minimum bottling strength of 40% ABV. Both bourbon and Scotch are whiskey; the terms are not interchangeable.'),
      topic('Single malt, blends and age statements','Single malt Scotch is made at one distillery from malted barley using the required pot-still process; blended Scotch combines malt and grain whiskies. Single malt does not mean single cask. An age statement refers to qualifying maturation, not the number of years a bottle has been owned. A batch, cask or edition identifier is useful for distinguishing similar records.'),
      topic('Proof and ABV','ABV is the percentage of a liquid’s volume that is alcohol; in the United States, proof is twice the ABV. Enter these as label facts, not as recommendations.'),
      topic('Storage and provenance','Unlike wine, whisky does not continue cask maturation in a sealed bottle. Keep bottles protected from direct light and extremes, and document seal condition, fill level, acquisition and edition information. A rare edition is not necessarily easy to replace; distinguish documented scarcity from estimated value.'),
      topic('Understanding tasting notes','The journal can distinguish aroma descriptors, appearance, subjective impressions and rating from label facts. Terms like peat, oak, vanilla or grain are descriptive associations, not a claim that an ingredient was added. Leave fields unknown rather than copying an unrelated note.'),
      topic('Alcohol and health','Alcohol use carries health risks. You do not need to drink to learn about labels or maintain a collection; if you do not drink, do not start. CollectionKeeper is not a consumption planner or medical tool.')
    ],
    sources:[source('U.S. whisky standards — 27 CFR § 5.143','https://www.law.cornell.edu/cfr/text/27/5.143'),source('Scotch Whisky Association — Scotch categories','https://www.scotch-whisky.org.uk/discover-scotch/enjoying-scotch/scotch-whisky-categories/'),source('Scotch Whisky Association — maturation and storage FAQ','https://www.scotch-whisky.org.uk/discover-scotch/faqs'),alcoholSafety]
  },
  winekeeper: {
    module:'winekeeper',name:'WineKeeper',title:'Wine Tasting & Cellar Basics',home:'/WineKeeper',
    summary:'Understand wine labels, tasting vocabulary, cellar records, condition and estimated aging windows.',
    tasks:[
      profile,task('bottles','Catalog a wine','Record producer, region, varietal, style, vintage, bottle size, quantity, storage location and acquisition information as documented.','/Wines','Open wines'),
      task('storage','Document cellar and condition','Record location, storage conditions and inspection findings. A drinking-window estimate is not a requirement to open or consume a bottle.','/Wines','Review cellar'),
      task('tasting','Explore tasting history','Open WineKeeper or Session History to review existing notes and ratings. Keep observations distinct from producer descriptions and inventory data.','/SessionHistory?module=wine','Open wine history'),
      curator,report('winekeeper')
    ],
    topics:[
      topic('Wine labels and styles','A vintage identifies the harvest year when specified; non-vintage indicates no single vintage is claimed. A varietal names a grape variety; a region identifies geography. Red, white, rosé, sparkling and fortified are broad styles. Some labels emphasize place rather than grape, and a producer may release multiple wines in the same year.'),
      topic('Wine tasting vocabulary','Appearance describes visual color and clarity; aroma refers to perceived scents. Acidity is associated with tartness, tannin with a drying sensation, body with perceived weight, and sweetness with sweetness perception. Finish describes how long an impression remains. These are vocabulary for reading existing notes or describing actual observations; none requires consuming wine.'),
      topic('Cellar storage and aging','For long-term wine storage, WSET describes stable cool conditions around 10–15°C (50–59°F), limited light and vibration, and attention to natural-cork closures. Store cork-closed bottles appropriately and follow producer and closure guidance. Not all wines are suitable for long aging; vintage, storage history, condition and producer documentation matter.'),
      topic('Drinking windows and condition','WineKeeper can document or estimate a drinking window. This is an uncertain product-development estimate, not a date to drink. Record fill or ullage, leakage, cork or capsule condition, storage history and date separately. Do not treat an appraisal, date or AI estimate as a safety assessment.'),
      topic('Tasting journal, Curator and reports','Save existing observations and ratings as personal records; keep producer notes separately attributed. Use Curator to review missing vintages, locations or estimated windows, and inspect the report before making edits. Do not fill unknown values with guesses.'),
      topic('Alcohol and health','Alcohol use carries health risks. You do not need to drink to learn wine vocabulary or maintain a collection. If you do not drink, do not start; the app does not offer health or consumption targets.')
    ],
    sources:[source('Wine & Spirit Education Trust — Wine storage reference','https://www.wsetglobal.com/news-insights/insight-opinion/ideal-serving-temperatures-and-top-tips-for-wine-storage/'),source('Wine & Spirit Education Trust — Educational tasting terminology','https://www.wsetglobal.com/media/13156/wset_l2wines_sat_en_may2023_issue2.pdf'),alcoholSafety]
  }
};
export const BEGINNER_MODULES=Object.keys(BEGINNER_GUIDES);
export const beginnerRoute=module=>BEGINNER_GUIDES[module]?'/HelpCenter?beginner='+module:'/HelpCenter';
export function beginnerModules(enabled={}) {return BEGINNER_MODULES.filter(m=>enabled[m]===true);}
export function beginnerProgressKey(account,module) {
  const identity=account?.id||account?.email?.trim().toLowerCase();
  return identity&&BEGINNER_GUIDES[module]?'ck-beginner-v1:'+encodeURIComponent(identity)+':'+module:null;
}
export function readBeginnerProgress(storage,account,module){
  try { const key=beginnerProgressKey(account,module);if(!key)return {selected:false,completed:[]};
    const data=JSON.parse(storage.getItem(key)||'{}'), allowed=new Set(BEGINNER_GUIDES[module].tasks.map(t=>t.id));
    return {selected:data?.selected===true,completed:[...new Set((Array.isArray(data?.completed)?data.completed:[]).filter(id=>allowed.has(id)))]};
  } catch {return {selected:false,completed:[]};}
}
export function saveBeginnerProgress(storage,account,module,progress){
  try {const key=beginnerProgressKey(account,module);if(!key)return false;const allowed=new Set(BEGINNER_GUIDES[module].tasks.map(t=>t.id));
    storage.setItem(key,JSON.stringify({selected:progress.selected===true,completed:[...new Set((progress.completed||[]).filter(id=>allowed.has(id)))]}));return true;
  }catch{return false;}
}
const article=(id,title,module,summary,body,keywords,relatedArticles=[],sources=[])=>({id,title,module,category:'getting-started',summary,body,keywords,questions:keywords.map(k=>'how do i '+k),synonyms:keywords,relatedArticles,sources});
export const BEGINNER_ARTICLES=Object.values(BEGINNER_GUIDES).map(g=>article('beginner-'+g.module,g.title,g.module,g.summary,
  [...g.topics.map(t=>t.title+'\n'+t.text),'App checklist\n'+g.tasks.map((t,i)=>(i+1)+'. '+t.title+': '+t.description).join('\n')].join('\n\n'),
  [g.title.toLowerCase(),g.name.toLowerCase()+' beginner','beginner guide','getting started',...(g.module==='pipekeeper'?['new pipe smoker','pipe 101','tobacco storage','tobacco aging','glass jar']:g.module==='cigarkeeper'?['new cigar smoker','cigar 101','humidor temperature','humidity','cigar aging']:g.module==='winekeeper'?['wine tasting basics','wine cellar','wine vocabulary']:['whiskey basics','bourbon vs scotch','whisky vs whiskey','single malt'])],['reporting-center','curator-overview'],g.sources));
export const FEATURE_GUIDE_ARTICLES=[
  article('pipe-stopwatch','PipeKeeper: Stopwatch and session journal','pipekeeper','Record optional elapsed time, notes and inventory details.','Open PipeKeeper → Log Session. Start timer opens a large stopwatch. Pause freezes elapsed time, Resume continues, Reset clears, Minimize hides the popup while timing continues, and Done pauses and returns the duration to the form. The timer saves a local draft scoped to your account and module; if a draft is recovered, restore it only if it belongs to the current entry. Enter minutes manually instead or leave blank. Show journal tips is optional; it does not provide consumption targets. Select the actual pipe, optional bowl and blend, review date and quantity, and save only when ready. See Session History for past records.','stopwatch timer pause resume reset journal duration elapsed pipe session'.split(' '),['beginner-pipekeeper','log-smoking-session']),
  article('cigar-stopwatch','CigarKeeper: Stopwatch and session journal','cigarkeeper','Use one optional duration field and record existing observations.','Open CigarKeeper → Log Session, then Start timer. Pause, Resume, Reset, Minimize, and Done work as in PipeKeeper. There is a single duration field; historical actual duration takes precedence when present. Manual entry is optional. Unsaved timer drafts can be restored or discarded; storage is device-local. Save only after reviewing the selected cigar and optional inventory decrement. Cancel simply to explore. Session History shows existing records.','cigar stopwatch timer journal duration elapsed'.split(' '),['beginner-cigarkeeper','log-cigar-session']),
  article('collection-balancing','Balancing & Specialization: review and approve','pipekeeper','Compare your collection with a selectable goal and review changes before saving.','Open PipeKeeper → Insights → Pairings → Balancing & Specialization. Choose Balanced (a mixture of evidence, coverage and differentiation), Best Match (documented catalog fit), Most Blend Coverage (include more distinct catalog records without losing existing coverage), or Reduce Overlap (compare repeated rankings). Set the saved default in Profile or choose another goal for a review. Create suggestions, read the current and proposed designations, why, affected records, history and overall result. Compare alternatives and select individually or as a group. Review saved condition and residual-aroma observations where shown; the app cannot verify residue. Curator links to this same review rather than applying a collection-wide change from chat. Confirm and save only when you approve, then regenerate the review. Classification and modeled scores are distinct from use recommendations. See the Blend Coverage report for the complete register.','balancing specialization goal best match most blend coverage differentiation overlap redundancy hypothetical approval'.split(' '),['pipekeeper-ai-pairings','reporting-center','beginner-pipekeeper']),
  article('journal-record-integrity','Journal history, inventory receipts and evidence','hub','Understand recorded quantities, historical observations, estimates and missing data.','Session records are optional historical documentation. Use elapsed time, a rating, or condition notes only when known. For pipe logging, auto-adjust of opened stock uses recorded grams when you enter them or an estimate otherwise; never automatically retry an unverified adjustment. Pending or review-required receipts need inspection before correcting stock. Confirm reversal only when supported and review the saved record. Archived or excluded items may appear in history but are not automatically included in current catalog comparisons. Missing notes or durations do not prove that an event did not happen.','journal inventory receipts stock condition observations evidence history'.split(' '),['pipe-stopwatch','cigar-stopwatch','collection-balancing'])
];