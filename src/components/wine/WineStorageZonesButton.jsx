import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import StorageZoneGrid from '@/components/collection/StorageZoneGrid';
import { readOwnedStorageRecords } from '@/lib/collection/storageScope';
import { buildWineZones } from '@/lib/collection/storageZones';

function WineStorageZonesContent({ user }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['owned-wine-storage-zones', user.id, user.email],
    queryFn: async () => {
      const [wines, locations] = await Promise.all([
        readOwnedStorageRecords(base44.entities.Wine, user),
        readOwnedStorageRecords(base44.entities.StorageLocation, user, { ownerMode: 'email' }),
      ]);
      return buildWineZones(wines, locations);
    },
    refetchOnMount: 'always',
    retry: false,
  });
  if (query.isPending || query.isFetching) return <p role="status">{t('common.loading')}</p>;
  if (query.isError || !query.data) return <div className="space-y-3">
    <p role="alert">{t('storageZones.loadError')}</p>
    <Button type="button" onClick={() => query.refetch()}>{t('common.retry')}</Button>
  </div>;
  return <StorageZoneGrid model={query.data} detailPath="/WineDetail" allowLabels />;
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
