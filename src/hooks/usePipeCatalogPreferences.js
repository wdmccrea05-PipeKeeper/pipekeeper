import {useMemo} from 'react';
import {useQuery} from '@tanstack/react-query';
import {getCanonicalUserProfile} from '@/utils/getCanonicalUserProfile';
import {catalogPreferences} from '@/lib/collection/pipeCatalogPreferences';
export function usePipeCatalogPreferences(user, provided) {
  const query=useQuery({queryKey:['canonical-profile',user?.id||user?.email],queryFn:()=>getCanonicalUserProfile({userId:user?.id,userEmail:user?.email}),enabled:!!(user?.email||user?.id),staleTime:10000});
  return useMemo(()=>catalogPreferences(user,query.data?.profile||provided),[user,query.data?.profile,provided]);
}
