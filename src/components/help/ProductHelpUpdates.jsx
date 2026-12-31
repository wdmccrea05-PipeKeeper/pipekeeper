import React from 'react';
import {Link} from 'react-router-dom';
import {BEGINNER_GUIDES,beginnerRoute,FEATURE_GUIDE_ARTICLES} from './beginnerGuides';
const itemClass="border border-[#b48c4b]/30 rounded-xl p-4 bg-[#292c2e] text-[#f5f1e7]";
export default function ProductHelpUpdates({mode='faq'}){
 const troubleshooting=mode==='troubleshooting';
 const prompts={
  'verified-catalog-quick-add':'How do I use the verified catalog or search more sources?',
  'catalog-data-check':'How do I check my entire collection and approve catalog corrections?',
  'verified-reference-comparison':'How do I compare and correct a saved record?',
  'private-photo-identify':'How does photo identification protect my images?',
  'storage-zones':'How do I find items in my humidor or cellar?',
  'csv-duplicate-review':'Why are some CSV import rows skipped?',
  'tobacco-label-printing':'How do I print labels for my cellar containers?',
  'pipe-stopwatch':'Where is the pipe stopwatch and how do I control it?',
  'cigar-stopwatch':'Can I use the stopwatch with CigarKeeper?',
  'collection-balancing':'How do I review the whole collection and apply specializations?',
  'journal-record-integrity':'How are recorded duration and inventory changes handled?'
 };
 return <section className="space-y-3 mb-8 min-w-0" aria-label="Current collection tools">
   <h2 className="text-xl font-bold">Beginner guides &amp; current tools</h2>
   <div className="grid sm:grid-cols-2 gap-3">{Object.values(BEGINNER_GUIDES).map(g=><Link key={g.module} className={itemClass+' hover:border-[#d4a574] block'} to={beginnerRoute(g.module)}><h3 className="font-semibold text-[#edcb8f]">{g.title}</h3><p className="text-sm mt-1 text-[#d8cbb6]">{g.summary}</p></Link>)}</div>
   {troubleshooting?<div className={itemClass+' space-y-3 text-sm'}>
      <h3 className="font-semibold">Stopwatch, saved records and balancing</h3>
      <p><strong>Timer not visible:</strong> Open Log Session in PipeKeeper or CigarKeeper, then Start timer at the top. If minimized, open the stopwatch again. Restore or discard only the draft that belongs to the current record.</p>
      <p><strong>Inventory adjustment needs review:</strong> Check the saved receipt and actual stock before retrying. Do not create a duplicate entry or deduct sealed inventory to force the quantity to match.</p>
      <p><strong>Suggestions changed or won't save:</strong> Regenerate Balancing &amp; Specialization after editing records or preferences. Check the evidence warnings, selection preview, and confirmation step. Overlap alone does not prove duplication.</p>
      <p><strong>Reference mismatch:</strong> Check the manufacturer, model, size or vintage on your physical item. Do not replace personal measurements with a model specification. Use the existing editor only after checking the facts.</p>
      <p><strong>Photo analysis or storage view failed:</strong> Check the image limits or retry the storage query. You can add items manually, and a failed storage read does not establish that a humidor is empty.</p>
      <Link className="underline text-[#edcb8f]" to="/HelpCenter?article=collection-balancing">Read the balancing guide</Link>
   </div>:FEATURE_GUIDE_ARTICLES.map(a=><details className={itemClass} key={a.id}><summary className="cursor-pointer font-semibold">{mode==='faq'?(prompts[a.id]||a.title):a.title}</summary><p className="text-sm whitespace-pre-line text-[#e0d8c8] mt-3 leading-relaxed">{a.body}</p><Link to={'/HelpCenter?article='+a.id} className="inline-block mt-2 text-sm underline text-[#edcb8f]">Open full documentation</Link></details>)}
 </section>;
}
