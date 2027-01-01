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
import { buildWhiskeyZones } from '@/lib/collection/storageZones';

function WhiskeyStorageZonesContent({ user }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['owned-whiskey-storage-zones', user.id, user.email],
    queryFn: async () => {
      const current = await base44.auth.me();
      if(current?.id !== user.id || current?.email !== user.email) throw new Error('Account changed');
      const [bottles, locations] = await Promise.all([
        readOwnedStorageRecords(base44.entities.Bottle, user),
        readOwnedStorageRecords(base44.entities.StorageLocation, user, { ownerMode: 'email' }),
      ]);
      const after = await base44.auth.me();
      if(after?.id !== user.id || after?.email !== user.email) throw new Error('Account changed');
      return {model:buildWhiskeyZones(bottles, locations),records:bottles,locations};
    },
    refetchOnMount: 'always',
    retry: false,
  });
  if (query.isPending || query.isFetching) return <p role="status">{t('common.loading')}</p>;
  if (query.isError || !query.data) return <div className="space-y-3">
    <p role="alert">{t('storageZones.loadError')}</p>
    <Button type="button" onClick={() => query.refetch()}>{t('common.retry')}</Button>
  </div>;
  return <><StorageAssignment user={user} module="whiskey" records={query.data.records} locations={query.data.locations} onSaved={()=>query.refetch()} /><StorageZoneGrid model={query.data.model} detailPath="/BottleDetail" allowLabels /></>;
}

export default function WhiskeyStorageZonesButton({ user }) {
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
          <DialogTitle>{t('storageZones.title')}</DialogTitle>
          <DialogDescription>{t('storageZones.description')}</DialogDescription>
        </DialogHeader>
        {open && <WhiskeyStorageZonesContent key={user.id + ':' + user.email} user={user} />}
      </DialogContent>
    </Dialog>
  );
}
