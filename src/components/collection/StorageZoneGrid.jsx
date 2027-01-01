import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/components/i18n/safeTranslation';
import StorageZoneLabels from './StorageZoneLabels';
import {buildStoragePositionMap} from '@/lib/collection/storagePositionMap';
import {storageOccupancy} from '@/lib/collection/storageOccupancy';
import PrivateLabelPanel from './PrivateLabelPanel';

function StorageZoneCard({ zone, unitLabel, detailPath, t }) {
  const [visible, setVisible] = useState(20);
  const occupancy=storageOccupancy(zone);
  const title = zone.name || (zone.positions.length
    ? zone.positions.map(({ key, value }) => t('storageZones.positionLabel', { type: t('storageZones.' + key), value })).join(' · ')
    : t('storageZones.' + zone.kind));

  return (
    <details className="min-w-0 overflow-hidden rounded-lg border bg-card p-3 text-card-foreground">
      <summary className="min-h-11 cursor-pointer break-words font-medium">
        {title}
        <span className="block text-sm font-normal text-muted-foreground">
          {t('storageZones.documentedUnits', { count: zone.units, unit: unitLabel })}
          {zone.capacity !== null && ' · ' + t('storageZones.capacity', { count: zone.capacity })}
        </span>
      {occupancy.percent!==null&&<span className="block mt-2">
          <span className="block h-2 rounded-full bg-muted overflow-hidden" role="meter" aria-label={t('storageZones.capacity',{count:zone.capacity})} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,occupancy.percent)}><span className={'block h-full '+(occupancy.status==='over'?'bg-destructive':'bg-primary')} style={{width:Math.min(100,occupancy.percent)+'%'}}/></span>
          <span className="block text-xs text-muted-foreground">{Math.round(occupancy.percent)}%{zone.unknown>0?' + ?':''}</span>
        </span>}
      </summary>
      {zone.unknown > 0 && <p className="mb-2 text-xs text-muted-foreground">{t('storageZones.unknownQuantity', { count: zone.unknown })}</p>}
      {zone.records.length === 0 ? <p className="text-sm text-muted-foreground">{t('storageZones.noAssigned')}</p> : (
        <ul className="divide-y">
          {zone.records.slice(0, visible).map(record => (
            <li key={record.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1 break-words">
                <a className="underline underline-offset-2" href={detailPath + '?id=' + encodeURIComponent(record.id)}>{record.name || t('storageZones.unnamedRecord')}</a>
                {record.position && <p className="text-xs text-muted-foreground">{record.position}</p>}
              </div>
              <span className="max-w-full break-words text-xs text-muted-foreground">
                {record.units === null ? t('storageZones.quantityUnknown') : t('storageZones.documentedUnits', { count: record.units, unit: unitLabel })}
              </span>
            </li>
          ))}
        </ul>
      )}
      {visible < zone.records.length && <Button type="button" variant="outline" className="mt-2" onClick={() => setVisible(n => n + 20)}>{t('storageZones.showMore')}</Button>}
    </details>
  );
}

function PositionBranch({node,t,unitLabel,detailPath}){
 return <div className="space-y-2 min-w-0">{node.children.map(child=><details key={JSON.stringify([child.type,child.label])} className="rounded border p-2"><summary className="cursor-pointer break-words">{t('storageZones.positionLabel',{type:t('storageZones.'+child.type),value:child.label})}</summary><div className="mt-2"><PositionBranch node={child} t={t} unitLabel={unitLabel} detailPath={detailPath}/></div></details>)}{node.zones.map(zone=><StorageZoneCard key={zone.key} zone={zone} t={t} unitLabel={unitLabel} detailPath={detailPath}/>)}</div>;
}

export default function StorageZoneGrid({ model, detailPath, allowLabels = false, parentName = '' }) {
  const { t } = useTranslation();
  const unitLabel = t('storageZones.' + model.unit);
  const [showLabels, setShowLabels] = useState(false);
  const [showPositions,setShowPositions]=useState(false);
  const hasPositions=model.groups.some(g=>g.kind==='position');
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-foreground">{t('storageZones.title')}</h3>
        {allowLabels && (model.groups.length > 0 || parentName) && <Button type="button" size="sm" variant="outline" aria-expanded={showLabels}
          onClick={() => setShowLabels(value => !value)}>{t(showLabels ? 'storageLabels.close' : 'tobaccoLabels.title')}</Button>}
      </div>
      {allowLabels && showLabels && <StorageZoneLabels model={model} parentName={parentName} />}
      {allowLabels && showLabels && <PrivateLabelPanel model={model} detailPath={detailPath} />}
      <p className="text-sm text-muted-foreground">{t('storageZones.description')}</p>
      <p className="text-sm text-foreground">
        {t('storageZones.documentedUnits', { count: model.units, unit: unitLabel })}
        {model.capacity !== null && ' · ' + t('storageZones.capacity', { count: model.capacity })}
      </p>
      {model.unknown > 0 && <p className="text-sm text-muted-foreground">{t('storageZones.unknownQuantity', { count: model.unknown })}</p>}
      {model.capacity !== null && model.units > model.capacity && <p role="status" className="text-sm font-medium text-foreground">{t('storageZones.overCapacity')}</p>}
      {hasPositions&&<Button type="button" variant="outline" aria-pressed={showPositions} onClick={()=>setShowPositions(v=>!v)}>{t(showPositions?'storageZones.showZoneList':'storageZones.showPositionMap')}</Button>}
      {hasPositions&&showPositions?<PositionBranch node={buildStoragePositionMap(model.groups)} t={t} unitLabel={unitLabel} detailPath={detailPath}/>:model.groups.length ? <div className="grid gap-2 sm:grid-cols-2">
        {model.groups.map(zone => <StorageZoneCard key={zone.key} zone={zone} unitLabel={unitLabel} detailPath={detailPath} t={t} />)}
      </div> : <p className="text-sm text-muted-foreground">{t('storageZones.noAssigned')}</p>}
    </section>
  );
}
