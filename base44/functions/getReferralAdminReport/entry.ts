/**
 * getReferralAdminReport
 * Admin-only: full referral funnel by semantic event type, provider-specific
 * reward audit, fraud flags, manual review queue, and per-user program summary.
 *
 * Funnel semantics:
 *   invited          — email invite sent
 *   clicked          — anonymous recipient clicked a referral URL
 *   signed_up        — attributed signup completed
 *   activated        — in manual review (fraud score 40-79)
 *   qualified        — passed fraud checks, conversion confirmed
 *   rewarded         — reward created and fulfillment triggered
 *   rejected         — explicitly rejected
 *   fraud_flagged    — fraud score >= 80
 *
 * Referrer share actions (copy, share) are stored on ReferralProgram counters,
 * not as ReferralEvent rows — they are NOT funnel steps.
 */
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { fetchAllEntitiesServer } from '../../shared/fetchAllEntitiesServer.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const [events, programs, credits, referralRewards, earnedAccessRecords, expiryHealthRecords] = await Promise.all([
      fetchAllEntitiesServer(base44.asServiceRole.entities.ReferralEvent, {}, '-invite_sent_at', 500, 200, 'referralAdmin:events'),
      fetchAllEntitiesServer(base44.asServiceRole.entities.ReferralProgram, {}, '-qualified_referrals', 500, 200, 'referralAdmin:programs'),
      // PK_SAFE_QUERY: Admin report — all referral credits needed for complete report
      fetchAllEntitiesServer(base44.asServiceRole.entities.SubscriptionCredit, { source: 'referral' }, '-granted_at', 500, 200, 'referralAdmin:credits'),
      fetchAllEntitiesServer(base44.asServiceRole.entities.ReferralReward, {}, '-granted_at', 500, 200, 'referralAdmin:rewards'),
      fetchAllEntitiesServer(base44.asServiceRole.entities.ReferralEarnedAccess, {}, '-granted_at', 500, 200, 'referralAdmin:access'),
      // PK_SAFE_QUERY: Admin report — fetching active remote config keys (small bounded set)
      // PK_SAFE_FALLBACK: Expiry health metadata is supplemental to the report — if missing, report still shows all referral data, just without last-run timestamps.
      fetchAllEntitiesServer(base44.asServiceRole.entities.RemoteConfig, { environment: 'live', is_active: true }, '-updated_date', 500, 200, 'referralAdmin:config')
        .then(rows => (rows || []).filter(r =>
          r.key === 'referral_expiry_last_run_at' ||
          r.key === 'referral_expiry_last_expired_count' ||
          r.key === 'referral_expiry_last_synced_count'
        ))
        .catch(() => []), // PK_SAFE_FALLBACK: Expiry health metadata is supplemental — report still shows all referral data without last-run timestamps.
    ]);

    // ─── Funnel ───────────────────────────────────────────────────────────────
    const statusCounts = {};
    const fraudFlags = [];
    const manualReviewQueue = [];
    const topReferrers = {};

    for (const ev of events) {
      statusCounts[ev.status] = (statusCounts[ev.status] || 0) + 1;

      if (ev.status === 'fraud_flagged') {
        fraudFlags.push({
          id: ev.id,
          referrerEmail: ev.referrer_email,
          referredEmail: ev.referred_email,
          fraudScore: ev.fraud_score,
          fraudReason: ev.fraud_reason,
          status: ev.status,
          manualReview: ev.manual_review_required,
          qualifiedAt: ev.subscription_started_at,
          inviteChannel: ev.invite_channel,
        });
      }

      if (ev.manual_review_required && ev.status !== 'fraud_flagged' && ev.status !== 'rewarded' && ev.status !== 'qualified') {
        manualReviewQueue.push({
          id: ev.id,
          referrerEmail: ev.referrer_email,
          referredEmail: ev.referred_email,
          fraudScore: ev.fraud_score,
          fraudReason: ev.fraud_reason,
          status: ev.status,
        });
      }

      if (ev.referrer_email) {
        if (!topReferrers[ev.referrer_email]) {
          topReferrers[ev.referrer_email] = {
            email: ev.referrer_email,
            invitesSent: 0,
            recipientClicks: 0,
            qualified: 0,
            rewarded: 0,
          };
        }
        if (ev.status === 'invited') topReferrers[ev.referrer_email].invitesSent++;
        if (ev.status === 'clicked') topReferrers[ev.referrer_email].recipientClicks++;
        if (ev.status === 'qualified' || ev.status === 'rewarded') topReferrers[ev.referrer_email].qualified++;
        if (ev.status === 'rewarded') topReferrers[ev.referrer_email].rewarded++;
      }
    }

    const topReferrersList = Object.values(topReferrers)
      .sort((a, b) => b.qualified - a.qualified)
      .slice(0, 20);

    // ─── Reward ledger by provider ────────────────────────────────────────────
    const stripeRewards = referralRewards.filter(r => r.billing_provider === 'stripe');
    const iosRewards = referralRewards.filter(r => r.billing_provider === 'ios');
    const freeUserRewards = referralRewards.filter(r => !['stripe', 'ios'].includes(r.billing_provider) || r.status === 'ready_to_apply');

    // Earned access breakdown (non-revenue)
    const earnedAccessByModule = {};
    for (const a of earnedAccessRecords) {
      if (a.module) earnedAccessByModule[a.module] = (earnedAccessByModule[a.module] || 0) + 1;
    }

    const rewardAuditList = referralRewards.slice(0, 200).map(r => {
      let metadata = {};
      try { metadata = JSON.parse(r.metadata || '{}'); } catch {}
      return {
        id: r.id,
        userId: r.user_id,
        userEmail: r.user_email,
        rewardType: r.reward_type,
        monthsGranted: r.months_granted,
        provider: r.billing_provider,
        status: r.status,
        grantedAt: r.granted_at,
        appliedAt: r.applied_at,
        redeemedAt: r.redeemed_at,
        expiresAt: r.expires_at,
        failureReason: r.failure_reason,
        attempts: r.fulfillment_attempts,
        providerRef: r.provider_reward_reference,
        sourceEventId: r.source_referral_event_id,
        // Provider-specific audit fields
        cappedAmountCents: metadata.capped_amount_cents || null,
        renewalAmountCents: metadata.renewal_amount_cents || null,
        iosOfferIdentifier: metadata.ios_offer_identifier || r.provider_reward_reference || null,
        transactionId: metadata.transaction_id || null,
        qualificationProvider: metadata.qualification_provider || null,
      };
    });

    const totalCreditsMonths = credits.reduce((sum, c) => sum + (c.months_granted || 0), 0);

    // ─── Program-level share action totals ───────────────────────────────────
    const totalInvitesSent = programs.reduce((s, p) => s + (p.invites_sent || p.total_referrals || 0), 0);
    const totalLinksCopied = programs.reduce((s, p) => s + (p.links_copied || 0), 0);
    const totalSharesOpened = programs.reduce((s, p) => s + (p.shares_opened || 0), 0);
    const totalRecipientClicks = programs.reduce((s, p) => s + (p.recipient_clicks || 0), 0);

    // ─── Earned access audit list ─────────────────────────────────────────────
    const earnedAccessAudit = earnedAccessRecords.slice(0, 200).map(a => ({
      id: a.id,
      userId: a.user_id,
      userEmail: a.user_email,
      module: a.module,
      rewardType: a.reward_type,
      monthsGranted: a.months_granted,
      status: a.status,
      grantedAt: a.granted_at,
      activatedAt: a.activated_at,
      startAt: a.start_at,
      endAt: a.end_at,
      sourceRewardId: a.source_reward_id,
      sourceEventId: a.source_referral_event_id,
      isRevenue: false,
    }));

    // ─── Expiry job health ────────────────────────────────────────────────────
    const expiryHealthMap = Object.fromEntries(
      (expiryHealthRecords || []).map(r => [r.key, r.value])
    );
    const expiryJobLastRunAt = expiryHealthMap['referral_expiry_last_run_at'] || null;
    const expiryJobLastExpiredCount = expiryHealthMap['referral_expiry_last_expired_count'] != null
      ? Number(expiryHealthMap['referral_expiry_last_expired_count'])
      : null;
    const expiryJobLastSyncedCount = expiryHealthMap['referral_expiry_last_synced_count'] != null
      ? Number(expiryHealthMap['referral_expiry_last_synced_count'])
      : null;
    // Warn if no run has been recorded or last run was more than 26 hours ago
    const expiryJobStale = !expiryJobLastRunAt ||
      (Date.now() - new Date(expiryJobLastRunAt).getTime()) > 26 * 60 * 60 * 1000;

    return Response.json({
      ok: true,
      expiryJobHealth: {
        lastRunAt: expiryJobLastRunAt,
        lastExpiredCount: expiryJobLastExpiredCount,
        lastSyncedCount: expiryJobLastSyncedCount,
        isStale: expiryJobStale,
        schedulerNote: 'Runs daily at 06:00 UTC via .github/workflows/expire-referral-access.yml',
      },
      funnel: {
        // Email invite steps
        invites_sent: statusCounts.invited || 0,
        // Recipient-side click (anonymous URL open)
        recipient_clicks: statusCounts.clicked || 0,
        // Conversion funnel
        signed_up: statusCounts.signed_up || 0,
        activated: statusCounts.activated || 0,   // manual review hold
        qualified: statusCounts.qualified || 0,
        rewarded: statusCounts.rewarded || 0,
        rejected: statusCounts.rejected || 0,
        fraud_flagged: statusCounts.fraud_flagged || 0,
        manual_review_pending: manualReviewQueue.length,
        total_events: events.length,
      },
      // Referrer-side share actions (from program counters, not event rows)
      shareActions: {
        invites_sent: totalInvitesSent,
        links_copied: totalLinksCopied,
        shares_opened: totalSharesOpened,
        recipient_clicks: totalRecipientClicks,
      },
      rewards: {
        totalCreditsGranted: credits.length,
        totalMonthsGranted: totalCreditsMonths,
        pendingCredits: credits.filter(c => c.status === 'pending').length,
        appliedCredits: credits.filter(c => c.status === 'applied').length,
        totalRewards: referralRewards.length,
        stripe: {
          total: stripeRewards.length,
          pending: stripeRewards.filter(r => r.status === 'pending').length,
          applied: stripeRewards.filter(r => r.status === 'applied').length,
          failed: stripeRewards.filter(r => r.status === 'failed').length,
        },
        ios: {
          total: iosRewards.length,
          pending: iosRewards.filter(r => r.status === 'pending').length,
          awaitingRedemption: iosRewards.filter(r => r.status === 'awaiting_user_redemption').length,
          redeemed: iosRewards.filter(r => r.status === 'redeemed').length,
          failed: iosRewards.filter(r => r.status === 'failed').length,
          expired: iosRewards.filter(r => r.status === 'expired').length,
        },
        // Non-revenue referral-earned access (free users) — NEVER counted as paid revenue
        referralEarned: {
          total: earnedAccessRecords.length,
          pendingModuleSelection: earnedAccessRecords.filter(a => a.status === 'pending_module_selection').length,
          active: earnedAccessRecords.filter(a => a.status === 'active').length,
          expired: earnedAccessRecords.filter(a => a.status === 'expired').length,
          byModule: earnedAccessByModule,
          isRevenue: false,
        },
      },
      // ── Abuse stats derived from event data ────────────────────────────────
      abuseStats: {
        // Self-referrals and cooldown blocks are pre-filtered in sendReferralInvite (not logged as events)
        // — we infer from fraud_reason strings in events
        selfReferralsBlocked: events.filter(e => String(e.fraud_reason || '').includes('self')).length,
        cooldownBlocks: events.filter(e => String(e.fraud_reason || '').includes('cooldown')).length,
        monthlyCapHits: events.filter(e => String(e.fraud_reason || '').includes('monthly_reward_cap')).length,
        rewardCapBlocks: events.filter(e => String(e.fraud_reason || '').includes('monthly_reward_cap_hit')).length,
      },
      rewardAudit: rewardAuditList,
      earnedAccessAudit,
      fraudFlags,
      manualReviewQueue,
      topReferrers: topReferrersList,
      programs: programs.slice(0, 50).map(p => ({
        userEmail: p.user_email,
        code: p.referral_code,
        invitesSent: p.invites_sent ?? p.total_referrals ?? 0,
        linksCopied: p.links_copied ?? 0,
        sharesOpened: p.shares_opened ?? 0,
        recipientClicks: p.recipient_clicks ?? 0,
        qualifiedReferrals: p.qualified_referrals ?? 0,
        earnedFreeMonths: p.earned_free_months ?? 0,
        earnedFreeYears: p.earned_free_years ?? 0,
        pendingRewards: p.pending_rewards ?? 0,
      })),
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});