import React from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {base44} from '@/api/base44Client';
import {useCurrentUser} from '@/components/hooks/useCurrentUser';
import {useTranslation} from '@/components/i18n/safeTranslation';
import {CollectionCatalogReview} from '@/components/collection/CatalogReview';
import {readOwnedStorageRecords} from '@/lib/collection/storageScope';
import TobaccoValueEstimator from '@/components/ai/TobaccoValueEstimator';

// The former bulk reclassification and web-estimated geometry writers were
// replaced by catalog review. Valuation remains a separate existing tool.
export default function AIUpdates(){
  const {authAccount,user}=useCurrentUser();
  const {t}=useTranslation();
  const client=useQueryClient();
  const {data:blends=[]}=useQuery({
    queryKey:['catalog-tools-blends',authAccount?.id],
    enabled:!!authAccount?.id&&!!authAccount?.email,
    queryFn:()=>readOwnedStorageRecords(base44.entities.TobaccoBlend,authAccount),
  });
  return <div className="p-4 max-w-4xl mx-auto space-y-4">
    <h1 className="text-2xl font-bold text-[#f5f1e7]">{t('aiUpdates.inventoryTools')}</h1>
    <div id="geometry-section"><CollectionCatalogReview moduleFilter="pipekeeper"/></div>
    {!!authAccount?.id&&<TobaccoValueEstimator blends={blends} user={user} onComplete={()=>client.invalidateQueries()}/>}
  </div>;
}
