import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import StorageAssignment from '@/components/collection/StorageAssignment';
import StorageZoneGrid from '@/components/collection/StorageZoneGrid';
import { readOwnedStorageRecords } from '@/lib/collection/storageScope';
import { buildWineZones } from '@/lib/collection/storageZones';

function WineStorageZonesContent({ user }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['owned-wine-storage-zones', user.id, user.email],
    queryFn: async () => {
      const current=await base44.auth.me();
      if(current?.id!==user.id||current?.email!==user.email)throw Error('Account changed');
      const [wines, locations] = await Promise.all([
        readOwnedStorageRecords(base44.entities.Wine, user),
        readOwnedStorageRecords(base44.entities.StorageLocation, user, { ownerMode: 'email' }),
      ]);
      const after=await base44.auth.me();
      if(after?.id!==user.id||after?.email!==user.email)throw Error('Account changed');
      return {model:buildWineZones(wines, locations),records:wines,locations};
    },
    refetchOnMount: 'always',
    retry: false,
  });
  if (query.isPending || query.isFetching) return <p role="status">{t('common.loading')}</p>;
  if (query.isError || !query.data) return <div className="space-y-3">
    <p role="alert">{t('storageZones.loadError')}</p>
    <Button type="button" onClick={() => query.refetch()}>{t('common.retry')}</Button>
  </div>;
  return <><StorageAssignment user={user} module="wine" records={query.data.records} locations={query.data.locations} onSaved={()=>query.refetch()} /><StorageZoneGrid model={query.data.model} detailPath="/WineDetail" allowLabels /></>;
}

export default function WineStorageZonesButton({ user }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!user?.email || !user.id) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <MapPin className="mr-1 h-4 w-4" aria-hidden="true" />{t('storageZones.title')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader className="pr-12">
          <DialogTitle>{t('storageZones.wineTitle')}</DialogTitle>
          <DialogDescription>{t('storageZones.wineDescription')}</DialogDescription>
        </DialogHeader>
        {open && <WineStorageZonesContent key={user.id + ':' + user.email} user={user} />}
      </DialogContent>
    </Dialog>
  );
}
