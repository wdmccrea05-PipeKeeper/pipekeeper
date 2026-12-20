// Server-only creation of earned access from a qualified reward.
export async function createReferralEarnedAccess(base44, rewardId) {
    // ─── CREATE: called from fulfillReferralReward for free users ────────────
    if (!rewardId) return Response.json({ error: 'rewardId required' }, { status: 400 });

    const rewards = await base44.asServiceRole.entities.ReferralReward.filter({ id: rewardId }).catch(() => []);
    const reward = rewards?.[0];
    if (!reward) return Response.json({ error: 'reward_not_found' }, { status: 404 });

    if (!['pending', 'failed'].includes(reward.status)) {
      return Response.json({ error: 'reward_not_pending' }, { status: 409 });
    }
    // Idempotency
    const existing = await base44.asServiceRole.entities.ReferralEarnedAccess.filter({
      source_reward_id: rewardId,
    });
    if (existing?.length > 0) {
      const rec = existing[0];
      if (rec.status === 'pending_module_selection') {
        await base44.asServiceRole.entities.ReferralReward.update(rewardId, {
          status: 'ready_to_apply', failure_reason: null,
          provider_reward_reference: 'referral_earned_access:' + rec.id,
        });
      }
      return Response.json({ ok: true, alreadyGranted: true, accessId: rec.id, status: rec.status });
    }

    const now = new Date().toISOString();

    const newRecord = await base44.asServiceRole.entities.ReferralEarnedAccess.create({
      user_id: reward.user_id,
      user_email: reward.user_email,
      source_reward_id: rewardId,
      source_referral_event_id: reward.source_referral_event_id,
      reward_type: reward.reward_type,
      months_granted: reward.months_granted || 1,
      module: null,
      access_source: 'referral_reward',
      is_revenue: false,
      status: 'pending_module_selection',
      granted_at: now,
      start_at: null,
      end_at: null,
      activated_at: null,
    });

    await base44.asServiceRole.entities.ReferralReward.update(rewardId, {
      status: 'ready_to_apply',
      applied_at: null,
      provider_reward_reference: `referral_earned_access:${newRecord.id}`,
      failure_reason: null,
      metadata: JSON.stringify({
        access_source: 'referral_reward',
        access_record_id: newRecord.id,
        module: null,
        is_revenue: false,
        granted_at: now,
      }),
    });


    return Response.json({
      ok: true,
      accessId: newRecord.id,
      status: newRecord.status,
      module: null,
      requiresModuleSelection: true,
    });

}
