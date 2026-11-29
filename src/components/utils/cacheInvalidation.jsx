/**
 * Standardized cache invalidation utilities
 * Ensures both root and scoped query keys are invalidated
 */
import { QUERY_KEYS } from '@/lib/queryKeys';

/**
 * Invalidate all queries for a specific entity type
 * Handles both root keys and user-scoped keys
 * 
 * @param {object} queryClient - React Query client instance
 * @param {string} entityType - Entity type (e.g., 'pipes', 'blends', 'tobacco')
 * @param {string} userEmail - Optional user email for scoped invalidation
 */
export function invalidateEntityQueries(queryClient, entityType, userEmail = null) {
  // Invalidate root key
  queryClient.invalidateQueries({ 
    predicate: (query) => query.queryKey[0] === entityType
  });
  
  // Also invalidate user-scoped if provided
  if (userEmail) {
    queryClient.invalidateQueries({ 
      queryKey: [entityType, userEmail] 
    });
  }
}

/**
 * Invalidate pipe-related queries
 */
export function invalidatePipeQueries(queryClient, userEmail = null) {
  if (userEmail) {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.pipes(userEmail) });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.pipeSummary(userEmail) });
  } else {
    invalidateEntityQueries(queryClient, 'pipes', userEmail);
  }
  invalidateEntityQueries(queryClient, 'pipe', userEmail);
  
  // Also invalidate related queries
  queryClient.invalidateQueries({ 
    predicate: (query) => {
      const key = query.queryKey[0];
      return key === 'pairing-matrix' || 
             key === 'collection-optimization' ||
             key === 'smoking-logs' ||
             key === 'smoking-logs-summary';
    }
  });
}

/**
 * Invalidate tobacco/blend-related queries
 */
export function invalidateBlendQueries(queryClient, userEmail = null) {
  if (userEmail) {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.blends(userEmail) });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.blendSummary(userEmail) });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.smokingLogsSummary(userEmail) });
  } else {
    invalidateEntityQueries(queryClient, 'blends', userEmail);
  }
  invalidateEntityQueries(queryClient, 'tobacco', userEmail);
  invalidateEntityQueries(queryClient, 'tobacco-blend', userEmail);
  invalidateEntityQueries(queryClient, 'tobacco-blends', userEmail);
  
  // Invalidate related queries (including pairing caches)
  queryClient.invalidateQueries({ 
    predicate: (query) => {
      const key = query.queryKey[0];
      return key === 'pairing-matrix' || 
             key === 'activePairings' ||
             key === 'pairingMatrix' ||
             key === 'tobacco-containers';
    }
  });
}

/**
 * Invalidate user profile queries
 */
export function invalidateProfileQueries(queryClient, userEmail = null) {
  invalidateEntityQueries(queryClient, 'user-profile', userEmail);
  invalidateEntityQueries(queryClient, 'current-user', userEmail);
  queryClient.invalidateQueries({ queryKey: ['current-user'] });
  // Invalidate public-profile and my-profile cache entries for this user
  if (userEmail) {
    queryClient.invalidateQueries({ queryKey: ['public-profile'] });
    for (const key of ['public-pipes','public-blends','public-logs','public-bottles','public-tasting-logs']) queryClient.invalidateQueries({ queryKey: [key] });
    queryClient.invalidateQueries({ queryKey: ['my-profile', userEmail] });
  }
  // Invalidate community discover tab profiles list
  queryClient.invalidateQueries({ queryKey: ['all-public-profiles'] });
  queryClient.invalidateQueries({ queryKey: ['all-collector-profiles'] });
  queryClient.invalidateQueries({ queryKey: ['community-search'] });
}

/**
 * Invalidate community-related queries
 */
export function invalidateCommunityQueries(queryClient, userEmail = null) {
  const communityKeys = [
    'public-profiles',
    'user-connections',
    'friendships',
    'messages',
    'comments',
    'abuse-reports'
  ];
  
  communityKeys.forEach(key => {
    invalidateEntityQueries(queryClient, key, userEmail);
  });
}

/**
 * Invalidate all AI-generated data
 */
export function invalidateAIQueries(queryClient, userEmail = null) {
  const aiKeys = [
    'pairing-matrix',
    'collection-optimization',
    'optimization-batch',
    'saved-pairings',
    'activePairings',
    'saved-optimization',
    'activeOptimization'
  ];
  
  aiKeys.forEach(key => {
    invalidateEntityQueries(queryClient, key, userEmail);
  });
}

/**
 * Complete cache refresh - use sparingly
 */
export function invalidateAllQueries(queryClient) {
  queryClient.invalidateQueries();
}