import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { useTranslation } from '@/components/i18n/safeTranslation';
import TobaccoLabelSheet from './TobaccoLabelSheet';

export default function TobaccoLabelButton({ blend, user }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!blend?.id || !user?.email) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <Printer className="w-4 h-4 mr-2" aria-hidden="true" />
          {t('tobaccoLabels.title')}
        </Button>
      </DialogTrigger>
      <DialogContent className="p-4 sm:p-7 text-[#F5F1E7] max-h-[calc(100dvh-2rem)]">
        <DialogHeader className="pr-12">
          <DialogTitle>{t('tobaccoLabels.title')}</DialogTitle>
          <DialogDescription className="text-[#D0C7B6]">{t('tobaccoLabels.description')}</DialogDescription>
        </DialogHeader>
        {open && <TobaccoLabelSheet key={user.email + ':' + blend.id} blend={blend} email={user.email} />}
      </DialogContent>
    </Dialog>
  );
}
