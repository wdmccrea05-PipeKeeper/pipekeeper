import React from 'react';
import LockedModuleGuard from '@/components/modules/LockedModuleGuard';
import WhiskeyKeeperModuleNav from '@/components/modules/WhiskeyKeeperModuleNav';
import {CollectionCatalogReview} from '@/components/collection/CatalogReview';
import {useTranslation} from '@/components/i18n/safeTranslation';
import {Link} from 'react-router-dom';
import {Button} from '@/components/ui/button';

// Preserve the existing route and module guard; all prior bulk inference and
// direct updates now use the same user-approved product-evidence review.
export default function WhiskeyAIUpdates(){
  const {t}=useTranslation();
  return <LockedModuleGuard moduleKey="whiskeykeeper"><div className="space-y-4">
    <WhiskeyKeeperModuleNav currentPageName="WhiskeyAIUpdates"/>
    <h1 className="text-2xl font-bold text-[#f5f1e7]">{t('catalogReview.title')}</h1>
    <CollectionCatalogReview moduleFilter="whiskeykeeper"/>
    <Button asChild variant="outline"><Link to="/WhiskeyKeeper">{t('common.backToHub')}</Link></Button>
  </div></LockedModuleGuard>;
}
