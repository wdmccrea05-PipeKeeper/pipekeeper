import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/components/hooks/useCurrentUser';
import { useTranslation } from '@/components/i18n/safeTranslation';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, Search, Grid3X3, List, Cigarette, SortAsc, Filter, Package2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import CigarKeeperModuleNav from '@/components/modules/CigarKeeperModuleNav';
import CigarCard from '@/components/cigars/CigarCard';
import CigarListItem from '@/components/cigars/CigarListItem';
import CigarForm from '@/components/cigars/CigarForm';
import AddCigarModal from '@/components/cigars/AddCigarModal';
import { QUERY_KEYS, STALE_TIME } from '@/lib/queryKeys';
import HumidorManager from '@/components/cigars/HumidorManager';
import { readOwnedStorageRecords, requireOwnedStorageRecord, buildHumidorAssignmentPatch } from '@/lib/collection/storageScope';
import { matchesPreset, presetLabel } from '@/lib/cigars/cigarDocumentation';
import { logStorageChange } from '@/lib/cigars/logStorageChange';
import CollectorGridView from '@/components/ui/CollectorGridView';
import { useCurrency } from '@/lib/currency/useCurrency';
import { CIGAR_STRENGTH_VALUES, formatCigarStrengthLabel } from '@/platform/cigarCatalog';
import { calculateCigarValue } from '@/utils/cigarValuation';
import {
  NOT_FOR_ME_FLAGS_PATCH,
  getCigarQuickActionPatch,
  getCigarQuickActionSuccessMessage,
  normalizeCigarQuickAction,
} from '@/platform/cigarQuickActions';
import { getAvailableQuantity } from '@/platform/cigarInventory';
import { sortByLabel } from '@/lib/sorting/alphabetical';

const TABS = ['collection', 'humidors', 'wishlist', 'shopping', 'restock'];
const RECENTLY_SMOKED_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
// Cap per-list session fetch to keep collection filtering responsive on large accounts.
const MAX_CIGAR_LIST_SESSIONS = 1000;

function getRecentSmokingCutoff() {
  return Date.now() - (MS_PER_DAY * RECENTLY_SMOKED_DAYS);
}

function sortCigars(cigars, sortBy, { lastSmokedByCigarId = {} } = {}) {
  return [...cigars].sort((a, b) => {
    if (sortBy === 'highest_rated') {
      return Number(b?.rating || 0) - Number(a?.rating || 0);
    }
    if (sortBy === 'recently_smoked') {
      const aDate = lastSmokedByCigarId[a.id] || 0;
      const bDate = lastSmokedByCigarId[b.id] || 0;
      return bDate - aDate;
    }
    const aVal = a[sortBy] ?? '';
    const bVal = b[sortBy] ?? '';
    if (typeof aVal === 'number' && typeof bVal === 'number') return bVal - aVal;
    return String(aVal).localeCompare(String(bVal), undefined, { sensitivity: 'base', numeric: true });
  });
}

function matchesSearch(cigar, q) {
  if (!q) return true;
  const haystack = [
    cigar.name,
    cigar.brand,
    cigar.vitola,
    cigar.wrapper,
    cigar.line,
    cigar.country_of_origin,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q.toLowerCase().trim());
}

function TabButton({ label, active, badge, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 whitespace-nowrap"
      style={{
        background: active ? 'rgba(140,107,63,0.35)' : 'rgba(255,255,255,0.04)',
        border: active ? '1px solid rgba(140,107,63,0.5)' : '1px solid rgba(140,107,63,0.18)',
        color: active ? '#F5F1E7' : 'rgba(224,216,200,0.7)',
      }}
    >
      {label}
      {badge > 0 && (
        <span
          className="text-xs px-1.5 py-0.5 rounded-full font-semibold"
          style={{
            background: 'rgba(140,107,63,0.4)',
            color: '#D4A574',
          }}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

function CigarsInner() {
  const { t } = useTranslation();
  const location = useLocation();
  const { user, authAccount } = useCurrentUser();
  const queryClient = useQueryClient();
  // Subscribe to currency context so value displays re-render when currency changes
  useCurrency();

  const TAB_LABELS = {
    collection: t('cigars.tabCollection'),
    humidors: t('cigars.tabHumidors'),
    wishlist: t('cigars.tabWishlist'),
    shopping: t('cigars.tabShopping', 'Shopping List'),
    restock: t('cigars.tabRestock'),
  };

  const SORT_OPTIONS = [
    { value: 'name', label: t('cigars.sortName') },
    { value: 'brand', label: t('cigars.sortBrand') },
    { value: 'highest_rated', label: t('cigars.sortHighestRated', 'Highest Rated') },
    { value: 'recently_smoked', label: t('cigars.sortRecentlySmoked', 'Recently Smoked') },
    { value: 'created_date', label: t('cigars.sortAddedDate') },
    { value: 'estimated_value', label: t('cigars.sortValue') },
    { value: 'quantity', label: t('cigars.sortQuantity') },
  ];

  const searchParams = new URLSearchParams(location.search);
  const actionParam = searchParams.get('action');
  const tabParam = searchParams.get('tab');
  const presetParam = searchParams.get('preset') || '';
  const humidorParam = searchParams.get('humidor') || '';
  const conditionParam = searchParams.get('condition') || '';
  const queryParam = searchParams.get('q') || '';

  const [activeTab, setActiveTab] = useState(tabParam || 'collection');
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('cigarsViewMode') || 'grid');
  const [search, setSearch] = useState(queryParam);
  const [sortBy, setSortBy] = useState('name');
  const [filterBody, setFilterBody] = useState('');
  const [filterStrength, setFilterStrength] = useState('');
  const [filterOrigin, setFilterOrigin] = useState('');
  const [filterHumidor, setFilterHumidor] = useState(humidorParam);
  const [filterPreset, setFilterPreset] = useState(presetParam);
  const [filterCondition, setFilterCondition] = useState(conditionParam);
  const [filterFavoritesOnly, setFilterFavoritesOnly] = useState(false);
  const [filterLowStockOnly, setFilterLowStockOnly] = useState(false);
  const [filterRecentlySmokedOnly, setFilterRecentlySmokedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [addFlowOpen, setAddFlowOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingCigar, setEditingCigar] = useState(null);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignTargetCigar, setAssignTargetCigar] = useState(null);
  const [assignHumidorId, setAssignHumidorId] = useState('unassigned');
  const [bulkAssignHumidorId, setBulkAssignHumidorId] = useState('unassigned');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedCigarIds, setSelectedCigarIds] = useState([]);
  const [displayMode, setDisplayMode] = useState(() => {
    return localStorage.getItem('cigarsDisplayMode') === 'collector';
  });
  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    localStorage.setItem('cigarsViewMode', mode);
  };

  useEffect(() => {
    if (actionParam === 'add') {
      setActiveTab('collection');
      setAddFlowOpen(true);
    }
    if (tabParam && TABS.includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [actionParam, tabParam]);

  const { data: cigars = [], isLoading, isError: cigarsError, refetch: refetchCigars } = useQuery({
    queryKey: [...QUERY_KEYS.cigars(user?.email), 'owned-storage', authAccount?.id],
    queryFn: () => readOwnedStorageRecords(base44.entities.Cigar, authAccount),
    enabled: !!user?.email && !!authAccount?.id,
    staleTime: STALE_TIME.COLLECTION,
    refetchOnMount: 'always',
  });

  const { data: humidors = [], isError: humidorsError } = useQuery({
    queryKey: [...QUERY_KEYS.humidors(user?.email), 'owned-storage', authAccount?.id],
    queryFn: () => readOwnedStorageRecords(base44.entities.HumidorLocation, authAccount, { ownerMode: 'email', sort: 'name' }),
    enabled: !!user?.email,
    staleTime: STALE_TIME.COLLECTION,
    refetchOnMount: 'always',
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ['cigar-sessions-for-list', user?.email],
    queryFn: async () => {
      if (!user?.email) return [];
      const result = await base44.entities.CigarSession.filter(
        { created_by: user?.email },
        '-date',
        MAX_CIGAR_LIST_SESSIONS
      ).catch(() => []);
      return Array.isArray(result) ? result : [];
    },
    enabled: !!user?.email,
    staleTime: 10000,
  });

  const sessionsByCigarId = useMemo(() => {
    return sessions.reduce((acc, session) => {
      if (!session?.cigar_id || session?.is_out_of_collection) return acc;
      if (!acc[session.cigar_id]) acc[session.cigar_id] = [];
      acc[session.cigar_id].push(session);
      return acc;
    }, {});
  }, [sessions]);

  const lastSmokedByCigarId = useMemo(() => {
    return Object.entries(sessionsByCigarId).reduce((acc, [cigarId, linkedSessions]) => {
      const newest = linkedSessions.reduce((latest, session) => {
        const timestamp = session?.date ? new Date(session.date).getTime() : 0;
        return Number.isFinite(timestamp) && timestamp > latest ? timestamp : latest;
      }, 0);
      if (newest > 0) acc[cigarId] = newest;
      return acc;
    }, {});
  }, [sessionsByCigarId]);

  const { data: cigarRatings = [] } = useQuery({
    queryKey: QUERY_KEYS.cigarRatings(user?.email),
    queryFn: async () => {
      if (!user?.email) return [];
      const result = await base44.entities.CigarRating.filter(
        { created_by: user.email },
        '-rated_at',
        1000
      ).catch(() => []);
      return Array.isArray(result) ? result : [];
    },
    enabled: !!user?.email,
    staleTime: STALE_TIME.COLLECTION,
  });

  const ratingsByCigarId = useMemo(
    () =>
      cigarRatings.reduce((acc, rating) => {
        if (rating?.cigar_id) acc[rating.cigar_id] = true;
        return acc;
      }, {}),
    [cigarRatings]
  );

  const origins = useMemo(() => {
    const set = new Set(cigars.map((c) => c.country_of_origin).filter(Boolean));
    return Array.from(set).sort();
  }, [cigars]);
  const sortedHumidors = useMemo(
    () => sortByLabel(humidors || [], (item) => item?.name || ''),
    [humidors]
  );

  const filteredCigars = useMemo(() => {
    let list = cigars;

    if (activeTab === 'wishlist') {
      list = list.filter((c) => c.wishlist);
    } else if (activeTab === 'shopping') {
      list = list.filter((c) => c.shopping_list);
    } else if (activeTab === 'restock') {
      list = list.filter((c) => c.restock_flag);
    }

    if (search) list = list.filter((c) => matchesSearch(c, search));
    if (filterBody) list = list.filter((c) => c.body === filterBody);
    if (filterStrength) list = list.filter((c) => c.strength === filterStrength);
    if (filterOrigin) list = list.filter((c) => c.country_of_origin === filterOrigin);
    if (filterHumidor) list = list.filter((c) => c.humidor_id === filterHumidor);
    if (filterCondition) list = list.filter((c) => c.condition === filterCondition);
    if (filterPreset) list = list.filter((c) => matchesPreset(c, filterPreset, { ratingsByCigarId }));
    if (filterFavoritesOnly) list = list.filter((c) => c.is_favorite);
    if (filterLowStockOnly) {
      list = list.filter((c) => {
        const quantity = getAvailableQuantity(c);
        const threshold = Number(c?.restock_threshold || 3);
        return quantity > 0 && quantity <= threshold;
      });
    }
    if (filterRecentlySmokedOnly) {
      const recentCutoff = getRecentSmokingCutoff();
      list = list.filter((c) => (lastSmokedByCigarId[c.id] || 0) >= recentCutoff);
    }

    return sortCigars(list, sortBy, { lastSmokedByCigarId });
  }, [
    cigars,
    activeTab,
    search,
    sortBy,
    filterBody,
    filterStrength,
    filterOrigin,
    filterHumidor,
    filterCondition,
    filterPreset,
    ratingsByCigarId,
    filterFavoritesOnly,
    filterLowStockOnly,
    filterRecentlySmokedOnly,
    lastSmokedByCigarId,
  ]);

  const wishlistCount = useMemo(() => cigars.filter((c) => c.wishlist).length, [cigars]);
  const shoppingCount = useMemo(() => cigars.filter((c) => c.shopping_list).length, [cigars]);
  const restockCount = useMemo(() => cigars.filter((c) => c.restock_flag).length, [cigars]);

  const handleToggleFavorite = async (cigar) => {
    await handleQuickAction(cigar, 'toggle_favorite');
  };

  const handleFormSubmit = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cigars(user?.email) });
    setEditDialogOpen(false);
    setEditingCigar(null);
  };

  const invalidateCigars = () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cigars(user?.email) });
  };

  const updateCigarInCache = (cigarId, patch) => {
    queryClient.setQueryData([...QUERY_KEYS.cigars(user?.email), 'owned-storage', authAccount?.id], (prev = []) =>
      Array.isArray(prev)
        ? prev.map((c) => (c.id === cigarId ? { ...c, ...patch } : c))
        : prev
    );
    if (editingCigar?.id === cigarId) {
      setEditingCigar((prev) => (prev ? { ...prev, ...patch } : prev));
    }
  };

  const openAssignHumidorDialog = (cigar) => {
    if (!cigar?.id) return;
    setAssignTargetCigar(cigar);
    setAssignHumidorId(cigar.humidor_id || 'unassigned');
    setAssignDialogOpen(true);
  };

  const handleAssignHumidor = async () => {
    if (!assignTargetCigar?.id) return;
    const humidorId = assignHumidorId === 'unassigned' ? null : assignHumidorId;
    try {
      const current = await requireOwnedStorageRecord(base44.entities.Cigar, authAccount, assignTargetCigar.id);
      const destination = humidorId ? await requireOwnedStorageRecord(base44.entities.HumidorLocation, authAccount, humidorId, 'email') : null;
      const patch = buildHumidorAssignmentPatch(current, humidorId);
      await base44.entities.Cigar.update(current.id, patch);
      updateCigarInCache(current.id, patch);
      if ((current.humidor_id || null) !== humidorId) await logStorageChange({
        cigar: current,
        fromHumidor: humidors.find((h) => h.id === current.humidor_id) || null,
        toHumidor: destination,
        actorEmail: user?.email,
      }).catch(() => null);
      invalidateCigars();
      setAssignDialogOpen(false);
      setAssignTargetCigar(null);
      toast.success(t('cigars.humidorAssigned', 'Humidor assignment updated'));
    } catch {
      toast.error(t('cigars.humidorAssignFailed', 'Failed to assign humidor'));
    }
  };

  const handleQuickAction = async (cigar, action) => {
    if (!cigar?.id) return;
    const normalizedAction = normalizeCigarQuickAction(action);
    try {
      const patch = getCigarQuickActionPatch(cigar, action);
      if (!patch) return;
      await base44.entities.Cigar.update(cigar.id, { ...patch, created_by: cigar.created_by || user?.email });
      updateCigarInCache(cigar.id, patch);
      invalidateCigars();
      toast.success(getCigarQuickActionSuccessMessage(normalizedAction, cigar, patch));
    } catch {
      toast.error(t('cigars.actionFailed', 'Failed to apply action'));
    }
  };

  const toggleCigarSelection = (cigar) => {
    if (!cigar?.id) return;
    setSelectedCigarIds((prev) =>
      prev.includes(cigar.id) ? prev.filter((id) => id !== cigar.id) : [...prev, cigar.id]
    );
  };

  const selectedCigars = useMemo(
    () => cigars.filter((c) => selectedCigarIds.includes(c.id)),
    [cigars, selectedCigarIds]
  );

  const cigarIdSet = useMemo(() => new Set(cigars.map((c) => c.id)), [cigars]);

  useEffect(() => {
    setSelectedCigarIds((prev) => prev.filter((id) => cigarIdSet.has(id)));
  }, [cigarIdSet]);

  const handleBulkAction = async (action, humidorId = null) => {
    if (!selectedCigarIds.length) return;
    try {
      if (action === 'delete') {
        const count = selectedCigarIds.length;
        if (!window.confirm(`Delete ${count} cigar${count === 1 ? '' : 's'}? This cannot be undone.`)) return;
        await Promise.all(selectedCigarIds.map((id) => base44.entities.Cigar.delete(id)));
      } else {
        const destination = action === 'assign_humidor' && humidorId
          ? await requireOwnedStorageRecord(base44.entities.HumidorLocation, authAccount, humidorId, 'email') : null;
        const targets = action === 'assign_humidor'
          ? await readOwnedStorageRecords(base44.entities.Cigar, authAccount, { where: { id: { $in: selectedCigarIds } } })
          : selectedCigars;
        if (action === 'assign_humidor' && targets.length !== selectedCigarIds.length) throw new Error('Missing selected storage records');
        const patches = targets.map((cigar) => {
          if (action === 'assign_humidor') {
            return { id: cigar.id, patch: buildHumidorAssignmentPatch(cigar, humidorId) };
          }
          if (action === 'wishlist') return { id: cigar.id, patch: { wishlist: true } };
          if (action === 'shopping') return { id: cigar.id, patch: { shopping_list: true } };
          if (action === 'restock') return { id: cigar.id, patch: { restock_flag: true } };
          if (action === 'clear_flags') return { id: cigar.id, patch: { wishlist: false, shopping_list: false, restock_flag: false, ...NOT_FOR_ME_FLAGS_PATCH } };
          return null;
        }).filter(Boolean);
        await Promise.all(patches.map(async ({ id, patch }) => {
          if (action !== 'assign_humidor') return base44.entities.Cigar.update(id, { ...patch, created_by: (cigars.find(c => c.id === id)?.created_by) || user?.email });
          const current = targets.find(cigar => cigar.id === id);
          await base44.entities.Cigar.update(id, patch);
          if ((current.humidor_id || null) !== (humidorId || null)) await logStorageChange({
            cigar: current, fromHumidor: humidors.find(h => h.id === current.humidor_id) || null,
            toHumidor: destination, actorEmail: user?.email,
          }).catch(() => null);
        }));
      }
      setSelectedCigarIds([]);
      setSelectMode(false);
      invalidateCigars();
      toast.success(t('cigars.bulkApplied', 'Bulk action applied'));
    } catch {
      invalidateCigars();
      toast.error(t('cigars.bulkFailed', 'Failed to apply bulk action'));
    }
  };

  const selectedCount = selectedCigarIds.length;

  const openAdd = () => {
    setAddFlowOpen(true);
  };

  return (
    <div className="space-y-6 text-[#F5F1E7] px-4 md:px-0">
      <CigarKeeperModuleNav currentPageName="Cigars" onLogSession={undefined} />

      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold" style={{ fontFamily: "'Georgia', serif" }}>
            {t('cigars.collection')}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'rgba(224,216,200,0.65)' }}>
          {cigars.length} {t('cigars.inCollection')}
          </p>
        </div>
        <Button
          onClick={openAdd}
          style={{
            background: 'linear-gradient(135deg, rgba(140,107,63,1), rgba(100,74,45,1))',
            color: '#F5F1E7',
          }}
        >
          <Plus className="w-4 h-4 mr-2" />
          {t('cigars.addCigar')}
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <TabButton
            key={tab}
            label={TAB_LABELS[tab]}
            active={activeTab === tab}
            badge={
              tab === 'wishlist'
                ? wishlistCount
                : tab === 'shopping'
                ? shoppingCount
                : tab === 'restock'
                ? restockCount
                : tab === 'collection'
                ? cigars.length
                : 0
            }
            onClick={() => setActiveTab(tab)}
          />
        ))}
      </div>

      {(filterPreset || filterCondition || humidorParam) && activeTab === 'collection' && (
        <div
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2"
          style={{ background: 'rgba(180,140,75,0.1)', border: '1px solid rgba(180,140,75,0.25)' }}
        >
          <span className="text-xs" style={{ color: '#E0D8C8' }}>
            {filterPreset
              ? presetLabel(filterPreset) || filterPreset
              : filterCondition
                ? `${t('cigars.condition', 'Condition')}: ${filterCondition}`
                : `${t('cigars.filterHumidor')} ${humidors.find((h) => h.id === filterHumidor)?.name || ''}`}
          </span>
          <button
            type="button"
            className="ml-auto text-xs underline"
            style={{ color: '#D4A574' }}
            onClick={() => {
              setFilterPreset('');
              setFilterCondition('');
              setFilterHumidor('');
            }}
          >
            {t('common.clear', 'Clear')}
          </button>
        </div>
      )}

      {activeTab === 'humidors' ? (
        cigarsError ? <div className="space-y-2"><p role="alert">{t('storageZones.loadError')}</p><Button onClick={() => refetchCigars()}>{t('common.retry')}</Button></div>
          : isLoading ? <p role="status">{t('common.loading')}</p>
          : <HumidorManager cigars={cigars} focusHumidorId={humidorParam} onChanged={invalidateCigars} />
      ) : (
        <>
          {/* Search + sort + view controls */}
          <div className="flex flex-wrap gap-2 items-center">
            <div
              className="flex items-center gap-2 rounded-xl px-3 py-2 flex-1 min-w-[180px]"
              style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(140,107,63,0.2)',
              }}
            >
              <Search className="w-4 h-4 shrink-0" style={{ color: 'rgba(224,216,200,0.5)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('cigars.searchPlaceholder')}
                className="bg-transparent outline-none text-sm w-full"
                style={{ color: '#F5F1E7' }}
              />
            </div>

            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger
                className="w-full sm:w-44 h-9"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(140,107,63,0.2)',
                  color: '#F5F1E7',
                }}
              >
                <SortAsc className="w-3.5 h-3.5 mr-1.5" style={{ color: 'rgba(224,216,200,0.5)' }} />
                <SelectValue />
              </SelectTrigger>
              <SelectContent style={{ background: 'rgba(25,17,11,0.98)', border: '1px solid rgba(140,107,63,0.35)' }}>
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
                className="px-3 py-2 rounded-xl text-sm flex items-center gap-1.5 transition-all min-w-[96px] justify-center"
              style={{
                background: showFilters ? 'rgba(140,107,63,0.3)' : 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(140,107,63,0.2)',
                color: 'rgba(224,216,200,0.8)',
              }}
            >
              <Filter className="w-4 h-4" />
              {t('common.filter')}
            </button>

            <div
              className="flex rounded-xl overflow-hidden min-w-[86px]"
              style={{ border: '1px solid rgba(140,107,63,0.2)' }}
            >
              {['grid', 'list'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleViewModeChange(mode)}
                  className="px-3 py-2"
                  style={{
                    background: viewMode === mode ? 'rgba(140,107,63,0.25)' : 'rgba(255,255,255,0.03)',
                    color: '#F5F1E7',
                  }}
                >
                  {mode === 'grid' ? <Grid3X3 className="w-4 h-4" /> : <List className="w-4 h-4" />}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const newMode = !displayMode;
                setDisplayMode(newMode);
                localStorage.setItem('cigarsDisplayMode', newMode ? 'collector' : 'standard');
              }}
              className="px-3 py-2 rounded-xl text-sm transition-all"
              style={{
                background: displayMode ? 'rgba(140,107,63,0.25)' : 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(140,107,63,0.2)',
                color: displayMode ? 'rgba(140, 107, 63, 1)' : 'rgba(224, 216, 200, 0.7)',
              }}
              title={t('cigars.collectorDisplayMode', 'Collector Display Mode')}
            >
              <Package2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !selectMode;
                if (next && displayMode) {
                  setDisplayMode(false);
                  localStorage.setItem('cigarsDisplayMode', 'standard');
                }
                setSelectMode(next);
                if (!next) {
                  setSelectedCigarIds([]);
                  setBulkAssignHumidorId('unassigned');
                }
              }}
              className="px-3 py-2 rounded-xl text-sm transition-all"
              style={{
                background: selectMode ? 'rgba(140,107,63,0.25)' : 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(140,107,63,0.2)',
                color: selectMode ? '#F5F1E7' : 'rgba(224,216,200,0.7)',
              }}
            >
              {selectMode ? 'Done' : 'Select'}
            </button>
          </div>

          {selectMode && (
            <div
              className="rounded-xl p-3 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(140,107,63,0.2)' }}
            >
              <span className="text-sm text-[#E0D8C8]/80 min-w-24 col-span-2 sm:col-span-1">
                {t('cigars.selectedCount', { defaultValue: '{{count}} selected', count: selectedCount })}
              </span>
              <Button size="sm" variant="outline" disabled={!selectedCount} onClick={() => handleBulkAction('wishlist')}>{t('cigars.bulkWishlist', 'Wishlist')}</Button>
              <Button size="sm" variant="outline" disabled={!selectedCount} onClick={() => handleBulkAction('shopping')}>{t('cigars.bulkShopping', 'Shopping')}</Button>
              <Button size="sm" variant="outline" disabled={!selectedCount} onClick={() => handleBulkAction('restock')}>{t('cigars.bulkRestock', 'Restock')}</Button>
              <Button size="sm" variant="outline" disabled={!selectedCount} onClick={() => handleBulkAction('clear_flags')}>{t('cigars.bulkClearFlags', 'Clear Flags')}</Button>
              <Select
                value={bulkAssignHumidorId || 'unassigned'}
                onValueChange={setBulkAssignHumidorId}
              >
                <SelectTrigger className="w-full sm:w-44 h-8 text-xs col-span-2 sm:col-span-1">
                  <SelectValue placeholder={t('cigars.assignHumidor', 'Assign Humidor')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">{t('cigars.assignUnassigned', 'Assign: Unassigned')}</SelectItem>
                  {sortedHumidors.map((h) => (
                    <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedCount}
                onClick={() => handleBulkAction('assign_humidor', bulkAssignHumidorId === 'unassigned' ? null : bulkAssignHumidorId)}
              >
                {t('cigars.assign', 'Assign')}
              </Button>
              <Button size="sm" variant="outline" disabled={!selectedCount} onClick={() => handleBulkAction('delete')} style={{ color: '#E05555' }}>
                {t('common.delete')}
              </Button>
            </div>
          )}

          {/* Filters panel */}
          {showFilters && (
            <div
              className="rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              style={{
                background: 'rgba(40,28,18,0.7)',
                border: '1px solid rgba(140,107,63,0.2)',
              }}
            >
              <div>
                <label className="text-xs uppercase tracking-wider mb-1 block" style={{ color: 'rgba(224,216,200,0.55)' }}>
                  {t('cigars.filterBody')}
                </label>
                <Select value={filterBody || 'all'} onValueChange={(v) => setFilterBody(v === 'all' ? '' : v)}>
                  <SelectTrigger className="h-8 text-xs" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(140,107,63,0.2)', color: '#F5F1E7' }}>
                    <SelectValue placeholder={t('cigars.filterAny')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('cigars.filterAny')}</SelectItem>
                    {CIGAR_STRENGTH_VALUES.map((o) => <SelectItem key={o} value={o}>{formatCigarStrengthLabel(o)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs uppercase tracking-wider mb-1 block" style={{ color: 'rgba(224,216,200,0.55)' }}>
                  {t('cigars.filterStrength')}
                </label>
                <Select value={filterStrength || 'all'} onValueChange={(v) => setFilterStrength(v === 'all' ? '' : v)}>
                  <SelectTrigger className="h-8 text-xs" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(140,107,63,0.2)', color: '#F5F1E7' }}>
                    <SelectValue placeholder={t('cigars.filterAny')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('cigars.filterAny')}</SelectItem>
                    {CIGAR_STRENGTH_VALUES.map((o) => <SelectItem key={o} value={o}>{formatCigarStrengthLabel(o)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs uppercase tracking-wider mb-1 block" style={{ color: 'rgba(224,216,200,0.55)' }}>
                  {t('cigars.filterOrigin')}
                </label>
                <Select value={filterOrigin || 'all'} onValueChange={(v) => setFilterOrigin(v === 'all' ? '' : v)}>
                  <SelectTrigger className="h-8 text-xs" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(140,107,63,0.2)', color: '#F5F1E7' }}>
                    <SelectValue placeholder={t('cigars.filterAny')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('cigars.filterAny')}</SelectItem>
                    {origins.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs uppercase tracking-wider mb-1 block" style={{ color: 'rgba(224,216,200,0.55)' }}>
                  {t('cigars.filterHumidor')}
                </label>
                <Select value={filterHumidor || 'all'} onValueChange={(v) => setFilterHumidor(v === 'all' ? '' : v)}>
                  <SelectTrigger className="h-8 text-xs" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(140,107,63,0.2)', color: '#F5F1E7' }}>
                    <SelectValue placeholder={t('cigars.filterAny')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('cigars.filterAny')}</SelectItem>
                    {sortedHumidors.map((h) => <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs uppercase tracking-wider mb-1 block" style={{ color: 'rgba(224,216,200,0.55)' }}>
                  {t('cigars.filterFavorites', 'Favorites')}
                </label>
                <Select value={filterFavoritesOnly ? 'favorites' : 'all'} onValueChange={(v) => setFilterFavoritesOnly(v === 'favorites')}>
                  <SelectTrigger className="h-8 text-xs" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(140,107,63,0.2)', color: '#F5F1E7' }}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('cigars.filterAny')}</SelectItem>
                    <SelectItem value="favorites">{t('cigars.favoritesOnly', 'Favorites only')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs uppercase tracking-wider mb-1 block" style={{ color: 'rgba(224,216,200,0.55)' }}>
                  {t('cigars.filterStock', 'Stock')}
                </label>
                <Select value={filterLowStockOnly ? 'low' : 'all'} onValueChange={(v) => setFilterLowStockOnly(v === 'low')}>
                  <SelectTrigger className="h-8 text-xs" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(140,107,63,0.2)', color: '#F5F1E7' }}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('cigars.filterAny')}</SelectItem>
                    <SelectItem value="low">{t('cigars.lowStockOnly', 'Low stock only')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs uppercase tracking-wider mb-1 block" style={{ color: 'rgba(224,216,200,0.55)' }}>
                  {t('cigars.filterSessions', 'Sessions')}
                </label>
                <Select value={filterRecentlySmokedOnly ? 'smoked' : 'all'} onValueChange={(v) => setFilterRecentlySmokedOnly(v === 'smoked')}>
                  <SelectTrigger className="h-8 text-xs" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(140,107,63,0.2)', color: '#F5F1E7' }}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('cigars.filterAny')}</SelectItem>
                    <SelectItem value="smoked">{t('cigars.recentlySmokedOnly', 'Recently smoked')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {(search || filterBody || filterStrength || filterOrigin || filterHumidor || filterFavoritesOnly || filterLowStockOnly || filterRecentlySmokedOnly) && (
            <div className="flex flex-wrap gap-1.5">
              {filterBody && <span className="px-2 py-1 rounded-full text-xs" style={{ background: 'rgba(180,140,75,0.18)', color: '#E0D8C8' }}>{t('cigars.filterBody')} {formatCigarStrengthLabel(filterBody)}</span>}
              {filterStrength && <span className="px-2 py-1 rounded-full text-xs" style={{ background: 'rgba(180,140,75,0.18)', color: '#E0D8C8' }}>{t('cigars.filterStrength')} {formatCigarStrengthLabel(filterStrength)}</span>}
              {filterOrigin && <span className="px-2 py-1 rounded-full text-xs" style={{ background: 'rgba(180,140,75,0.18)', color: '#E0D8C8' }}>{t('cigars.filterOrigin')} {filterOrigin}</span>}
              {filterHumidor && <span className="px-2 py-1 rounded-full text-xs" style={{ background: 'rgba(180,140,75,0.18)', color: '#E0D8C8' }}>{t('cigars.filterHumidor')} {(humidors.find((h) => h.id === filterHumidor)?.name) || t('cigars.assigned', 'Assigned')}</span>}
              {filterFavoritesOnly && <span className="px-2 py-1 rounded-full text-xs" style={{ background: 'rgba(180,140,75,0.18)', color: '#E0D8C8' }}>{t('cigars.filterFavorites', 'Favorites')}</span>}
              {filterLowStockOnly && <span className="px-2 py-1 rounded-full text-xs" style={{ background: 'rgba(180,140,75,0.18)', color: '#E0D8C8' }}>{t('cigars.filterLowStock', 'Low stock')}</span>}
              {filterRecentlySmokedOnly && <span className="px-2 py-1 rounded-full text-xs" style={{ background: 'rgba(180,140,75,0.18)', color: '#E0D8C8' }}>{t('cigars.filterRecentlySmoked', 'Recently smoked')}</span>}
            </div>
          )}

          {/* Results count */}
          {(search || filterBody || filterStrength || filterOrigin || filterHumidor || filterFavoritesOnly || filterLowStockOnly || filterRecentlySmokedOnly) && (
            <p className="text-sm" style={{ color: 'rgba(224,216,200,0.55)' }}>
              {filteredCigars.length} {filteredCigars.length !== 1 ? t('cigars.results') : t('cigars.result')}
            </p>
          )}

          {/* Content */}
          {cigarsError ? (
            <div className="space-y-2"><p role="alert">{t('storageZones.loadError')}</p><Button onClick={() => refetchCigars()}>{t('common.retry')}</Button></div>
          ) : isLoading ? (
            <p style={{ color: 'rgba(224,216,200,0.6)' }}>{t('common.loading')}</p>
          ) : filteredCigars.length === 0 ? (
            <div
              className="rounded-2xl p-10 text-center"
              style={{
                background: 'rgba(42,31,24,0.55)',
                border: '1px solid rgba(140,107,63,0.18)',
              }}
            >
              <Cigarette className="w-10 h-10 mx-auto mb-4" style={{ color: '#8C6B3F' }} />
              <p className="text-2xl font-semibold" style={{ color: '#F5F1E7' }}>
                {activeTab === 'wishlist'
                  ? t('cigars.noWishlist')
                  : activeTab === 'shopping'
                  ? t('cigars.noShopping', 'No shopping list cigars')
                  : activeTab === 'restock'
                  ? t('cigars.noRestock')
                  : t('cigars.noCigars')}
              </p>
              <p className="mt-2 text-sm" style={{ color: 'rgba(224,216,200,0.6)' }}>
                {activeTab === 'collection'
                  ? t('cigars.addFirstCigar')
                  : activeTab === 'wishlist'
                  ? t('cigars.markAsWishlist')
                  : activeTab === 'shopping'
                  ? t('cigars.markAsShopping', 'Mark cigars as shopping list to see them here')
                  : t('cigars.markAsRestock')}
              </p>
              {activeTab === 'collection' && (
                <Button className="mt-5" onClick={openAdd}>
                  {t('cigars.addFirstCigarBtn')}
                </Button>
              )}
            </div>
          ) : displayMode && viewMode === 'grid' ? (
            <CollectorGridView
              items={filteredCigars}
              getImage={(cigar) => cigar.photos?.[0]}
              getTitle={(cigar) => cigar.name}
              getSubtitle={(cigar) => [cigar.brand, cigar.vitola].filter(Boolean).join(' · ')}
              getValue={(cigar) => {
                const valuation = calculateCigarValue(cigar);
                return valuation.estimatedTotalValue || valuation.remainingCostBasis || 0;
              }}
              getIsFavorite={(cigar) => cigar.is_favorite}
              getKey={(cigar) => cigar.id}
              onToggleFavorite={(cigar) => handleToggleFavorite(cigar)}
              onClick={(cigar) => {
                setEditingCigar(cigar);
                setEditDialogOpen(true);
              }}
              onEdit={(cigar) => {
                setEditingCigar(cigar);
                setEditDialogOpen(true);
              }}
              columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              gap="gap-8"
            />
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {filteredCigars.map((cigar) => (
                <CigarCard
                  key={cigar.id}
                  cigar={cigar}
                  onToggleFavorite={handleToggleFavorite}
                  onQuickAction={handleQuickAction}
                  onEdit={(target) => {
                    setEditingCigar(target);
                    setEditDialogOpen(true);
                  }}
                  onDelete={async (target) => {
                    if (!target?.id) return;
                    if (!window.confirm(`Delete ${target.name || 'this cigar'}? This cannot be undone.`)) return;
                    try {
                      await base44.entities.Cigar.delete(target.id);
                      invalidateCigars();
                      toast.success(t('cigars.deleted', 'Cigar deleted'));
                    } catch {
                      toast.error(t('cigars.deleteFailed', 'Failed to delete cigar'));
                    }
                  }}
                  onAssignHumidor={openAssignHumidorDialog}
                  humidors={humidors}
                  selectMode={selectMode}
                  isSelected={selectedCigarIds.includes(cigar.id)}
                  onToggleSelect={toggleCigarSelection}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredCigars.map((cigar) => (
                <CigarListItem
                  key={cigar.id}
                  cigar={cigar}
                  onToggleFavorite={handleToggleFavorite}
                  onQuickAction={handleQuickAction}
                  onEdit={(target) => {
                    setEditingCigar(target);
                    setEditDialogOpen(true);
                  }}
                  onDelete={async (target) => {
                    if (!target?.id) return;
                    if (!window.confirm(`Delete ${target.name || 'this cigar'}? This cannot be undone.`)) return;
                    try {
                      await base44.entities.Cigar.delete(target.id);
                      invalidateCigars();
                      toast.success(t('cigars.deleted', 'Cigar deleted'));
                    } catch {
                      toast.error(t('cigars.deleteFailed', 'Failed to delete cigar'));
                    }
                  }}
                  onAssignHumidor={openAssignHumidorDialog}
                  humidors={humidors}
                  selectMode={selectMode}
                  isSelected={selectedCigarIds.includes(cigar.id)}
                  onToggleSelect={toggleCigarSelection}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Add / Edit dialog */}
      <AddCigarModal
        open={addFlowOpen}
        onClose={() => setAddFlowOpen(false)}
      />

      <Dialog
        open={assignDialogOpen}
        onOpenChange={(open) => {
          setAssignDialogOpen(open);
          if (!open) setAssignTargetCigar(null);
        }}
      >
        <DialogContent className="max-w-md" style={{ background: 'rgba(27,19,13,0.98)', border: '1px solid rgba(140,107,63,0.35)' }}>
          <DialogHeader>
            <DialogTitle style={{ color: '#F5F1E7', fontFamily: "'Georgia', serif" }}>
              {t('cigars.assignHumidor', 'Assign Humidor')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-[#E0D8C8]/70">
              {assignTargetCigar ? `${assignTargetCigar.brand || ''} ${assignTargetCigar.name || ''}`.trim() : ''}
            </p>
            <Select value={assignHumidorId || 'unassigned'} onValueChange={setAssignHumidorId}>
              <SelectTrigger>
                <SelectValue placeholder={t('cigars.selectHumidor', 'Select humidor')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">{t('cigars.unassigned', 'Unassigned')}</SelectItem>
                {sortedHumidors.map((h) => (
                  <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setAssignDialogOpen(false)}>{t('common.cancel')}</Button>
              {humidorsError && <p role="alert" className="text-sm">{t('storageZones.loadError')}</p>}
              <Button onClick={handleAssignHumidor} disabled={humidorsError && assignHumidorId !== 'unassigned'}>{t('common.save')}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit dialog — only opened when editing an existing cigar */}
      <Dialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setEditDialogOpen(false);
            setEditingCigar(null);
          }
        }}
      >
        <DialogContent
          className="max-w-2xl max-h-[90vh] overflow-y-auto"
          style={{
            background: 'linear-gradient(145deg, rgba(40,28,18,0.98), rgba(27,19,13,0.99))',
            border: '1px solid rgba(140,107,63,0.35)',
          }}
        >
          <DialogHeader>
            <DialogTitle style={{ color: '#F5F1E7', fontFamily: "'Georgia', serif" }}>
              {t('cigars.editCigar')}
            </DialogTitle>
          </DialogHeader>
          <CigarForm
            cigar={editingCigar || undefined}
            onSubmit={handleFormSubmit}
            onCancel={() => {
              setEditDialogOpen(false);
              setEditingCigar(null);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

// LockedModuleGuard is already applied by App.jsx's CigarReleaseRoute wrapper
export default function Cigars() {
  return <CigarsInner />;
}