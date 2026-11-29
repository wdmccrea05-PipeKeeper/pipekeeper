import { communityProfileName, uniqueCommunityProfiles } from '@/components/community/profilePresentation';
import React, { useState } from 'react';
import { base44 } from "@/api/base44Client";
import { useNavigate } from "@/components/utils/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { safeUpdate } from "@/components/utils/safeUpdate";
import { invalidateProfileQueries } from "@/components/utils/cacheInvalidation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Calendar, Leaf, MessageSquare, Eye, Globe, Settings, Flag, ShieldOff, Star } from "lucide-react";
import { useCurrency } from "@/lib/currency/useCurrency";

function WhiskeyBottleIcon({ className, style }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M9 2h6v3l2 3v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8l2-3V2z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
      <path d="M7 13h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M9 2h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  );
}
import { createPageUrl } from "@/components/utils/createPageUrl";
import PipeShapeIcon from "@/components/pipes/PipeShapeIcon";
import CommentSection from "@/components/community/CommentSection";
import ImageModal from "@/components/ui/ImageModal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useTranslation } from "@/components/i18n/safeTranslation";
import { formatWeight } from "@/components/utils/localeFormatters";
import PrivateProfileGate from "@/components/community/PrivateProfileGate";
import {
  canSendFriendRequest,
  canViewProfile,
  hasPendingRequest,
  isModuleShared,
  normalizeCommunityPrivacy,
} from "@/components/utils/communityPrivacy";

const PIPE_IMAGE = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694956e18d119cc497192525/dd0287dd6_pipe_no_bg.png';

// Parse ISO date string as local calendar date to avoid UTC off-by-one
const formatLogDate = (dateStr) => {
  if (!dateStr) return '';
  try {
    const ymd = dateStr.split('T')[0];
    const [year, month, day] = ymd.split('-').map(Number);
    if (!year || !month || !day) return '';
    return new Date(year, month - 1, day).toLocaleDateString();
  } catch {
    return '';
  }
};

export default function PublicProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatFromBase } = useCurrency();
  const urlParams = new URLSearchParams(window.location.search);
  const profileEmail = urlParams.get('email');
  const isPreview = urlParams.get('preview') === 'true';
  const queryClient = useQueryClient();
  const [expandedImage, setExpandedImage] = React.useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [expandedPipeComments, setExpandedPipeComments] = useState({});
  const [expandedBlendComments, setExpandedBlendComments] = useState({});
  const [expandedLogComments, setExpandedLogComments] = useState({});

  const { data: currentUser } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
    staleTime: 5000,
    retry: 1,
  });

  const { data: profileOwner } = useQuery({
    queryKey: ['profile-owner-user', profileEmail],
    queryFn: async () => {
      try {
        const users = await base44.entities.User.filter({ email: profileEmail });
        return Array.isArray(users) ? users[0] : null;
      } catch (err) {
        console.error('Profile owner load error:', err);
        return null;
      }
    },
    enabled: !!profileEmail,
    retry: 1,
  });

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ['public-profile', profileEmail],
    queryFn: async () => {
      try {
        const profiles = await base44.entities.UserProfile.filter({ user_email: profileEmail });
        return uniqueCommunityProfiles(Array.isArray(profiles) ? profiles : profiles?.items)[0] ?? null;
      } catch (err) {
        console.error('Profile load error:', err);
        return null;
      }
    },
    enabled: !!profileEmail,
    retry: 1,
    staleTime: 0,
  });

  const { data: myProfile } = useQuery({
    queryKey: ['my-profile', currentUser?.email],
    queryFn: async () => {
      const rows = await base44.entities.UserProfile.filter({ user_email: currentUser?.email });
      return rows?.[0] || null;
    },
    enabled: !!currentUser?.email,
    retry: 1,
    staleTime: 30_000,
    gcTime: 60_000,
  });

  // Friendship link between the viewer and this collector decides whether a
  // private profile is opened in full or held behind the friends-only gate.
  const { data: profileFriendships = [] } = useQuery({
    queryKey: ['profile-friendship-link', currentUser?.email, profileEmail],
    queryFn: async () => {
      if (!currentUser?.email || !profileEmail) return [];
      const [sent, received] = await Promise.all([
        base44.entities.Friendship
          .filter({ requester_email: currentUser.email, recipient_email: profileEmail })
          .catch(() => []),
        base44.entities.Friendship
          .filter({ requester_email: profileEmail, recipient_email: currentUser.email })
          .catch(() => []),
      ]);
      return [...(sent || []), ...(received || [])];
    },
    enabled: !!currentUser?.email && !!profileEmail,
    staleTime: 10_000,
  });

  const privacy = normalizeCommunityPrivacy(profile);

  const viewerCanView = canViewProfile(profile, {
    viewerEmail: currentUser?.email,
    ownerEmail: profileEmail,
    friendships: profileFriendships,
  });

  // NOTE: Intentional sequential waterfall — pipes/blends/logs queries depend on
  // profile visibility being confirmed before loading private data, and each
  // collection is only fetched when that module is shared.
  const { data: pipes = [] } = useQuery({
    queryKey: ['public-pipes', profileEmail],
    queryFn: async () => {
      try {
        const result = await base44.entities.Pipe.filter({ created_by: profileEmail });
        return Array.isArray(result) ? result : [];
      } catch (err) {
        console.error('Public pipes load error:', err);
        return [];
      }
    },
    enabled: !!profileEmail && viewerCanView && isModuleShared(profile, "pipekeeper"),
    retry: 1,
    staleTime: 5000,
  });

  const { data: blends = [] } = useQuery({
    queryKey: ['public-blends', profileEmail],
    queryFn: async () => {
      try {
        const result = await base44.entities.TobaccoBlend.filter({ created_by: profileEmail });
        return Array.isArray(result) ? result : [];
      } catch (err) {
        console.error('Public blends load error:', err);
        return [];
      }
    },
    enabled: !!profileEmail && viewerCanView && isModuleShared(profile, "tobacco"),
    retry: 1,
    staleTime: 5000,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ['public-logs', profileEmail],
    queryFn: async () => {
      try {
        const result = await base44.entities.SmokingLog.filter({ created_by: profileEmail }, '-date', 20);
        return Array.isArray(result) ? result : [];
      } catch (err) {
        console.error('Public logs load error:', err);
        return [];
      }
    },
    enabled: !!profileEmail && viewerCanView && isModuleShared(profile, "pipekeeper"),
    retry: 1,
    staleTime: 5000,
  });

  const { data: bottles = [] } = useQuery({
    queryKey: ['public-bottles', profileEmail],
    queryFn: async () => {
      try {
        const result = await base44.entities.Bottle.filter({ created_by: profileEmail });
        return Array.isArray(result) ? result : [];
      } catch (err) {
        console.error('Public bottles load error:', err);
        return [];
      }
    },
    enabled: !!profileEmail && viewerCanView && isModuleShared(profile, "whiskeykeeper"),
    retry: 1,
    staleTime: 5000,
  });

  const { data: tastingLogs = [] } = useQuery({
    queryKey: ['public-tasting-logs', profileEmail],
    queryFn: async () => {
      try {
        const result = await base44.entities.TastingLog.filter({ created_by: profileEmail }, '-tasting_date', 20);
        return Array.isArray(result) ? result : [];
      } catch (err) {
        return [];
      }
    },
    enabled: !!profileEmail && viewerCanView && isModuleShared(profile, "whiskeykeeper"),
    retry: 1,
    staleTime: 5000,
  });

  const makePublicMutation = useMutation({
    mutationFn: (profileId) =>
      safeUpdate(
        'UserProfile',
        profileId,
        { is_public: true, profile_visibility: 'public' },
        currentUser?.email
      ),
    onSuccess: () => {
      invalidateProfileQueries(queryClient, profileEmail);
    },
  });

  const reportUserMutation = useMutation({
    mutationFn: (data) => base44.entities.AbuseReport.create(data),
    onSuccess: () => {
      setReportOpen(false);
      setReportReason('');
      toast.success(t("publicProfile.reportSubmitted"));
    },
    onError: () => toast.error(t("publicProfile.couldNotSubmitReport")),
  });

  const blockUserMutation = useMutation({
    mutationFn: async () => {
      if (!myProfile?.id || !profileEmail) return;
      const blocked = Array.isArray(myProfile.blocked_users) ? myProfile.blocked_users : [];
      const next = Array.from(new Set([...blocked, profileEmail]));
      await safeUpdate('UserProfile', myProfile.id, { blocked_users: next }, currentUser?.email);
    },
    onSuccess: () => {
      setBlockOpen(false);
      toast.success(t("publicProfile.userBlocked"));
      navigate(createPageUrl('Community'));
    },
    onError: () => toast.error(t("publicProfile.couldNotBlockUser")),
  });

  const isOwnProfile = currentUser?.email === profileEmail;

  const addFriendMutation = useMutation({
    mutationFn: () =>
      base44.entities.Friendship.create({
        requester_email: currentUser.email,
        recipient_email: profileEmail,
        status: 'pending',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['profile-friendship-link', currentUser?.email, profileEmail],
      });
      toast.success(t('communityPrivacy.requestSent', 'Friend request sent'));
    },
    onError: () => toast.error(t('communityPrivacy.requestFailed', 'Could not send the request')),
  });

  if (profileLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#242729] via-[#292c2e] to-[#242729] flex items-center justify-center">
        <div className="text-[#E0D8C8]">{t("common.loading")}</div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#242729] via-[#292c2e] to-[#242729] flex items-center justify-center">
        <Card className="bg-white/95 max-w-md">
          <CardContent className="p-8 text-center">
            <h2 className="text-xl font-semibold text-stone-800 mb-2">{t("publicProfile.profileNotFoundTitle")}</h2>
            <p className="text-stone-600 mb-4">{t("publicProfile.profileNotFoundDesc")}</p>
            <a href={createPageUrl('Community')}>
              <Button variant="outline">
                <ArrowLeft className="w-4 h-4 mr-2" />
                {t("publicProfile.backToCommunity")}
              </Button>
            </a>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Only the owner may use the preview view of a profile that is not public.
  const previewingOwn = isPreview && isOwnProfile;

  if (!viewerCanView && !previewingOwn) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#242729] via-[#292c2e] to-[#242729]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <a href={createPageUrl('Community')}>
            <Button variant="ghost" className="mb-6 text-[#e8d5b7] hover:text-[#e8d5b7]/80">
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t("publicProfile.backToCommunity")}
            </Button>
          </a>
          <PrivateProfileGate
            profile={profile}
            profileOwner={profileOwner}
            canRequest={
              !!currentUser?.email &&
              canSendFriendRequest(profile, {
                viewerEmail: currentUser.email,
                ownerEmail: profileEmail,
              })
            }
            requestPending={hasPendingRequest(profileFriendships, currentUser?.email, profileEmail)}
            onAddFriend={() => addFriendMutation.mutate()}
            isAdding={addFriendMutation.isPending}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#242729] via-[#292c2e] to-[#242729]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isPreview && isOwnProfile ? (
          <a href={createPageUrl('Profile')}>
            <Button variant="ghost" className="mb-6 text-[#e8d5b7] hover:text-[#e8d5b7]/80">
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t("publicProfile.backToProfileSettings")}
            </Button>
          </a>
        ) : (
          <a href={createPageUrl('Community')}>
            <Button variant="ghost" className="mb-6 text-[#e8d5b7] hover:text-[#e8d5b7]/80">
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t("publicProfile.backToCommunity")}
            </Button>
          </a>
        )}

        {/* Preview Banner */}
        {isPreview && isOwnProfile && (
          <Card className="bg-gradient-to-r from-amber-100 to-amber-50 border-amber-300 mb-6">
            <CardContent className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <Eye className="w-5 h-5 text-amber-700" />
                    <h3 className="font-semibold text-amber-900">{t("publicProfile.previewMode")}</h3>
                  </div>
                  <p className="text-sm text-amber-800 mb-3">
                    {t("publicProfile.previewDescription")}
                  </p>
                  <div className="flex items-start gap-3 p-3 bg-white/50 rounded-lg border border-amber-200">
                    <div className="text-amber-700 mt-0.5">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div className="flex-1 text-sm">
                      <p className="font-medium text-amber-900 mb-1">{t("publicProfile.whatWillBeShared")}</p>
                      <ul className="text-amber-800 space-y-1">
                        <li>• {t("publicProfile.displayNameBioPhoto")}</li>
                        <li>• {t("publicProfile.pipeCollectionWithPhotos")}</li>
                        <li>• {t("publicProfile.tobaccoCellarWithBlends")}</li>
                        <li>• {t("publicProfile.smokingSessionLogs")}</li>
                        {profile.allow_comments && <li>• {t("publicProfile.othersCanComment")}</li>}
                      </ul>
                    </div>
                  </div>
                </div>
                {privacy.visibility !== "public" && (
                  <div className="flex flex-col gap-2">
                    <Button
                      onClick={() => makePublicMutation.mutate(profile.id)}
                      disabled={makePublicMutation.isPending}
                      className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 whitespace-nowrap"
                    >
                      {makePublicMutation.isPending ? (
                        t("publicProfile.makingPublic")
                      ) : (
                        <>
                          <Globe className="w-4 h-4 mr-2" />
                          {t("publicProfile.makeProfilePublic")}
                        </>
                      )}
                    </Button>
                    <a href={createPageUrl('Profile')}>
                      <Button variant="outline" size="sm" className="w-full">
                        <Settings className="w-4 h-4 mr-2" />
                        {t("publicProfile.editSettings")}
                      </Button>
                    </a>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Profile Header */}
        <Card className="bg-white/95 mb-6">
          <CardContent className="p-6">
            <div className="flex items-start gap-6">
              {(() => {
                const avatarSrc = profile.avatar_url || profileOwner?.avatar_url;
                return (
                  <Avatar 
                    className="w-24 h-24 cursor-pointer hover:opacity-80 transition-opacity"
                    onClick={() => avatarSrc && setExpandedImage(avatarSrc)}
                  >
                    <AvatarImage src={avatarSrc} alt="" className="object-cover" />
                    <AvatarFallback className="bg-amber-200 text-amber-800 text-2xl">
                      {communityProfileName(profile, '?').charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                );
              })()}
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <h1 className="text-2xl font-bold text-stone-800">
                    {communityProfileName(profile, t("publicProfile.anonymousUser"))}
                  </h1>
                  {profileOwner?.isFoundingMember && (
                    <Badge 
                      className="bg-gradient-to-r from-amber-500 to-amber-600 text-white border-0 flex items-center gap-1 text-xs"
                      title={t("publicProfile.foundingMemberTitle")}
                    >
                      <Star className="w-3 h-3 fill-current" />
                      {t("publicProfile.foundingMember")}
                    </Badge>
                  )}
                </div>
                {profile.show_location && (profile.city || profile.state_province || profile.country) && (
                  <p className="text-sm text-stone-500 mb-2">
                    📍 {[profile.city, profile.state_province, profile.country].filter(Boolean).join(', ')}
                  </p>
                )}
                {profile.bio && (
                  <p className="text-stone-600 mb-4">{profile.bio}</p>
                )}
                {!profile.privacy_hide_collection_counts && (
                  <div className="flex flex-wrap gap-4 text-sm text-stone-600 mb-3">
                    <div className="flex items-center gap-1">
                      <img src={PIPE_IMAGE} alt={t("publicProfile.pipesAlt")} className="w-4 h-4 opacity-60" />
                      <span>{pipes.length} {t("publicProfile.pipes")}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Leaf className="w-4 h-4" />
                      <span>{blends.length} {t("publicProfile.blends")}</span>
                    </div>
                    {bottles.length > 0 && (
                      <div className="flex items-center gap-1">
                        <WhiskeyBottleIcon className="w-4 h-4" style={{ color: '#8B7355' }} />
                        <span>{bottles.length} {t("publicProfile.bottles")}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      <span>{logs.length} {t("publicProfile.smokingSessions")}</span>
                    </div>
                  </div>
                )}
                {!isOwnProfile && currentUser?.email && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-rose-300 text-rose-700 hover:bg-rose-50"
                      onClick={() => setReportOpen(true)}
                    >
                      <Flag className="w-4 h-4 mr-2" />
                      {t("publicProfile.report")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-stone-300 text-stone-700 hover:bg-stone-50"
                      onClick={() => setBlockOpen(true)}
                    >
                      <ShieldOff className="w-4 h-4 mr-2" />
                      {t("publicProfile.block")}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Collection Tabs */}
        <Tabs defaultValue="pipes" className="space-y-6">
          <TabsList className={`grid w-full ${bottles.length > 0 ? 'grid-cols-4' : 'grid-cols-3'}`}>
            <TabsTrigger value="pipes">{t("publicProfile.pipes")} ({pipes.length})</TabsTrigger>
            <TabsTrigger value="tobacco">{t("nav.tobacco")} ({blends.length})</TabsTrigger>
            {bottles.length > 0 && (
              <TabsTrigger value="whiskey">{t("publicProfile.whiskey")} ({bottles.length})</TabsTrigger>
            )}
            <TabsTrigger value="logs">{t("publicProfile.smokingSessions")} ({logs.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="pipes" className="space-y-4">
            <div className="space-y-4">
              {pipes.map((pipe) => (
                <Card key={pipe.id} className="bg-white/95 border-stone-200 hover:border-amber-400 transition-colors">
                  <CardContent className="p-4">
                    <div className="space-y-3">
                      <div className="flex gap-4">
                        <div 
                          className="w-32 h-20 rounded-lg bg-gradient-to-br from-stone-100 to-stone-200 overflow-hidden flex items-center justify-center flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
                          onClick={(e) => {
                            if (pipe.photos?.[0]) {
                              e.stopPropagation();
                              setExpandedImage(pipe.photos[0]);
                            }
                          }}
                        >
                          {pipe.photos?.[0] ? (
                            <img src={pipe.photos[0]} alt={pipe.name} className="w-full h-full object-cover" />
                          ) : (
                            <PipeShapeIcon shape={pipe.shape} className="w-16 h-16" />
                          )}
                        </div>
                        <div className="flex-1">
                          <h3 className="font-semibold text-stone-800 mb-1">{pipe.name}</h3>
                          {pipe.maker && <p className="text-sm text-stone-600 mb-2">{pipe.maker}</p>}
                          <div className="flex flex-wrap gap-2">
                            {pipe.shape && (
                              <Badge variant="outline" className="text-xs">
                                {pipe.shape}
                              </Badge>
                            )}
                            {!profile.privacy_hide_values && pipe.estimated_value && (
                              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-xs">
                                {formatFromBase(+pipe.estimated_value)}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      {pipe.photos?.length > 1 && (
                        <div className="flex gap-2 overflow-x-auto pb-2">
                          {pipe.photos.map((photo, idx) => (
                            <img
                              key={idx}
                              src={photo}
                              alt={`${pipe.name} ${idx + 1}`}
                              className="w-20 h-20 rounded-lg object-cover flex-shrink-0 border border-stone-200 cursor-pointer hover:opacity-80 transition-opacity"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedImage(photo);
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    {profile.allow_comments && !isPreview && (
                      <div className="mt-3 pt-3 border-t">
                        {expandedPipeComments[pipe.id] ? (
                          <CommentSection
                            entityType="pipe"
                            entityId={pipe.id}
                            entityOwnerEmail={profileEmail}
                          />
                        ) : (
                          <button
                            className="text-xs text-stone-500 hover:text-stone-700 flex items-center gap-1"
                            onClick={() => setExpandedPipeComments(prev => ({ ...prev, [pipe.id]: true }))}
                          >
                            <MessageSquare className="w-3 h-3" />
                            {t("publicProfile.viewComments")}
                          </button>
                        )}
                      </div>
                    )}
                    {profile.allow_comments && isPreview && (
                      <div className="mt-3 pt-3 border-t">
                        <p className="text-xs text-stone-500 italic flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          {t("publicProfile.commentsEnabledWhenPublic")}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
            {pipes.length === 0 && (
              <Card className="bg-white/95">
                <CardContent className="py-12 text-center text-stone-500">
                  <img src={PIPE_IMAGE} alt={t("publicProfile.noPipesAlt")} className="w-16 h-16 mx-auto mb-4 opacity-30" />
                  <p>{t("publicProfile.noPipesInCollection")}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="tobacco" className="space-y-4">
            <div className="space-y-4">
              {blends.map((blend) => (
                <Card key={blend.id} className="bg-white/95 border-stone-200 hover:border-amber-400 transition-colors">
                  <CardContent className="p-4">
                    <div className="space-y-3">
                      <div className="flex gap-4">
                        <div 
                          className="w-32 h-20 rounded-lg bg-gradient-to-br from-stone-100 to-stone-200 overflow-hidden flex items-center justify-center flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
                          onClick={(e) => {
                            if (blend.logo || blend.photo) {
                              e.stopPropagation();
                              setExpandedImage(blend.logo || blend.photo);
                            }
                          }}
                        >
                          {blend.logo ? (
                            <img src={blend.logo} alt={blend.manufacturer} className="w-16 h-16 object-contain" />
                          ) : blend.photo ? (
                            <img src={blend.photo} alt={blend.name} className="w-full h-full object-cover" />
                          ) : (
                            <Leaf className="w-16 h-16 text-stone-400" />
                          )}
                        </div>
                        <div className="flex-1">
                          <h3 className="font-semibold text-stone-800 mb-1">{blend.name}</h3>
                          {blend.manufacturer && <p className="text-sm text-stone-600 mb-2">{blend.manufacturer}</p>}
                          <div className="flex flex-wrap gap-2">
                            {blend.blend_type && (
                              <Badge variant="outline" className="text-xs">
                                {blend.blend_type}
                              </Badge>
                            )}
                            {blend.strength && (
                              <Badge variant="outline" className="text-xs">
                                {blend.strength}
                              </Badge>
                            )}
                            {!profile.privacy_hide_inventory && (
                              <>
                                {(blend.tin_total_quantity_oz || 0) > 0 && (
                                  <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-xs">
                                    {formatWeight(+blend.tin_total_quantity_oz, 'oz')} {t("units.tinPlural")}
                                  </Badge>
                                )}
                                {(blend.bulk_total_quantity_oz || 0) > 0 && (
                                  <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-xs">
                                    {formatWeight(+blend.bulk_total_quantity_oz, 'oz')} {t("units.bulkPlural")}
                                  </Badge>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                    {profile.allow_comments && !isPreview && (
                      <div className="mt-3 pt-3 border-t">
                        {expandedBlendComments[blend.id] ? (
                          <CommentSection
                            entityType="blend"
                            entityId={blend.id}
                            entityOwnerEmail={profileEmail}
                          />
                        ) : (
                          <button
                            className="text-xs text-stone-500 hover:text-stone-700 flex items-center gap-1"
                            onClick={() => setExpandedBlendComments(prev => ({ ...prev, [blend.id]: true }))}
                          >
                            <MessageSquare className="w-3 h-3" />
                            {t("publicProfile.viewComments")}
                          </button>
                        )}
                      </div>
                    )}
                    {profile.allow_comments && isPreview && (
                      <div className="mt-3 pt-3 border-t">
                        <p className="text-xs text-stone-500 italic flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          {t("publicProfile.commentsEnabledWhenPublic")}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
            {blends.length === 0 && (
              <Card className="bg-white/95">
                <CardContent className="py-12 text-center text-stone-500">
                  <Leaf className="w-16 h-16 mx-auto mb-4 opacity-30" />
                  <p>{t("publicProfile.noBlendsInCellar")}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="whiskey" className="space-y-4">
            <div className="space-y-4">
              {bottles.map((bottle) => (
                <Card key={bottle.id} className="bg-white/95 border-stone-200 hover:border-amber-400 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex gap-4">
                      <div
                        className="w-20 h-24 rounded-lg bg-gradient-to-br from-stone-100 to-stone-200 overflow-hidden flex items-center justify-center flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={() => bottle.photo && setExpandedImage(bottle.photo)}
                      >
                        {bottle.photo ? (
                          <img src={bottle.photo} alt={bottle.name} className="w-full h-full object-cover" />
                        ) : (
                          <WhiskeyBottleIcon className="w-10 h-12 text-stone-400" />
                        )}
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-stone-800 mb-1">{bottle.name}</h3>
                        {bottle.distillery && <p className="text-sm text-stone-600 mb-2">{bottle.distillery}</p>}
                        <div className="flex flex-wrap gap-1.5">
                          {bottle.type && <Badge variant="outline" className="text-xs">{bottle.type}</Badge>}
                          {bottle.region && <Badge variant="outline" className="text-xs">{bottle.region}</Badge>}
                          {bottle.age_years && <Badge variant="outline" className="text-xs">{bottle.age_years}yr</Badge>}
                          {bottle.abv && <Badge variant="outline" className="text-xs">{bottle.abv}%</Badge>}
                          {!profile.privacy_hide_values && bottle.rating > 0 && (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-xs">{bottle.rating}/5</Badge>
                          )}
                          {!profile.privacy_hide_values && (bottle.purchase_price || bottle.estimated_value) > 0 && (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-xs">
                              {formatFromBase(bottle.purchase_price || bottle.estimated_value)}
                            </Badge>
                          )}
                        </div>
                        {bottle.tasting_notes && (
                          <p className="text-xs text-stone-500 mt-2 line-clamp-2">{bottle.tasting_notes}</p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
            {bottles.length === 0 && (
              <Card className="bg-white/95">
                <CardContent className="py-12 text-center text-stone-500">
                  <WhiskeyBottleIcon className="w-16 h-16 mx-auto mb-4 opacity-30" style={{ color: '#92400e' }} />
                  <p>{t("publicProfile.noBottlesInCollection")}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="logs" className="space-y-4">
            {logs.map((log) => {
              const bowlCount = log.bowls_used || log.bowls_smoked;
              return (
              <Card key={log.id} className="bg-white/95 border-stone-200">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold text-stone-800">{log.pipe_name}</h3>
                      <p className="text-sm text-stone-600">{log.blend_name}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-stone-500">
                        {formatLogDate(log.date)}
                      </p>
                      {bowlCount && (
                        <Badge variant="outline" className="text-xs mt-1 font-semibold text-stone-700">
                          {bowlCount} {bowlCount > 1 ? t("publicProfile.bowls") : t("publicProfile.bowl")}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {profile.allow_comments && !isPreview && (
                    <div className="pt-3 border-t">
                      {expandedLogComments[log.id] ? (
                        <CommentSection
                          entityType="log"
                          entityId={log.id}
                          entityOwnerEmail={profileEmail}
                        />
                      ) : (
                        <button
                          className="text-xs text-stone-500 hover:text-stone-700 flex items-center gap-1"
                          onClick={() => setExpandedLogComments(prev => ({ ...prev, [log.id]: true }))}
                        >
                          <MessageSquare className="w-3 h-3" />
                          {t("publicProfile.viewComments")}
                        </button>
                      )}
                    </div>
                  )}
                  {profile.allow_comments && isPreview && (
                    <div className="pt-3 border-t">
                      <p className="text-xs text-stone-500 italic flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" />
                        {t("publicProfile.commentsEnabledWhenPublic")}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
              );
            })}
            {logs.length === 0 && (
              <Card className="bg-white/95">
                <CardContent className="py-12 text-center text-stone-500">
                  <Calendar className="w-16 h-16 mx-auto mb-4 opacity-30" />
                  <p>{t("publicProfile.noSessionsLogged")}</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Image Modal */}
      <ImageModal 
        imageUrl={expandedImage}
        isOpen={!!expandedImage}
        onClose={() => setExpandedImage(null)}
        alt={t("publicProfile.profileImageAlt")}
      />

      {/* Report User Dialog */}
      <AlertDialog open={reportOpen} onOpenChange={setReportOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("publicProfile.reportUserTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("publicProfile.reportUserDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder={t("publicProfile.reportPlaceholder")}
            className="min-h-[120px]"
          />
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={!reportReason.trim() || reportUserMutation.isPending}
              className="bg-rose-600 hover:bg-rose-700"
              onClick={() =>
                reportUserMutation.mutate({
                  reporter_email: currentUser?.email,
                  reported_user_email: profileEmail,
                  context_type: 'user_profile',
                  reason: reportReason.trim(),
                })
              }
            >
              {t("publicProfile.submitReport")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Block User Dialog */}
      <AlertDialog open={blockOpen} onOpenChange={setBlockOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("publicProfile.blockUserTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("publicProfile.blockUserDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-stone-800 hover:bg-stone-900"
              onClick={() => blockUserMutation.mutate()}
            >
              {t("publicProfile.blockUser")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}