// Documented occupancy, not a guessed physical layout.
export function storageOccupancy(zone){
 const units=zone?.units,capacity=zone?.capacity;
 if(!Number.isFinite(units)||units<0||!Number.isFinite(capacity)||capacity<=0)return {status:'unknown',percent:null,remaining:null};
 const percent=units/capacity*100;
 return {status:units>capacity?'over':zone.unknown>0?'partial':'documented',percent,remaining:zone.unknown>0?null:Math.max(0,capacity-units)};
}
