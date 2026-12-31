/**
 * Help Knowledge Base — canonical source used by Search, AI Help, and Tutorials.
 * Every article has: id, title, module, category, summary, body, keywords, questions, synonyms, relatedArticles
 */

import {localizeBeginnerArticle} from './localizedBeginnerGuide';
import { BEGINNER_ARTICLES,FEATURE_GUIDE_ARTICLES } from './beginnerGuides';
import { COLLECTION_INTELLIGENCE_ARTICLES } from './collectionIntelligenceArticles.jsx';

export const HELP_ARTICLES = [
  // ─── HUB ────────────────────────────────────────────────────────────────────
  {
    id: 'hub-overview',
    title: 'Hub Overview',
    module: 'hub',
    category: 'getting-started',
    summary: 'The Hub is your central dashboard where all collection modules connect.',
    body: 'The Hub is your home screen and shows an overview of all your active modules (PipeKeeper, WhiskeyKeeper, CigarKeeper, WineKeeper), recent activity, cross-module insights, and Tonight\'s Session recommendations. Each active module displays a card with quick stats and launch buttons. Use Quick Access (the ⚡ lightning bolt button in the top header) to quickly add a pipe, blend, bottle, cigar or wine without navigating away. The Curator AI is accessible from the top navigation and provides proactive insights on the Hub. Modules can be enabled or disabled from your Profile settings, and each module is subscribed separately (single module, a 3- or 4-module bundle, or Founders). The Want List and Shopping List are accessible from the navigation for tracking items you want to acquire, and Reports exports every module as PDF or Excel/CSV.',
    keywords: ['hub', 'dashboard', 'home', 'overview', 'modules', 'collection', 'start', 'main screen', 'quick access', 'quick launch', 'want list', 'shopping list'],
    questions: [
      'what is the hub',
      'how do i get started',
      'what does the home screen show',
      'where do i begin',
      'what is the main page',
      'how do i add items quickly',
      'how do i enable a module',
    ],
    synonyms: ['home', 'main page', 'dashboard', 'landing page'],
    relatedArticles: ['curator-overview', 'tonights-session', 'collection-insights', 'want-list'],
  },
  {
    id: 'collection-insights',
    title: 'Collection Insights',
    module: 'hub',
    category: 'features',
    summary: 'Collection Insights shows analytics and highlights across your entire collection.',
    body: 'Collection Insights aggregates data from all your active modules to give you a unified view of your collecting habits. See total item counts, collection value, recent activity, favourite items, and trends. The intelligence panel highlights milestones such as newest acquisition, most-used pipe, and top-rated whiskey. Insights update automatically as you add or edit items.',
    keywords: ['insights', 'analytics', 'statistics', 'value', 'totals', 'trends', 'highlights', 'intelligence'],
    questions: [
      'how do i see collection insights',
      'where are my analytics',
      'how do i see my collection value',
      'what are collection highlights',
      'how do i view stats',
    ],
    synonyms: ['analytics', 'stats', 'collection summary', 'collection highlights'],
    relatedArticles: ['hub-overview', 'curator-overview'],
  },

  // ─── CURATOR ────────────────────────────────────────────────────────────────
  {
    id: 'curator-overview',
    title: 'Using the Curator',
    module: 'curator',
    category: 'getting-started',
    summary: 'The Curator is an AI advisor that gives you personalised advice about your collection.',
    body: "Open Curator from the top navigation. Ask about collection records, documented classifications, possible overlap, missing information, recorded condition, or valuation evidence. Curator can summarize active modules, identify missing facts, generate reports, and propose record edits for review. Do not assume a modeled score or AI estimate is verified. For pipe specializations, use Insights \u2192 Pairings \u2192 Balancing & Specialization to choose a goal, review hypotheticals and approve changes. Where an action card is offered, examine expected and proposed values before confirming. The beginner guides explain each module.",
    keywords: ['curator', 'ai', 'advisor', 'chat', 'intelligence', 'recommendations', 'proactive', 'ask', 'insights', 'expert actions', 'plan session'],
    questions: [
      'how do i use the curator',
      'what is the curator',
      'how do i chat with the ai',
      'how do i get ai recommendations',
      'how do i ask the curator a question',
      'what can the curator do',
      'how do i use ai help',
      'curator not working',
      'how do i get collection advice',
      'what are expert actions',
      'how do i run a curator action',
      'how do i plan a session',
    ],
    synonyms: ['ai advisor', 'collection curator', 'curator ai', 'ai chat', 'ai assistant', 'intelligent advisor'],
    relatedArticles: ["collection-balancing", "reporting-center", "beginner-pipekeeper", "beginner-cigarkeeper"],
  },
  {
    id: 'curator-expert-actions',
    title: 'Curator Expert Actions',
    module: 'curator',
    category: 'features',
    summary: 'Run specialized AI-powered analytical workflows on your collection.',
    body: "Expert Actions provide structured collection analysis. Open Curator and choose a workflow. Review missing measurements, categorization, collection coverage and record evidence. A model result is not verified until you check the relevant record or source. For pipe specialization, Balancing & Specialization is the collection-wide workflow: choose a goal, compare before and after, then approve selected or individual changes. Do not interpret confidence as a probability of safe or better use.",
    keywords: ['expert actions', 'curator actions', 'optimization', 'recommendations', 'analytical', 'workflow', 'batch actions', 'plan session', 'confidence'],
    questions: [
      'what are expert actions',
      'how do i run a curator action',
      'how do i optimize my collection',
      'how do i get specialization recommendations',
      'how do i use curator workflows',
      'what does confidence mean on a recommendation',
      'how do i apply a recommendation',
    ],
    synonyms: ['curator workflows', 'analytical actions', 'recommendation engine', 'batch processing'],
    relatedArticles: ["collection-balancing", "curator-overview", "reporting-center"],
  },
  {
    id: 'session-builder',
    title: 'Session Builder (Plan Session)',
    module: 'curator',
    category: 'features',
    summary: 'Create curated session experiences combining pipes and tobacco, with whiskey when WhiskeyKeeper is active.',
    body: 'Plan Session is a Curator Expert Action that generates exactly 3 distinct curated session recommendations from your real collection. Each session pairs a specific pipe with a tobacco blend. If WhiskeyKeeper is active and you have bottles in your collection, a whiskey bottle is also included in the pairing. The 3 sessions cover distinct intents: Mood / Relaxed Evening, Rotation / Underused Item Recovery, and Discovery / Something Different. Each recommendation card shows the pipe name, blend name, whiskey bottle (if applicable), an explanation of why the combination works, and a confidence score (70–95%). Click "Try This" to accept a session recommendation or "Skip" to dismiss it. You can also click "Ask Curator" to chat about a specific recommendation.',
    keywords: ['session', 'session builder', 'plan session', 'pairing', 'experience', 'pipe tobacco whiskey', 'mood', 'routine', 'confidence', 'try this'],
    questions: [
      'how do i use session builder',
      'how do i plan a session',
      'how do i create a session',
      'what is plan session',
      'how do i save a session',
      'what is a session recommendation',
      'why does plan session show whiskey',
      'why is whiskey not showing in plan session',
      'what does confidence mean in session',
    ],
    synonyms: ['session planner', 'experience builder', 'curated session', 'plan session'],
    relatedArticles: ['tonights-session', 'curator-expert-actions', 'curator-overview'],
  },
  {
    id: 'curator-pairing-recommendations',
    title: 'AI Pairing Recommendations',
    module: 'curator',
    category: 'features',
    summary: 'Generate AI-powered pairing recommendations across all your collections.',
    body: 'The Curator provides pairing recommendations that suggest the best combinations of pipes with tobacco blends, and whiskey bottles with sessions. Use the Pairing Recommendation expert action to generate fresh pairings based on your current collection. Recommendations consider blend type, pipe shape, bowl size, tobacco strength, whiskey region and type, and your personal history. Apply recommended pairings directly or use them for inspiration.',
    keywords: ['pairing', 'recommendation', 'ai pairing', 'match', 'combination', 'curator'],
    questions: [
      'how do i get pairing recommendations',
      'how do i use curator pairings',
      'how do pipes pair with tobacco',
      'how do whiskeys pair with sessions',
    ],
    synonyms: ['pairing engine', 'ai recommendations', 'combination suggestions'],
    relatedArticles: ['curator-expert-actions', 'session-builder', 'pipekeeper-ai-pairings'],
  },

  // ─── TONIGHT'S SESSION ──────────────────────────────────────────────────────
  {
    id: 'tonights-session',
    title: "Tonight's Session",
    module: 'hub',
    category: 'features',
    summary: "Tonight's Session gives you AI-powered pairing recommendations for your next smoking session.",
    body: "Tonight's Session is found on the Hub. It analyses your pipes, tobacco blends, and whiskey bottles to suggest the ideal combination for your next session. The AI considers your smoking history, current inventory, and preferences. You can accept a suggested session, ask for alternatives, or customise the pairing yourself. Completing a session automatically logs it in your smoking history. Sessions are powered by the Curator's Session Builder expert action.",
    keywords: ['tonight', 'session', 'pairing', 'recommendation', 'evening', 'smoke', 'combination', 'pipe tobacco whiskey'],
    questions: [
      'how do i use tonights session',
      'what is tonights session',
      'how do i get session recommendations',
      'how do i plan a smoking session',
      'how do i pair pipe and tobacco',
      'how do i get pairing suggestions',
    ],
    synonyms: ["tonight's session", 'session planner', 'evening pairing', 'session engine'],
    relatedArticles: ['session-builder', 'curator-expert-actions', 'pipekeeper-ai-pairings', 'log-smoking-session'],
  },

  // ─── PIPEKEEPER ─────────────────────────────────────────────────────────────
  {
    id: 'pipekeeper-overview',
    title: 'PipeKeeper Overview',
    module: 'pipekeeper',
    category: 'getting-started',
    summary: 'PipeKeeper helps you manage your pipe collection, tobacco cellar, and smoking history.',
    body: 'PipeKeeper has three main sections: Pipes, Tobacco, and Insights. In Pipes, you track each pipe you own with maker, shape, material, condition, measurements, photos, and value. In Tobacco, you manage your cellar of blends with type, strength, inventory, and cellar/aging data. The Insights page shows your smoking trends, favourite combinations, collection value, and AI pairings.',
    keywords: ['pipekeeper', 'pipes', 'tobacco', 'cellar', 'collection', 'overview', 'getting started'],
    questions: [
      'what is pipekeeper',
      'how do i use pipekeeper',
      'how do i start pipekeeper',
      'what can i track in pipekeeper',
    ],
    synonyms: ['pipe module', 'pipe tracker', 'pipe collection manager'],
    relatedArticles: ['add-pipe', 'log-smoking-session', 'pipekeeper-ai-pairings'],
  },
  {
    id: 'add-pipe',
    title: 'Adding a Pipe',
    module: 'pipekeeper',
    category: 'how-to',
    summary: 'Add a new pipe to your collection using the unified Add flow.',
    body: 'To add a pipe, click "Add Pipe" from the PipeKeeper page, use Quick Access (⚡ lightning bolt in the header), or tap + on any pipe list. The add pipe form is divided into labelled sections. AI Search (new pipes only) — search by maker or model name to auto-fill details. Photo Identifier — upload a photo for AI-assisted identification. Pipe Photos — upload up to 5 photos. Stamping Photos — capture any markings on the pipe. Basic Info — name (required), maker, country of origin, year made, purchase date, stamping, condition. Pipe Geometry — shape, bowl style, shank shape, bend, size class. Physical Characteristics — bowl material, stem material, finish, chamber volume, filter type, and measurements (length, weight, bowl dimensions). Use the metric/imperial toggle to enter measurements in your preferred unit — they are always stored in metric. Value & Notes — purchase price, estimated value, usage characteristics, notes, favourite flag, and the Collectible Only toggle (excludes the pipe from AI matching while keeping it in your collection). Interchangeable Bowls — enable this section for system pipes like Falcon or Gabotherm. Click Save Pipe at the bottom.',
    keywords: ['add pipe', 'new pipe', 'create pipe', 'pipe entry', 'how to add', 'record pipe', 'quick access', 'photo identifier', 'measurements', 'collectible only', 'interchangeable bowls'],
    questions: [
      'how do i add a pipe',
      'how do i record a new pipe',
      'how do i enter a pipe',
      'how do i create a pipe record',
      'where do i add pipes',
      'how do i add pipe measurements',
      'how do i switch to imperial for pipe dimensions',
    ],
    synonyms: ['new pipe', 'create pipe', 'log pipe'],
    relatedArticles: ['pipekeeper-overview', 'log-smoking-session', 'break-in-schedule', 'pipe-detail-features'],
  },
  {
    id: 'log-smoking-session',
    title: 'Logging a Smoking Session',
    module: 'pipekeeper',
    category: 'how-to',
    summary: "Record historical pipe sessions, elapsed duration and optional condition observations.",
    body: "Open PipeKeeper \u2192 Log Session, or use Record Session from the Hub. Start timer opens a large stopwatch. Pause, Resume, Reset, Minimize, or Done. Enter minutes manually or leave blank. Select the pipe, bowl variant when relevant, blend, date and bowl count. Record optional quantity in grams, rating, condition, residual aroma and notes. Review automatic opened-stock adjustment and save only when ready. Open Session History for past records.",
    keywords: ['log session', 'smoking session', 'record session', 'session log', 'bowl', 'smoke', 'history', 'log smoke'],
    questions: [
      'how do i log a smoking session',
      'how do i record a session',
      'how do i add to my smoking history',
      'how do i track my smoking',
      'where is the session log',
      'how do i log a bowl',
    ],
    synonyms: ['smoking log', 'session record', 'pipe session', 'bowl log'],
    relatedArticles: ["pipe-stopwatch", "beginner-pipekeeper", "journal-record-integrity"],
  },
  {
    id: 'pipekeeper-ai-pairings',
    title: 'AI Pipe & Tobacco Pairings',
    module: 'pipekeeper',
    category: 'features',
    summary: "Compare catalog relationships and evidence across pipes and blends.",
    body: "Open PipeKeeper \u2192 Insights \u2192 Pairings. Basic shows the top three; Advanced shows more detail. Scores are modeled comparisons using recorded pipe and blend data, specialization and explicit preferences. Evidence confidence reflects completeness, not certainty or a health/safety measure. Open Balancing & Specialization to choose a collection-wide goal, compare before and after, and approve selected classifications. Reports \u2192 Blend Coverage lists every assessed blend, overlap, missing evidence and alternatives.",
    keywords: ['pairings', 'ai pairings', 'pairing recommendations', 'match', 'tobacco pipe match', 'specialization'],
    questions: [
      'how do ai pairings work',
      'how do i generate pairings',
      'how do i match pipes to tobacco',
      'pairings are outdated',
      'how do i regenerate pairings',
    ],
    synonyms: ['pipe tobacco pairing', 'ai recommendations', 'pairing matrix'],
    relatedArticles: ["collection-balancing", "beginner-pipekeeper", "reporting-center"],
  },
  {
    id: 'break-in-schedule',
    title: 'Break-In Schedule',
    module: 'pipekeeper',
    category: 'features',
    summary: 'Track and manage the break-in process for new pipes.',
    body: 'New briar pipes benefit from a break-in period where you smoke partial bowls to gradually build a cake. Open a pipe\'s detail page in PipeKeeper, then open the "Pipe Functions & Details" section (click to expand it). Go to the Condition tab and find the Break-In Schedule section. The AI generates a recommended schedule based on the pipe\'s material and bowl size. Each bowl you smoke as part of the break-in can be logged and marked off. The schedule tracks your progress automatically and can be regenerated if you update the pipe\'s details.',
    keywords: ['break in', 'break-in', 'new pipe', 'cake', 'schedule', 'briar', 'season', 'condition tab'],
    questions: [
      'how do i break in a new pipe',
      'what is a break-in schedule',
      'how do i season a pipe',
      'how do i build a cake',
      'where is the break in schedule',
    ],
    synonyms: ['seasoning', 'cake building', 'pipe break-in'],
    relatedArticles: ['add-pipe', 'pipekeeper-overview', 'pipe-detail-features'],
  },

  // ─── WHISKEYKEEPER ──────────────────────────────────────────────────────────
  {
    id: 'whiskeykeeper-overview',
    title: 'WhiskeyKeeper Overview',
    module: 'whiskeykeeper',
    category: 'getting-started',
    summary: 'WhiskeyKeeper helps you build, manage, and track your whiskey bottle collection.',
    body: 'WhiskeyKeeper has three views: List, Gallery, and Collector. Add bottles, track inventory (sealed, open, reserve), record purchase prices, retail prices, aftermarket prices, and collector values. Log tasting notes for each bottle. The Insights tab shows analytics including bottle type distribution, country of origin, collection value, and tasting trends.',
    keywords: ['whiskeykeeper', 'whiskey', 'bottles', 'collection', 'overview', 'getting started'],
    questions: [
      'what is whiskeykeeper',
      'how do i use whiskeykeeper',
      'how do i start whiskeykeeper',
      'what can i do in whiskeykeeper',
    ],
    synonyms: ['whiskey module', 'bottle tracker', 'whiskey collection manager'],
    relatedArticles: ['add-bottle', 'log-tasting', 'whiskey-inventory'],
  },
  {
    id: 'add-bottle',
    title: 'Adding a Whiskey Bottle',
    module: 'whiskeykeeper',
    category: 'how-to',
    summary: 'Add a new whiskey bottle to your collection using the unified Add flow.',
    body: 'To add a bottle, click "Add Bottle" from WhiskeyKeeper, use Quick Access (lightning bolt in the header), or tap the + button. All paths open the unified Add Flow wizard. Step 1 — Choose type (Bottle). Step 2 — Use the search to find the bottle in the library (type distillery or whiskey name) to auto-fill details. If not found, select "Add Manually". Step 3 — Fill in name, type (Scotch, Bourbon, etc.), region, ABV, age statement, and pricing. Step 4 — Add optional details. Step 5 — Set the initial inventory: how many units you own, which are sealed vs open. Step 6 — Add photos. Click Save. You can edit any field later from the bottle detail page.',
    keywords: ['add bottle', 'new bottle', 'create bottle', 'quick search', 'bottle entry', 'record bottle', 'whiskey entry', 'add flow'],
    questions: [
      'how do i add a bottle',
      'how do i add a whiskey',
      'how do i record a new bottle',
      'how do i enter a bottle',
      'how do i use quick search for bottles',
      'bottle not found in library',
      'how do i use the add bottle wizard',
    ],
    synonyms: ['new bottle', 'log bottle', 'add whiskey'],
    relatedArticles: ['whiskeykeeper-overview', 'log-tasting', 'whiskey-pricing'],
  },
  {
    id: 'log-tasting',
    title: 'Logging a Tasting',
    module: 'whiskeykeeper',
    category: 'how-to',
    summary: 'Record tasting notes and ratings for your whiskey bottles.',
    body: 'Open a bottle\'s detail page and click "Log Tasting". Select the date of the tasting, the serving method (neat, rocks, water, cocktail), and write your tasting notes. Give the bottle a rating from 1 to 5. You can add descriptive flavour tags (e.g. vanilla, peat, sherry). Tastings are saved in the bottle\'s history and contribute to your Insights analytics. To view all tastings, go to the Tastings page in WhiskeyKeeper.',
    keywords: ['log tasting', 'tasting notes', 'rating', 'review', 'note', 'taste', 'score', 'flavour'],
    questions: [
      'how do i log a tasting',
      'how do i record tasting notes',
      'how do i rate a whiskey',
      'how do i add tasting notes',
      'where do i write notes about a whiskey',
      'how do i review a bottle',
    ],
    synonyms: ['tasting log', 'whiskey notes', 'tasting record', 'bottle review'],
    relatedArticles: ['whiskeykeeper-overview', 'add-bottle', 'whiskey-inventory'],
  },
  {
    id: 'whiskey-inventory',
    title: 'Managing Whiskey Inventory',
    module: 'whiskeykeeper',
    category: 'how-to',
    summary: 'Track multiple units per bottle including sealed, open, and reserve statuses.',
    body: 'For each bottle you can track multiple inventory units. Each unit has a status: Sealed (unopened), Drinking (open for consumption), or Reserve. Open bottles also track fill level (Full, High, Medium, Low, Almost Empty). To manage inventory, open a bottle\'s detail page and click "Manage Inventory". Add units as you acquire more of the same bottle. Update fill levels as you consume a bottle. The collection value is calculated from your inventory units.',
    keywords: ['inventory', 'units', 'sealed', 'open', 'reserve', 'fill level', 'quantities', 'stock'],
    questions: [
      'how do i track multiple bottles',
      'how do i manage inventory',
      'what is sealed vs open',
      'how do i update fill level',
      'how do i track how many bottles i have',
    ],
    synonyms: ['bottle inventory', 'stock tracking', 'bottle units'],
    relatedArticles: ['add-bottle', 'whiskey-pricing', 'whiskeykeeper-overview'],
  },
  {
    id: 'whiskey-pricing',
    title: 'Whiskey Pricing & Valuation',
    module: 'whiskeykeeper',
    category: 'features',
    summary: 'Track retail, aftermarket, and collector values for your whiskey bottles.',
    body: 'WhiskeyKeeper tracks three price types per bottle. Retail Price: the standard MSRP or shop price. Aftermarket Price: what the bottle sells for at auction or on the secondary market. Collector Value: the estimated value for sealed collector bottles. Your total collection value is calculated from these prices multiplied by your inventory units. You can use AI Value Lookup to get an AI estimate of current market prices. Use the Optimize Whiskey Collection expert action for valuation recommendations.',
    keywords: ['price', 'value', 'valuation', 'retail', 'aftermarket', 'collector', 'worth', 'market price'],
    questions: [
      'how do i track bottle value',
      'what is the difference between retail and aftermarket price',
      'how do i value my whiskey collection',
      'how do i get an ai price estimate',
    ],
    synonyms: ['bottle value', 'collection value', 'pricing', 'market value'],
    relatedArticles: ['add-bottle', 'whiskey-inventory', 'whiskeykeeper-overview', 'whiskey-optimization'],
  },
  {
    id: 'whiskey-optimization',
    title: 'Optimize Whiskey Collection',
    module: 'whiskeykeeper',
    category: 'features',
    summary: 'Use Curator Expert Actions to analyze and improve your whiskey collection.',
    body: 'The Optimize Whiskey Collection expert action analyzes your bottles for gaps, redundancies, untasted items, and diversification opportunities. Run this action to get recommendations for balancing your collection by type and origin, identifying bottles to taste, and suggesting acquisition targets. Apply recommended metadata updates with one click to enrich bottle records.',
    keywords: ['optimization', 'whiskey', 'collection', 'expert action', 'recommendations', 'balance', 'gaps'],
    questions: [
      'how do i optimize my whiskey collection',
      'how do i find gaps in my collection',
      'how do i improve my whiskey collection',
    ],
    synonyms: ['collection optimization', 'whiskey analysis'],
    relatedArticles: ['whiskeykeeper-overview', 'curator-expert-actions', 'whiskey-pricing'],
  },

  // ─── CIGARKEEPER ────────────────────────────────────────────────────────────
  {
    id: 'cigarkeeper-overview',
    title: 'CigarKeeper Overview',
    module: 'cigarkeeper',
    category: 'getting-started',
    summary: 'CigarKeeper helps you manage your cigar collection, humidors, and smoking sessions.',
    body: 'CigarKeeper has four main sections: Cigars, Sessions, Humidors, and Insights. In Cigars, you track every cigar you own with brand, line, vitola, wrapper, binder, filler, strength, body, quantity, and storage location. In Humidors, you manage your humidor inventory and receive maintenance alerts for humidity checks and humidity aid replacement. In Sessions, you log every cigar you smoke — including cigars outside your collection — with tasting notes, burn and draw quality, pairing details, and an enjoyment rating. The Insights tab shows analytics including your most-smoked brands, vitola breakdown, session frequency, and collection value.',
    keywords: ['cigarkeeper', 'cigar', 'humidor', 'collection', 'overview', 'getting started', 'module'],
    questions: [
      'what is cigarkeeper',
      'how do i use cigarkeeper',
      'how do i start cigarkeeper',
      'what can i track in cigarkeeper',
      'how do i enable cigarkeeper',
    ],
    synonyms: ['cigar module', 'cigar tracker', 'cigar collection manager'],
    relatedArticles: ['add-cigar', 'log-cigar-session', 'cigar-humidor', 'cigar-insights'],
  },
  {
    id: 'add-cigar',
    title: 'Adding a Cigar',
    module: 'cigarkeeper',
    category: 'how-to',
    summary: 'Add a new cigar to your collection with brand, vitola, wrapper, and inventory details.',
    body: 'To add a cigar, click "Add Cigar" from the CigarKeeper page or use Quick Access (⚡ lightning bolt in the header). You can search by brand or name to auto-fill details, or enter them manually. Key fields include: Brand, Line (e.g. Oliva Serie V), Vitola (size/shape like Robusto or Toro), Wrapper origin or descriptor, Binder, Filler, Body (mild through full), Strength, Country of Origin, and Flavor Notes. Set your Quantity and Unit Type (single, 5-pack, box, bundle, partial). Assign the cigar to a Humidor from the storage section. Optionally add purchase price, estimated value, photos, a personal rating, and notes. Toggle Favorite to mark a preferred cigar. Click Save.',
    keywords: ['add cigar', 'new cigar', 'create cigar', 'cigar entry', 'record cigar', 'vitola', 'wrapper', 'brand', 'quantity'],
    questions: [
      'how do i add a cigar',
      'how do i record a new cigar',
      'how do i enter a cigar',
      'how do i create a cigar record',
      'where do i add cigars',
    ],
    synonyms: ['new cigar', 'create cigar', 'log cigar', 'add to collection'],
    relatedArticles: ['cigarkeeper-overview', 'log-cigar-session', 'cigar-humidor'],
  },
  {
    id: 'log-cigar-session',
    title: 'Logging a Cigar Session',
    module: 'cigarkeeper',
    category: 'how-to',
    summary: "Record cigar history with one optional duration field.",
    body: "Open CigarKeeper \u2192 Log Session. Start timer opens the stopwatch; pause, resume, reset, minimize or tap Done. The same duration field accepts manual time. Select the cigar from Collection or Out of Collection, confirm date, review inventory decrement if offered, and enter optional construction, condition, burn or draw observations and rating. Save only when ready; cancel to explore without changing records. View Session History for recorded entries.",
    keywords: ['log session', 'cigar session', 'record session', 'smoking log', 'tasting notes', 'burn quality', 'draw quality', 'enjoyment', 'out of collection'],
    questions: [
      'how do i log a cigar session',
      'how do i record a session',
      'how do i log a cigar i smoked outside my collection',
      'how do i add tasting notes for a cigar',
      'where is the cigar session log',
      'how do i rate a cigar',
    ],
    synonyms: ['cigar session log', 'session record', 'smoke log', 'cigar notes'],
    relatedArticles: ["cigar-stopwatch", "beginner-cigarkeeper", "cigar-humidor"],
  },
  {
    id: 'cigar-humidor',
    title: 'Managing Humidors',
    module: 'cigarkeeper',
    category: 'how-to',
    summary: 'Set up humidors, track maintenance, and receive alerts when checks are due.',
    body: 'From CigarKeeper, go to the Humidors tab and tap "Add Humidor". Give it a name, set the capacity (maximum cigar count), target humidity %, target temperature, and maintenance alert intervals — one for humidity checks and one for humidity aid replacement. Once set up, CigarKeeper tracks the time since your last maintenance event and shows alerts when a check is due or overdue. To log a maintenance event (humidity check, temperature check, aid refill, aid replacement, cleaning, or seasonal adjustment), open the humidor and tap "Log Maintenance". Recording a maintenance event resets the alert timer. Cigars can be assigned to a humidor from the cigar\'s add or edit form. The humidor detail page shows all assigned cigars and their quantity.',
    keywords: ['humidor', 'maintenance', 'humidity', 'alert', 'check', 'aid', 'replacement', 'capacity', 'temperature', 'cigar storage'],
    questions: [
      'how do i set up a humidor',
      'how do i add a humidor',
      'how do i track humidor maintenance',
      'how do i log a humidity check',
      'what is a humidor alert',
      'how do i assign a cigar to a humidor',
      'how do i reset a maintenance alert',
    ],
    synonyms: ['humidor setup', 'humidity tracking', 'humidor management', 'cigar storage'],
    relatedArticles: ['cigarkeeper-overview', 'add-cigar', 'log-cigar-session'],
  },
  {
    id: 'cigar-insights',
    title: 'CigarKeeper Insights & Analytics',
    module: 'cigarkeeper',
    category: 'features',
    summary: 'View session analytics, brand breakdowns, collection value, and AI-powered recommendations.',
    body: "CigarKeeper Insights summarizes inventory, recorded classifications, vitolas, condition, storage readings, valuations and historical notes. Use the Session History calendar for individual entries and the Reporting Center for a detailed catalog report. Missing readings and dates are unknown, not proof of a condition or non-use.",
    keywords: ['cigar insights', 'analytics', 'session analytics', 'brand breakdown', 'vitola', 'collection value', 'recommendations', 'statistics'],
    questions: [
      'how do i see cigar insights',
      'where are my cigar analytics',
      'how do i view cigar statistics',
      'how do i see my most smoked cigars',
      'how do i see cigar collection value',
    ],
    synonyms: ['cigar analytics', 'cigar stats', 'session stats', 'cigar dashboard'],
    relatedArticles: ["beginner-cigarkeeper", "cigar-stopwatch", "reporting-center"],
  },

  // ─── PIPE CLUB ───────────────────────────────────────────────────────────────
  {
    id: 'pipe-club-overview',
    title: 'Pipe Club',
    module: 'pipekeeper',
    category: 'getting-started',
    summary: 'Find the best pipe from what you brought for any club tobacco — even blends you don\'t own.',
    body: 'Pipe Club is a session-based feature for pipe club meetings and gatherings. When someone brings a tobacco you may not own, open Pipe Club from the main navigation and tap Start Session. The wizard walks you through five steps: (1) Session — enter the date, club name, and location. (2) Pipes — multi-select the pipes you physically brought with you; for system pipes with interchangeable bowls, choose the specific bowl you have on hand. (3) Blend — identify the club tobacco from your collection, your wishlist, or enter a new/unowned blend using Quick Lookup or AI identification. (4) Recommendation — the canonical pairing engine scores only the pipes you brought and shows the best match with a confidence tier and explanation. (5) Log — record which pipe you actually used, rate the tobacco and the pairing, note whether you\'d smoke it again, and optionally add the blend to your wishlist or mark it Not For Me. Sessions are saved to your history and appear in the Session History calendar.',
    keywords: ['pipe club', 'club session', 'meeting', 'gathering', 'session wizard', 'present pipes', 'club blend', 'recommendation', 'quick lookup', 'identify blend', 'bowl variant', 'disposition', 'wishlist', 'not for me'],
    questions: [
      'what is pipe club',
      'how do i use pipe club',
      'how do i start a pipe club session',
      'how do i find the best pipe for a club tobacco',
      'what is a pipe club session',
      'how do i use pipe club at a meeting',
      'how do i score pipes i brought',
    ],
    synonyms: ['club meeting', 'pipe meeting', 'club session', 'group smoke', 'session wizard'],
    relatedArticles: ['pipe-club-blend-entry', 'pipe-club-recommendation', 'pipe-club-logging', 'pipekeeper-ai-pairings'],
  },
  {
    id: 'pipe-club-blend-entry',
    title: 'Identifying a Club Blend',
    module: 'pipekeeper',
    category: 'how-to',
    summary: 'Select the club tobacco from your collection, wishlist, or enter a new blend with AI-assisted metadata.',
    body: 'On the Blend step of a Pipe Club session, choose from three sources: My Collection — search and select a blend you already own. Wishlist — select a blend from your Want List. New / Not Owned — enter a blend you don\'t own. For new blends, use Quick Lookup to search the entire global tobacco database (all blends known to the system, not just yours) and auto-fill metadata by selecting a match. If Quick Lookup doesn\'t find it, enter the manufacturer and blend name, then tap Identify Blend (AI) to auto-fill blend type, family, aromatic status, intensity, tobacco components, cut, strength, casing, and topping. The AI returns null for fields it can\'t confidently determine — fill those in manually. Accurate metadata ensures the pairing engine produces a reliable recommendation.',
    keywords: ['club blend', 'blend entry', 'quick lookup', 'identify blend', 'ai identify', 'new blend', 'unowned blend', 'wishlist blend', 'blend metadata', 'blend type', 'aromatic', 'cut', 'strength'],
    questions: [
      'how do i identify the club blend',
      'how do i enter a new blend in pipe club',
      'what is quick lookup',
      'how do i use quick lookup',
      'how do i identify a blend with ai',
      'what does identify blend do',
      'how do i select a blend from my collection',
      'how do i select a wishlist blend',
    ],
    synonyms: ['blend selection', 'blend lookup', 'blend identification', 'tobacco entry'],
    relatedArticles: ['pipe-club-overview', 'pipe-club-recommendation'],
  },
  {
    id: 'pipe-club-recommendation',
    title: 'Pipe Club Recommendation',
    module: 'pipekeeper',
    category: 'features',
    summary: 'The canonical pairing engine scores only the pipes you brought and recommends the best match for the club blend.',
    body: 'After selecting your present pipes and identifying the club blend, the Recommendation step shows the best-matched pipe from the ones you have with you. The engine uses the same multi-dimensional scoring as the full Pairing Matrix — pipe specialization, chamber geometry, tobacco cut, blend composition, aromatic compatibility, bowl material, and smoking character — but narrowed to only the pipes you selected as present. For system pipes where you chose a specific bowl, the engine scores that bowl\'s geometry and material. The recommendation includes a confidence tier (High, Medium, or Low) and a plain-language explanation of why the pairing works. A runner-up alternative pipe is also shown when available.',
    keywords: ['recommendation', 'pairing', 'canonical engine', 'scoring', 'best pipe', 'confidence', 'alternative', 'present pipes', 'bowl variant scoring'],
    questions: [
      'how does the pipe club recommendation work',
      'how does pipe club score pipes',
      'what does the confidence tier mean',
      'why is a different pipe recommended',
      'what is the alternative pipe',
      'does pipe club use the full pairing matrix',
    ],
    synonyms: ['pairing recommendation', 'best pipe match', 'club recommendation'],
    relatedArticles: ['pipe-club-overview', 'pipe-club-blend-entry', 'pipekeeper-ai-pairings'],
  },
  {
    id: 'pipe-club-logging',
    title: 'Logging a Pipe Club Session',
    module: 'pipekeeper',
    category: 'how-to',
    summary: 'Record which pipe you actually used, rate the tobacco and pairing, and set a disposition for unowned blends.',
    body: 'After the session, the Log step lets you capture the real-world outcome. Select which pipe you actually smoked — this may differ from the recommendation if you chose to use a different pipe. Rate the overall tobacco (1–5 stars) and the pipe + tobacco pairing (1–5 stars). Indicate whether you would smoke this combination again (Yes, No, or Not sure). Add post-session notes about how it smoked. For blends not from your collection, choose a disposition: Add to Wishlist adds the blend to your Want List so you can acquire it later. Not For Me marks the blend to exclude it from future AI recommendations. The session is saved to your Pipe Club history and appears in the Session History calendar alongside your regular smoking logs.',
    keywords: ['log session', 'pipe club log', 'rating', 'pairing rating', 'would smoke again', 'post-session notes', 'disposition', 'wishlist', 'not for me', 'session history'],
    questions: [
      'how do i log a pipe club session',
      'how do i rate a club tobacco',
      'how do i add a club blend to my wishlist',
      'how do i mark a blend not for me',
      'where are my pipe club sessions saved',
      'how do i record which pipe i used',
    ],
    synonyms: ['session log', 'club session record', 'post-session', 'disposition'],
    relatedArticles: ['pipe-club-overview', 'pipe-club-recommendation', 'log-smoking-session', 'want-list'],
  },

  // ─── PIPE DETAIL ─────────────────────────────────────────────────────────────
  {
    id: 'pipe-detail-features',
    title: 'Pipe Detail Page',
    module: 'pipekeeper',
    category: 'features',
    summary: 'The pipe detail page gives a full snapshot and access to condition tracking, rotation, specialization, and maintenance tools.',
    body: 'Open any pipe from the PipeKeeper list to reach its detail page. The top "Pipe Snapshot" panel shows a large photo (or shape icon), key stats (shape, material, finish, value, size, length, weight, condition, and bowl dimensions if recorded), and your notes. Buttons at the top let you Find Similar (AI-powered recommendations from your collection), Share (generate a shareable card or link), Edit, and Delete. Below the snapshot is the collapsible "Pipe Functions & Details" section with five tabs: Condition — track the pipe\'s condition over time and manage the break-in schedule. Rotation — plan which blends to smoke and when. Specialization — assign the pipe to specific blend focus areas; use the AI recommendation button to get suggestions. Maintenance — log cleaning, restoration, repair, reaming, polishing, or stem work events with date, description, cost, and photos. Details — full record view of all stored fields (geometry, materials, measurements, value, and notes). Photos can be added or reordered inline directly from the snapshot panel without opening the edit form.',
    keywords: ['pipe detail', 'pipe snapshot', 'condition', 'rotation', 'specialization', 'maintenance', 'find similar', 'share pipe', 'pipe tabs', 'inline photo'],
    questions: [
      'what is on the pipe detail page',
      'how do i see all pipe details',
      'how do i track pipe condition',
      'how do i log pipe maintenance',
      'how do i plan pipe rotation',
      'how do i set pipe specialization',
      'how do i find similar pipes',
      'how do i share a pipe',
    ],
    synonyms: ['pipe record', 'pipe view', 'pipe profile'],
    relatedArticles: ['add-pipe', 'break-in-schedule', 'pipekeeper-ai-pairings'],
  },
  {
    id: 'pipe-measurements',
    title: 'Pipe Measurements & Imperial/Metric Toggle',
    module: 'pipekeeper',
    category: 'how-to',
    summary: 'Enter and display pipe dimensions in either metric or imperial units.',
    body: 'PipeKeeper stores all pipe measurements in metric (millimetres and grams) internally, but you can enter and view them in imperial (inches and ounces) using the toggle in the Physical Characteristics section of the pipe form. Click the "Show Imperial" / "Show Metric" button to switch. Values are converted automatically on entry and display. Measurable fields include: Length (overall), Weight, Bowl Height, Bowl Width, Bowl Diameter (internal chamber), and Bowl Depth. Your measurement preference is saved in your profile and applied consistently across add and edit forms. Measurements are displayed on the pipe detail snapshot panel and in the Details tab.',
    keywords: ['measurements', 'imperial', 'metric', 'dimensions', 'length', 'weight', 'bowl', 'millimeters', 'inches', 'toggle'],
    questions: [
      'how do i enter measurements in inches',
      'how do i switch to imperial',
      'how do i enter pipe dimensions',
      'what measurements can i track',
      'how do i set metric or imperial',
    ],
    synonyms: ['pipe dimensions', 'imperial metric', 'unit toggle', 'measurement preference'],
    relatedArticles: ['add-pipe', 'pipe-detail-features'],
  },
  {
    id: 'interchangeable-bowls',
    title: 'Interchangeable Bowls',
    module: 'pipekeeper',
    category: 'features',
    summary: 'Track multiple interchangeable bowls for system pipes like Falcon or Gabotherm.',
    body: 'Some pipes (such as Falcon, Gabotherm, Yello-Bole, and Viking) use a shared stem with multiple interchangeable bowls. When adding or editing a pipe, enable the "Has Interchangeable Bowls" toggle in the Interchangeable Bowls section. You can then add each bowl variant with its own name, material, shape, and notes. When logging a smoking session with a system pipe, you can select which bowl variant was used. This lets you track bowl-level usage history separately.',
    keywords: ['interchangeable bowls', 'falcon', 'gabotherm', 'system pipe', 'bowl variants', 'multiple bowls'],
    questions: [
      'how do i track multiple bowls',
      'how do i add interchangeable bowls',
      'what is a system pipe',
      'how do i use falcon pipe bowls',
      'how do i log which bowl i used',
    ],
    synonyms: ['bowl system', 'falcon bowls', 'system pipe bowls'],
    relatedArticles: ['add-pipe', 'log-smoking-session'],
  },

  // ─── WANT LIST & SHOPPING LIST ───────────────────────────────────────────────
  {
    id: 'want-list',
    title: 'Want List',
    module: 'hub',
    category: 'features',
    summary: 'Track pipes, tobacco blends, and whiskey bottles you want to try, buy, or restock.',
    body: 'The Want List lets you track items across four categories: Wish List (items you want to own), Shopping (ready to buy or restock), Tried (items you\'ve tried but don\'t own), and Not for Me (items to avoid). Access it from the main navigation. The Want List only shows item types for your active modules — for example, whiskey bottles are hidden if WhiskeyKeeper is not enabled. To add an item, click "Add Item to Want List", choose a type (Blend, Pipe, or Bottle — only active module types appear), then search by name using AI-powered lookup or add manually. After selecting an item, choose which category to place it in. From the list view, you can move items between categories, archive completed items, or delete them. Use the search bar and sort options to find items quickly. Multi-select lets you share multiple items at once.',
    keywords: ['want list', 'wish list', 'wishlist', 'shopping', 'restock', 'tried', 'acquisition', 'track items', 'want to buy'],
    questions: [
      'what is the want list',
      'how do i use the want list',
      'how do i add something to my want list',
      'how do i track items i want to buy',
      'how do i move an item on my want list',
      'how do i remove something from my want list',
      'why is whiskey not showing on my want list',
    ],
    synonyms: ['wish list', 'wishlist', 'shopping list', 'acquisition list', 'want to buy'],
    relatedArticles: ['shopping-list', 'add-pipe', 'add-bottle'],
  },
  {
    id: 'shopping-list',
    title: 'Shopping List',
    module: 'hub',
    category: 'features',
    summary: 'A focused view of items you are actively planning to purchase.',
    body: 'The Shopping List is a dedicated view for items you are ready to buy. It shows only items in the "Shopping" and "Restock" categories from your Want List. Access it from the main navigation. Items can be added from the Want List by selecting the "Shopping" category when adding, or by moving existing Want List items to Shopping using the Move dropdown on each card. Once purchased, mark items as acquired — this removes them from the active Shopping List and records the acquisition date. Like the Want List, the Shopping List only displays items from your active modules.',
    keywords: ['shopping list', 'buy', 'purchase', 'restock', 'acquire', 'ready to buy'],
    questions: [
      'what is the shopping list',
      'how do i use the shopping list',
      'how do i mark an item as purchased',
      'how do i add to my shopping list',
      'what is the difference between want list and shopping list',
    ],
    synonyms: ['buy list', 'purchase list', 'restock list'],
    relatedArticles: ['want-list', 'add-pipe', 'add-bottle'],
  },

  // ─── SHARING ────────────────────────────────────────────────────────────────
  {
    id: 'sharing-stories',
    title: 'Sharing Collection Stories & Cards',
    module: 'hub',
    category: 'features',
    summary: 'Share your collection highlights and stories with friends or on social media.',
    body: 'CollectionKeeper lets you create shareable cards and stories from your collection data. From any item detail page, click the Share button to generate a visual card showing the item\'s details, rating, and photos. From the Hub, the Collection Story feature generates a narrative highlight reel of your collection. Share links work for anyone — recipients do not need an account to view shared cards. Public profiles let your friends follow your collection if you enable them in Settings.',
    keywords: ['share', 'story', 'card', 'social', 'public', 'link', 'sharing', 'post', 'community'],
    questions: [
      'how do i share my collection',
      'how do i share a bottle',
      'how do i share a pipe',
      'how do i create a share card',
      'how do i make my collection public',
      'how do i share a story',
    ],
    synonyms: ['share card', 'collection story', 'social sharing', 'public link'],
    relatedArticles: ['hub-overview', 'collection-insights'],
  },

  // ─── SEARCH ─────────────────────────────────────────────────────────────────
  {
    id: 'global-search',
    title: 'Search & Quick Access',
    module: 'hub',
    category: 'features',
    summary: 'Find pipes, bottles, and blends instantly, or add new items from anywhere using Quick Access.',
    body: 'Use the search icon in the top navigation bar to open Global Search. Type the name of any pipe, tobacco blend, or whiskey bottle to find it instantly. Quick Access (the lightning bolt / Zap icon in the header) opens a quick-launch menu where you can add a new pipe, blend, or bottle directly from any page — no need to navigate to the module first. When adding a new item through any flow, a Smart Search step lets you search an online library to pre-fill details automatically. In PipeKeeper, the AI Pipe Identifier uses a photo to suggest maker and shape.',
    keywords: ['search', 'quick search', 'find', 'lookup', 'global search', 'filter', 'locate', 'quick access', 'quick launch', 'add from anywhere'],
    questions: [
      'how do i search for a bottle',
      'how do i find a pipe',
      'how do i use quick search',
      'how do i search my collection',
      'where is the search bar',
      'how do i add something quickly',
      'what is quick access',
      'what is the lightning bolt button',
    ],
    synonyms: ['quick search', 'find item', 'lookup', 'bottle search', 'quick access', 'quick launch'],
    relatedArticles: ['add-bottle', 'add-pipe'],
  },

  // ─── REFERRAL PROGRAM ───────────────────────────────────────────────────────
  {
   id: 'referral-overview',
   title: 'Referral Program Overview',
   module: 'referral',
   category: 'getting-started',
   summary: 'Earn free access to PipeKeeper, WhiskeyKeeper, CigarKeeper, and WineKeeper by inviting friends.',
   body: 'The Referral Program lets you earn free module access by inviting friends to CollectionKeeper. When a friend signs up using your referral link and completes a paid subscription, you earn a free month of access to any module. Earn multiple rewards by referring multiple friends. You can redeem rewards for any active module (PipeKeeper, WhiskeyKeeper, CigarKeeper, WineKeeper). For Stripe subscribers, rewards auto-apply as billing credits. For iOS subscribers or free users, rewards must be manually redeemed by selecting a module. Access your referral dashboard from the main navigation to view your unique referral code, share your link, and track progress.',
   keywords: ['referral', 'refer', 'earn', 'free access', 'invite', 'friend', 'reward', 'program', 'share'],
   questions: [
     'how do i use the referral program',
     'how do i invite a friend',
     'how do i earn free access',
     'how do i earn a free month',
     'what is the referral program',
     'how do i share my referral link',
     'how do i earn rewards',
     'can i earn multiple rewards',
   ],
   synonyms: ['refer a friend', 'earn free access', 'referral rewards', 'invitation program'],
   relatedArticles: ['referral-sharing', 'referral-redeeming', 'referral-tracking'],
  },
  {
   id: 'referral-sharing',
   title: 'Sharing Your Referral Link',
   module: 'referral',
   category: 'how-to',
   summary: 'Share your referral code and link with friends using email, link copy, or native share.',
   body: 'Your referral dashboard shows your unique referral code (e.g., PK-ABC123) and a complete referral link. Three ways to share: Email Invite — enter a friend\'s email, add a personal message, and send. Link Copy — click Copy Link and paste the URL anywhere (messages, social media, email). Native Share — click the Share button on mobile to open your device\'s native share sheet. Every friend who clicks your link and signs up will be tracked. You can share your link unlimited times and with as many people as you want. Your code is permanent and never expires.',
   keywords: ['share', 'referral link', 'invite', 'email', 'copy link', 'share button', 'social media', 'send'],
   questions: [
     'how do i share my referral link',
     'how do i email a referral invite',
     'how do i copy my referral link',
     'how do i use native share',
     'where do i find my referral code',
     'can i customize my referral link',
     'does my referral link expire',
   ],
   synonyms: ['share link', 'send invite', 'referral code', 'share referral'],
   relatedArticles: ['referral-overview', 'referral-tracking'],
  },
  {
   id: 'referral-tracking',
   title: 'Tracking Referral Progress',
   module: 'referral',
   category: 'how-to',
   summary: 'Monitor your referrals, clicks, and earned rewards on your referral dashboard.',
   body: 'The Referral Dashboard displays your progress with key metrics: Invites Sent (total email invites), Links Copied (times you copied your link), Recipient Clicks (unique clicks from friends), Qualified Referrals (friends who subscribed and passed fraud checks), and Earned Free Months/Years (total rewards accumulated). The Pending Rewards section shows each reward\'s status: pending (awaiting processing), ready to apply (ready to use), applied (Stripe credit applied), redeemed (iOS/free access activated), or failed (retry available). Rewards typically process within 24–48 hours. Use the referral stats to identify which sharing method works best (email vs link copy) and refine your outreach accordingly.',
   keywords: ['tracking', 'progress', 'metrics', 'clicks', 'referrals', 'rewards', 'status', 'dashboard', 'qualified'],
   questions: [
     'how do i track my referrals',
     'how do i see my progress',
     'where are my referral stats',
     'why does a reward show pending',
     'how long does a reward take',
     'what is a qualified referral',
     'how do i see pending rewards',
   ],
   synonyms: ['referral stats', 'progress tracking', 'reward status', 'referral metrics'],
   relatedArticles: ['referral-overview', 'referral-redeeming'],
  },
  {
   id: 'referral-redeeming',
   title: 'Redeeming Referral Rewards',
   module: 'referral',
   category: 'how-to',
   summary: 'Claim your earned free access by selecting a module and redeeming your rewards.',
   body: 'How you redeem depends on your billing provider. Stripe Subscribers: rewards auto-apply as billing credits within 24 hours — no action needed. Check your Stripe portal for details. iOS Subscribers: click Redeem on a reward card, select a module (PipeKeeper, WhiskeyKeeper, CigarKeeper, or WineKeeper), confirm, and access activates within seconds. Free Users: same as iOS — click Redeem, select a module, and free access begins immediately for 1 month (or 1 year if you earned a longer reward). Each reward can only be used for one module. If you earn multiple rewards, you can use them for different modules simultaneously. Free access expires after the earned period, but you can earn and redeem additional rewards anytime.',
   keywords: ['redeem', 'reward', 'claim', 'activate', 'module', 'free access', 'select', 'module selection'],
   questions: [
     'how do i redeem a reward',
     'how do i claim my free access',
     'how do i select a module',
     'how do i activate a reward',
     'what happens when free access expires',
     'can i redeem multiple rewards',
     'why is my redeem button grayed out',
   ],
   synonyms: ['claim reward', 'activate free access', 'use reward', 'redeem free month'],
   relatedArticles: ['referral-overview', 'referral-modules'],
  },
  {
   id: 'referral-modules',
   title: 'Choosing a Module for Free Access',
   module: 'referral',
   category: 'how-to',
   summary: 'Select which module to activate when you redeem a referral reward.',
   body: 'When redeeming a referral reward, you choose which module to activate: PipeKeeper (pipe and tobacco tracking), WhiskeyKeeper (whiskey bottle collection), CigarKeeper (cigar collection and humidors), or WineKeeper (wine collection). Once you select a module, that reward is tied to that module for the duration of your free access. If you earn multiple rewards, each can be redeemed for a different module — you can have simultaneous free access to multiple modules. After free access expires, the module locks unless you have a paid subscription or earn another reward. You can redeem future rewards for the same or different modules based on your interests.',
   keywords: ['module', 'select module', 'pipekeeper', 'whiskeykeeper', 'cigarkeeper', 'winekeeper', 'choose', 'activate'],
   questions: [
     'how do i choose a module',
     'which module should i select',
     'can i change which module my reward is for',
     'can i have free access to multiple modules',
     'what modules are available',
   ],
   synonyms: ['module selection', 'choose module', 'activate module'],
   relatedArticles: ['referral-redeeming', 'referral-overview'],
  },
  {
   id: 'referral-faq',
   title: 'Referral Program FAQ',
   module: 'referral',
   category: 'features',
   summary: 'Common questions about earning, redeeming, and sharing referral rewards.',
   body: 'How much do I earn? One qualified referral = one free month (or free year if configured). No cap — earn as many as you want. What counts as qualified? Your friend must sign up with your link AND complete a paid subscription. Do trials count? Only if they convert to paid. How long does processing take? Typically 24–48 hours with automated fraud checks. Can I earn unlimited rewards? Yes. Can rewards be transferred? No, they\'re tied to your account. What if my reward doesn\'t show up? Wait 48 hours, check spam folder if email invite sent. Do free trials count as subscriptions? Only if converted to paid. For detailed FAQ, visit the Referral Help Center.',
   keywords: ['faq', 'question', 'answer', 'earn', 'redemption', 'trial', 'processing', 'unlimited'],
   questions: [
     'referral faq',
     'how much do i earn per referral',
     'how long does it take',
     'what if my reward doesn\'t appear',
     'can i earn unlimited rewards',
     'do trials count',
     'is there a limit to referrals',
   ],
   synonyms: ['frequently asked questions', 'referral questions', 'common issues'],
   relatedArticles: ['referral-overview', 'referral-redeeming', 'referral-tracking'],
   },

   // ─── WINEKEEPER ─────────────────────────────────────────────────────────────
   {
   id: 'winekeeper-overview',
   title: 'WineKeeper Overview',
   module: 'winekeeper',
   category: 'getting-started',
   summary: 'Track your wine collection, drinking windows and tastings.',
   body: 'WineKeeper holds your wine collection: producer, name, vintage, region, appellation, varietal or blend, style, bottle size, ABV, quantity, storage location, purchase price, estimated value and drinking window. The collection view groups bottles by style and region, shows total cellar value and highlights what is ready to drink. Open any bottle for its details, valuation, rarity and collectibility, tasting log and enrichment details. Wine Insights turns the cellar into charts: value by style and region, drinking windows, average rating and recent tastings. WineKeeper can be enabled or disabled from your Profile settings. Free covers 10 bottles and 100 tastings a month; Pro removes those limits and unlocks AI valuation, insights and reports.',
   keywords: ['wine', 'winekeeper', 'cellar', 'bottles', 'vintage', 'varietal', 'region', 'collection', 'wine insights'],
   questions: [
     'what is winekeeper',
     'how do i track my wine',
     'where is my wine collection',
     'how do i add wine',
     'what does winekeeper do',
     'how do i see my cellar value',
   ],
   synonyms: ['wine collection', 'cellar', 'wine tracker', 'winekeeper'],
   relatedArticles: ['add-wine', 'log-wine-tasting', 'wine-drinking-window', 'reports-exports'],
   },
   {
   id: 'add-wine',
   title: 'Adding a Wine',
   module: 'winekeeper',
   category: 'tutorials',
   summary: 'Add a bottle to WineKeeper with its details, value and drink window.',
   body: 'Open WineKeeper from the Hub or the top navigation and choose Add Wine. Enter the producer, wine name and vintage. Region, appellation, varietal or blend, style, bottle size and ABV are optional but improve insights and valuation. Set the quantity you own — zero is a valid number for a bottle you have finished. Add the purchase price and estimated value, a storage location, and a drinking window if you track one. Save the bottle; it appears in your collection and counts toward your WineKeeper totals. You can edit or archive a bottle at any time without losing its tasting history.',
   keywords: ['add wine', 'new bottle', 'wine form', 'quantity', 'purchase price', 'storage location', 'archive'],
   questions: [
     'how do i add a wine',
     'how do i add a bottle to my cellar',
     'how do i set the quantity',
     'how do i archive a wine',
     'where do i enter the value of a wine',
   ],
   synonyms: ['new wine', 'add bottle', 'create wine'],
   relatedArticles: ['winekeeper-overview', 'log-wine-tasting', 'wine-drinking-window'],
   },
   {
   id: 'log-wine-tasting',
   title: 'Logging a Wine Tasting',
   module: 'winekeeper',
   category: 'tutorials',
   summary: 'Record a tasting from your collection or from a bottle you tried elsewhere.',
   body: 'Open the wine and choose Log Tasting, or use Log Tasting from WineKeeper to record a pour you did not buy. Pick the date, serving method and rating, then record aroma, palate and finish notes plus food pairing, occasion and tags. Choose what happens next: keep it in the collection, add it to the Wish List or Shopping List, or mark it not for me so it is left out of AI suggestions. Save, and the tasting is added to the wine\'s tasting log and to Wine Insights. Tastings of wines outside your collection can be turned into a collection entry later.',
   keywords: ['tasting', 'log tasting', 'rating', 'aroma', 'palate', 'finish', 'out of collection', 'wish list'],
   questions: [
     'how do i log a wine tasting',
     'how do i rate a wine',
     'can i log a wine i do not own',
     'where do my tasting notes go',
     'how do i add a tasting to my wish list',
   ],
   synonyms: ['wine tasting', 'tasting note', 'rate wine'],
   relatedArticles: ['winekeeper-overview', 'add-wine', 'wine-drinking-window'],
   },
   {
   id: 'wine-drinking-window',
   title: 'Drinking Windows',
   module: 'winekeeper',
   category: 'features',
   summary: 'Use the drink window to know which bottles are ready and which should wait.',
   body: 'Set the drink window start and end year on a wine. WineKeeper flags bottles that are ready to drink, still ageing, or past their window, and Wine Insights groups the cellar by window so you know what to open next. You can change the window at any time — tastings you already logged stay in the log. Drinking windows are a guide, not a rule: use them with your own tasting notes and storage conditions.',
   keywords: ['drinking window', 'drink window', 'ready to drink', 'ageing', 'maturity', 'when to open'],
   questions: [
     'what is a drinking window',
     'how do i know when to open a bottle',
     'how do i change the drink window',
     'what does past its window mean',
   ],
   synonyms: ['drink window', 'maturity', 'ready to drink'],
   relatedArticles: ['winekeeper-overview', 'log-wine-tasting'],
   },

   // ─── COMMUNITY ──────────────────────────────────────────────────────────────
   {
   id: 'community-overview',
   title: 'Community Overview',
   module: 'community',
   category: 'getting-started',
   summary: 'Share posts, find collectors, message friends and manage your privacy.',
   body: 'Community is the social side of CollectionKeeper, open to every registered collector. The tabs are Feed, Discover, Friends, Requests, Inbox, Following, My Profile and Referral. Feed shows posts from you and the collectors you follow; Discover searches members by name or by location when they share it; Friends and Requests manage your connections; Inbox holds your conversations; Following lists collectors you follow without being friends; My Profile is your public card; Referral tracks your invite link and rewards. What other collectors can see is controlled from Profile → Privacy & Visibility.',
   keywords: ['community', 'social', 'collectors', 'feed', 'discover', 'friends', 'inbox', 'following', 'members'],
   questions: [
     'what is the community',
     'how do i find other collectors',
     'who can see my profile',
     'how do i use the community tab',
     'where do i message someone',
   ],
   synonyms: ['social', 'members', 'collectors', 'community tab'],
   relatedArticles: ['community-feed', 'community-friends-messaging', 'community-privacy'],
   },
   {
   id: 'community-feed',
   title: 'Posting to the Feed',
   module: 'community',
   category: 'tutorials',
   summary: 'Share an acquisition, a session note or a photo with the community.',
   body: 'Open Community and stay on the Feed tab. Write an update or attach a photo, then choose the module the post relates to — general, pipe, tobacco, whiskey, cigar or wine. Post it, and other collectors can like and comment. Use My Posts to review or delete anything you have shared. Posts you delete are removed from the feed immediately.',
   keywords: ['post', 'feed', 'share', 'photo', 'like', 'comment', 'my posts', 'delete post'],
   questions: [
     'how do i post in the community',
     'how do i share a photo',
     'how do i delete my post',
     'how do comments work',
     'what can i post',
   ],
   synonyms: ['post', 'share update', 'feed post'],
   relatedArticles: ['community-overview', 'community-privacy'],
   },
   {
   id: 'community-friends-messaging',
   title: 'Friends, Requests and Messaging',
   module: 'community',
   category: 'features',
   summary: 'Connect with collectors and message the ones your settings allow.',
   body: 'Discover lists collectors; search by name, or by location when they share it. Send a friend request, or follow a collector to see their public updates. Requests shows both incoming and outgoing requests, where you accept or decline them. Accepted friends appear in your feed and can message you when your messaging setting allows it. Messaging lives in the Inbox tab: choose a collector you are allowed to write to, or reply to an existing conversation. Unread conversations are badged in the tab bar. If you turn messaging off, existing conversations stay readable but nobody can start a new one.',
   keywords: ['friends', 'friend request', 'follow', 'following', 'message', 'inbox', 'conversation', 'unread'],
   questions: [
     'how do i add a friend',
     'how do i accept a friend request',
     'what is following',
     'how do i send a message',
     'how do i stop people messaging me',
   ],
   synonyms: ['friend request', 'follow', 'direct message', 'dm'],
   relatedArticles: ['community-overview', 'community-privacy'],
   },
   {
   id: 'community-privacy',
   title: 'Community Privacy Settings',
   module: 'community',
   category: 'features',
   summary: 'Choose who sees your profile, who can message you and which collections you share.',
   body: 'Open Profile → Privacy & Visibility. Choose who can see your profile: everyone, or accepted friends only. Choose who can message you: everyone, friends only, or nobody. Turn friend requests on or off independently of messaging. Pick which collections appear on your profile: PipeKeeper, tobacco, WhiskeyKeeper, CigarKeeper and WineKeeper. Save and the changes apply to your public profile immediately. A private profile is still reachable from Discover; collectors see your name and can send a friend request, but your collections stay hidden until they are accepted. New accounts start private with messaging off.',
   keywords: ['privacy', 'visibility', 'private profile', 'public profile', 'shared modules', 'messaging permission', 'friend requests'],
   questions: [
     'how do i make my profile private',
     'who can see my collection',
     'how do i hide my collections',
     'how do i stop friend requests',
     'what does friends only mean',
   ],
   synonyms: ['privacy settings', 'visibility', 'hide profile'],
   relatedArticles: ['community-overview', 'community-friends-messaging'],
   },

   // ─── REPORTS & PLANS ────────────────────────────────────────────────────────
   {
   id: 'reports-exports',
   title: 'Reports & Exports',
   module: 'reports',
   category: 'features',
   summary: 'Export collection valuations, cellar aging and session history as PDF or Excel/CSV.',
   body: 'Reports covers every module. Choose the module and the report, then pick PDF for a printable document or Excel/CSV for a spreadsheet, and export — the file downloads with your items, values and totals. The collection report doubles as an insurance document, listing each item with maker, purchase price and current estimated value. The aging report covers pipe tobacco cellars with cellar dates, age and aging potential. The session and smoking log reports cover pipes, cigars, whiskey tastings and wine tastings for the period you select.',
   keywords: ['report', 'reports', 'export', 'pdf', 'excel', 'csv', 'insurance', 'aging report', 'smoking log'],
   questions: [
     'how do i export my collection',
     'how do i create a pdf report',
     'how do i export to excel',
     'how do i make an insurance report',
     'how do i export my smoking log',
     'where are my reports',
   ],
   synonyms: ['export', 'pdf', 'spreadsheet', 'insurance report'],
   relatedArticles: ['winekeeper-overview', 'collection-insights'],
   },
   {
   id: 'plans-and-modules',
   title: 'Plans, Modules and Limits',
   module: 'hub',
   category: 'features',
   summary: 'How modules, bundles and free-tier limits work.',
   body: 'Each collection is a module: PipeKeeper, WhiskeyKeeper, CigarKeeper and WineKeeper. Subscribe to a single module, a 3-module bundle, a 4-module bundle or the Founders plan, monthly or annual, and add or change modules later from the Subscription page. Free tier limits: PipeKeeper 5 pipes, 10 blends, 100 sessions a month and 1 break-in schedule; WhiskeyKeeper 10 bottles and 100 tastings a month; CigarKeeper 10 cigars and 100 sessions a month; WineKeeper 10 bottles and 100 tastings a month. Pro removes the item limits for the modules you subscribe to and unlocks AI pairings and photo identification, valuation and market lookups, full insights and reports, and Community access. Subscriptions bought in the iOS app are managed by Apple.',
   keywords: ['plan', 'plans', 'subscription', 'free', 'pro', 'bundle', 'founders', 'limit', 'limits', 'upgrade', 'cancel', 'apple'],
   questions: [
     'what does the free tier include',
     'how many pipes can i add for free',
     'what is included in pro',
     'how do bundles work',
     'how do i upgrade',
     'how do i cancel',
     'how do i restore my purchase',
   ],
   synonyms: ['pricing', 'tiers', 'plans', 'subscription'],
   relatedArticles: ['reports-exports', 'hub-overview'],
   },
   ...COLLECTION_INTELLIGENCE_ARTICLES,
   ...BEGINNER_ARTICLES,
   ...FEATURE_GUIDE_ARTICLES,
   ];

// ─── TOPIC SHORTCUTS ──────────────────────────────────────────────────────────
// Maps common intent phrases to article IDs for instant resolution
export const TOPIC_SHORTCUTS = {
  'curator': 'curator-overview',
  'how do i use curator': 'curator-overview',
  'ai advisor': 'curator-overview',
  'expert actions': 'curator-expert-actions',
  'curator actions': 'curator-expert-actions',
  'session builder': 'session-builder',
  'curated session': 'session-builder',
  'optimize collection': 'curator-expert-actions',
  'whiskey optimization': 'whiskey-optimization',
  'log tasting': 'log-tasting',
  'tasting notes': 'log-tasting',
  'add pipe': 'add-pipe',
  'new pipe': 'add-pipe',
  'tonights session': 'tonights-session',
  "tonight's session": 'tonights-session',
  'session planner': 'session-builder',
  'collection insights': 'collection-insights',
  'analytics': 'collection-insights',
  'add bottle': 'add-bottle',
  'new bottle': 'add-bottle',
  'log session': 'log-smoking-session',
  'smoking session': 'log-smoking-session',
  'share': 'sharing-stories',
  'quick search': 'global-search',
  'quick add': 'verified-catalog-quick-add',
  'verified catalog': 'verified-catalog-quick-add',
  'search more sources': 'verified-catalog-quick-add',
  'compare verified reference': 'verified-reference-comparison',
  'reference comparison': 'verified-reference-comparison',
  'photo identify': 'private-photo-identify',
  'private photos': 'private-photo-identify',
  'storage zones': 'storage-zones',
  'humidor zones': 'storage-zones',
  'wine storage': 'storage-zones',
  'bulk import': 'csv-duplicate-review',
  'csv import': 'csv-duplicate-review',
  'duplicate review': 'csv-duplicate-review',
  'print labels': 'tobacco-label-printing',
  'jar labels': 'tobacco-label-printing',
  'cellar labels': 'tobacco-label-printing',
  'pairings': 'curator-pairing-recommendations',
  'pairing recommendations': 'curator-pairing-recommendations',
  'want list': 'want-list',
  'wishlist': 'want-list',
  'wish list': 'want-list',
  'shopping list': 'shopping-list',
  'collection tools': 'collection-tools',
  'bulk edit': 'collection-tools',
  'bulk update': 'collection-tools',
  'duplicate records': 'collection-tools',
  'merge records': 'collection-tools',
  'valuation': 'valuation-center',
  'valuation center': 'valuation-center',
  'appraisal': 'valuation-center',
  'reporting center': 'reporting-center',
  'saved report': 'reporting-center',
  'share collection': 'sharing-and-privacy',
  'share link': 'sharing-and-privacy',
  'pipe detail': 'pipe-detail-features',
  'pipe condition': 'pipe-detail-features',
  'pipe maintenance': 'pipe-detail-features',
  'pipe rotation': 'pipe-detail-features',
  'pipe specialization': 'collection-balancing',
  'collection balancing': 'collection-balancing',
  'balancing and specialization': 'collection-balancing',
  'stopwatch': 'pipe-stopwatch',
  'cigar stopwatch': 'cigar-stopwatch',
  'pipe stopwatch': 'pipe-stopwatch',
  'new pipe smoker': 'beginner-pipekeeper',
  'new cigar smoker': 'beginner-cigarkeeper',
  'whiskey basics': 'beginner-whiskeykeeper',
  'wine basics': 'beginner-winekeeper',
  'pipe club': 'pipe-club-overview',
  'club session': 'pipe-club-overview',
  'club meeting': 'pipe-club-overview',
  'club blend': 'pipe-club-blend-entry',
  'quick lookup': 'pipe-club-blend-entry',
  'identify blend': 'pipe-club-blend-entry',
  'club recommendation': 'pipe-club-recommendation',
  'present pipes': 'pipe-club-overview',
  'break in': 'break-in-schedule',
  'break-in': 'break-in-schedule',
  'measurements': 'pipe-measurements',
  'imperial': 'pipe-measurements',
  'metric': 'pipe-measurements',
  'interchangeable bowls': 'interchangeable-bowls',
  'falcon pipe': 'interchangeable-bowls',
  'find similar': 'pipe-detail-features',
  'cigarkeeper': 'cigarkeeper-overview',
  'cigar overview': 'cigarkeeper-overview',
  'add cigar': 'add-cigar',
  'new cigar': 'add-cigar',
  'cigar session': 'log-cigar-session',
  'log cigar': 'log-cigar-session',
  'humidor': 'cigar-humidor',
  'humidor maintenance': 'cigar-humidor',
  'cigar insights': 'cigar-insights',
   'cigar analytics': 'cigar-insights',
   'referral program': 'referral-overview',
   'earn free access': 'referral-overview',
   'refer a friend': 'referral-sharing',
   'share referral': 'referral-sharing',
   'redeem reward': 'referral-redeeming',
   'referral reward': 'referral-tracking',
  };

// ─── NORMALISE QUERY ──────────────────────────────────────────────────────────
function normalise(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[''`]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // remove common stop words that add noise
    .replace(/\b(how|do|i|the|a|an|to|in|use|can|my|for|is|what|where|are|does)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Naive plural/singular normalisation (remove trailing s)
function stem(word) {
  return word.replace(/(?:ing|tion|s)$/, '');
}

// ─── SEARCH ───────────────────────────────────────────────────────────────────
/**
 * Search the help KB.  Returns scored results, best first.
 */
export function searchHelpArticles(rawQuery,language="en") {
  if (!rawQuery || rawQuery.trim().length < 2) return [];

  const q = normalise(rawQuery);
  const qWords = q.split(' ').filter(Boolean).map(stem);

  // Check topic shortcut first
  if(!q)return [];
  const shortcutKey = Object.keys(TOPIC_SHORTCUTS)
    .filter(k=>normalise(k)===q||q.includes(normalise(k))||normalise(k).includes(q))
    .sort((a,b)=>Number(normalise(b)===q)-Number(normalise(a)===q)||normalise(b).length-normalise(a).length)[0];

  const results = HELP_ARTICLES.map(a=>localizeBeginnerArticle(a,language)).map(article => {
    let score = 0;

    const fields = [
      { text: article.title, weight: 10 },
      { text: article.summary, weight: 6 },
      { text: article.body, weight: 3 },
      { text: article.keywords.join(' '), weight: 5 },
      { text: article.questions.join(' '), weight: 8 },
      { text: article.synonyms.join(' '), weight: 7 },
      { text: article.module, weight: 4 },
      { text: article.category, weight: 2 },
    ];

    // Check shortcut boost
    if (shortcutKey && TOPIC_SHORTCUTS[shortcutKey] === article.id) {
      score += 100;
    }

    for (const { text, weight } of fields) {
      const normalText = normalise(text);
      // Full query match
      if (normalText.includes(q)) score += weight * 3;
      // Individual word matches
      for (const word of qWords) {
        if (word.length < 2) continue;
        if (normalText.includes(word)) score += weight;
        // Stem match
        const stemmedText = normalText.split(' ').map(stem).join(' ');
        if (stemmedText.includes(word)) score += Math.floor(weight / 2);
      }
    }

    return { article, score };
  });

  return results
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(r => r.article);
}

/**
 * Get a specific article by id
 */
export function getArticleById(id,language="en") {
  return localizeBeginnerArticle(HELP_ARTICLES.find(a => a.id === id) || null,language);
}

/**
 * Get all articles for a module
 */
export function getArticlesByModule(module) {
  return HELP_ARTICLES.filter(a => a.module === module);
}

/**
 * Build a rich context string for AI Help from top matching articles
 */
export function buildAiContext(query, maxArticles = 4) {
  const articles = searchHelpArticles(query).slice(0, maxArticles);
  if (articles.length === 0) return { context: '', articles: [] };

  const context = articles.map(a =>
    `## ${a.title} (${a.module})\n${a.summary}\n${a.body}`
  ).join('\n\n---\n\n');

  return { context, articles };
}

// ─── LEGACY COMPAT ────────────────────────────────────────────────────────────
// Keep old API surface so existing imports don't break

const DOCUMENTATION = {
  hub: { tutorials: [], troubleshooting: [], features: [] },
  curator: { tutorials: [], troubleshooting: [], features: [] },
  pipekeeper: { tutorials: [], troubleshooting: [], features: [] },
  whiskeykeeper: { tutorials: [], troubleshooting: [], features: [] },
  cigarkeeper: { tutorials: [], troubleshooting: [], features: [] },
  winekeeper: { tutorials: [], troubleshooting: [], features: [] },
  community: { tutorials: [], troubleshooting: [], features: [] },
  reports: { tutorials: [], troubleshooting: [], features: [] },
  bundle: { tutorials: [], troubleshooting: [] },
};

export function getModuleDocumentation(moduleName) {
  return DOCUMENTATION[moduleName] || null;
}

export function getAllDocumentedModules() {
  return Object.keys(DOCUMENTATION).filter(k => k !== 'bundle');
}

export function searchDocumentation(query) {
  return searchHelpArticles(query).map(a => ({
    type: 'article',
    module: a.module,
    id: a.id,
    tutorialId: a.id,
    title: a.title,
    preview: a.summary,
    relevance: 'high',
  }));
}

export function getContextualHelp(screenName) {
  const map = {
    'pairings': 'curator-pairing-recommendations',
    'hub': 'hub-overview',
    'sessions': 'session-builder',
    'curator': 'curator-overview',
    'expert-actions': 'curator-expert-actions',
    'whiskey': 'whiskeykeeper-overview',
    'cigar': 'cigarkeeper-overview',
    'cigars': 'cigarkeeper-overview',
    'humidor': 'cigar-humidor',
    'pipeclub': 'pipe-club-overview',
    'pipe club': 'pipe-club-overview',
    'club': 'pipe-club-overview',
    'wine': 'winekeeper-overview',
    'wines': 'winekeeper-overview',
    'cellar': 'winekeeper-overview',
    'community': 'community-overview',
    'feed': 'community-feed',
    'messages': 'community-friends-messaging',
    'privacy': 'community-privacy',
    'reports': 'reports-exports',
    'subscription': 'plans-and-modules',
  };
  const id = map[screenName];
  return id ? { article: getArticleById(id) } : null;
}

export default DOCUMENTATION;