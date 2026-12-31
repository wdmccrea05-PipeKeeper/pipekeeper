import { createClientFromRequest } from 'npm:@base44/sdk@0.8.20';
import { ownedCuratorMessages } from '../../shared/curatorMessageOwnership.ts';

/**
 * CRITICAL HARDENING: Persist every Curator message to CuratorMessage entity.
 * 
 * This function ensures conversation data integrity for analytics and signal extraction.
 * Called by CuratorWorkspace after each user/assistant exchange.
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user?.email) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const {
      session_id,
      role,
      content,
      message_index,
      message_key,
      review_goal,
    } = body;

    if (!session_id || !role || !content) {
      return Response.json({ 
        error: 'Missing required fields: session_id, role, content' 
      }, { status: 400 });
    }

    // New clients have a unique message key; older clients retain index compatibility.
    const validKey = typeof message_key === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(message_key);
    const validGoal = role === 'assistant' && ['balanced','evidence','coverage','differentiation'].includes(review_goal);
    if (validKey || typeof message_index === 'number') {
      const existing = await base44.entities.CuratorMessage.filter({
        user_email: user.email,
        session_id,
        ...(validKey ? { message_key } : { message_index, role }),
      });

      const duplicate = ownedCuratorMessages(existing, user.email, session_id)
        .find((row) => validKey ? row.message_key === message_key : row.message_index === message_index && row.role === role);
      if (duplicate) {
        return Response.json({ 
          success: true, 
          message_id: duplicate.id,
          duplicate_prevented: true 
        });
      }
    }

    // Store message
    const message = await base44.entities.CuratorMessage.create({
      created_by: user.email,
      session_id,
      user_email: user.email,
      role,
      content,
      message_index: typeof message_index === 'number' ? message_index : null,
      timestamp: new Date().toISOString(),
      token_count: content.length / 4, // rough estimate
      ...(validKey ? { message_key } : {}),
      ...(validGoal ? { review_goal } : {}),
    });

    // Update session message count
    const sessions = await base44.entities.CuratorSession.filter({
      session_id,
      created_by: user.email,
    });

    if (sessions[0]) {
      await base44.asServiceRole.entities.CuratorSession.update(sessions[0].id, {
        message_count: (sessions[0].message_count || 0) + 1,
      });
    }

    return Response.json({ 
      success: true, 
      message_id: message.id 
    });
  } catch (error) {
    console.error('persistCuratorMessage error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});