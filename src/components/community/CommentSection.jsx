import React, { useState } from 'react';
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { MessageSquare, Send, Flag, Trash2 } from "lucide-react";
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
import { Textarea as ReportTextarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useTranslation } from "@/components/i18n/safeTranslation";

export default function CommentSection({ entityType, entityId, entityOwnerEmail, entityIsMine, defaultOpen = false }) {
  const { t } = useTranslation();
  const [showComments, setShowComments] = useState(defaultOpen);
  const [newComment, setNewComment] = useState('');
  const [reportingComment, setReportingComment] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const queryClient = useQueryClient();

  const { data: user } = useQuery({
    queryKey: ['current-user'],
    queryFn: () => base44.auth.me(),
  });

  const { data: comments = [] } = useQuery({
    queryKey: ['comments', user?.email, entityType, entityId],
    queryFn: async () => (await base44.functions.invoke('communityAccess', { action: 'comments', email: entityOwnerEmail, entityType, entityId })).data?.records || [],
    enabled: showComments && !!user?.email,
  });

  const addCommentMutation = useMutation({
    mutationFn: (data) => base44.functions.invoke('communityAccess', { action: 'comment', email: entityOwnerEmail, entityType, entityId, content: data.content }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', user?.email, entityType, entityId] });
      setNewComment('');
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (id) => base44.entities.Comment.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', user?.email, entityType, entityId] });
    },
  });

  const reportMutation = useMutation({
    mutationFn: (data) => base44.entities.AbuseReport.create(data),
    onSuccess: () => {
      setReportingComment(null);
      setReportReason('');
      toast.success(t('comments.reportSubmitted'));
    },
  });

  const handleAddComment = () => {
    if (!newComment.trim()) return;
    
    addCommentMutation.mutate({
      entity_type: entityType,
      entity_id: entityId,
      entity_owner_email: entityOwnerEmail,
      commenter_email: user?.email,
      commenter_name: user?.full_name || user?.email,
      content: newComment
    });
  };

  const handleReport = () => {
    if (!reportReason.trim()) return;
    
    reportMutation.mutate({
      comment_id: reportingComment,
      reporter_email: user?.email,
      reason: reportReason
    });
  };

  const isOwner = entityType === 'post' ? entityIsMine === true : !!user?.email && user.email === entityOwnerEmail;
  const canComment = !!user?.email && !isOwner;

  return (
    <div>
      {!defaultOpen && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowComments(!showComments)}
          className="text-stone-600 hover:text-stone-800"
        >
          <MessageSquare className="w-4 h-4 mr-1" />
          {showComments ? t('comments.hideComments') : t('comments.showComments')} ({comments.length})
        </Button>
      )}

      {showComments && (
        <div className="mt-4 space-y-4">
          {/* Add Comment Form */}
          {canComment && (
            <div className="space-y-2">
              <Textarea
                placeholder={t('comments.leaveComment')}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                className="min-h-[80px]"
              />
              <Button
                size="sm"
                onClick={handleAddComment}
                disabled={addCommentMutation.isPending || !newComment.trim()}
                className="bg-amber-700 hover:bg-amber-800"
              >
                <Send className="w-4 h-4 mr-2" />
                {t('comments.postComment')}
              </Button>
            </div>
          )}

          {/* Comments List */}
          <div className="space-y-3">
            {comments.map((comment) => (
              <div key={comment.id} className="flex gap-3 p-3 bg-stone-50 rounded-lg">
                <Avatar className="w-8 h-8">
                  <AvatarFallback className="bg-amber-200 text-amber-800 text-xs">
                    {comment.commenter_name?.[0] || 'U'}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-sm text-stone-800">
                        {comment.commenter_name}
                      </p>
                      <p className="text-xs text-stone-500">
                        {new Date(comment.created_date).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {user && comment.is_mine !== true && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setReportingComment(comment.id)}
                          className="h-7 px-2 text-stone-500 hover:text-rose-600"
                        >
                          <Flag className="w-3 h-3" />
                        </Button>
                      )}
                      {(isOwner || comment.is_mine === true) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteCommentMutation.mutate(comment.id)}
                          disabled={deleteCommentMutation.isPending}
                          className="h-7 px-2 text-stone-500 hover:text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-stone-700 mt-1">{comment.content}</p>
                </div>
              </div>
            ))}

            {comments.length === 0 && (
              <p className="text-sm text-stone-500 text-center py-4">
                {t('comments.noCommentsYet')}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Report Dialog */}
      <AlertDialog open={!!reportingComment} onOpenChange={() => setReportingComment(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('comments.reportInappropriate')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('comments.describeViolation')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ReportTextarea
            placeholder={t('comments.explainInappropriate')}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="min-h-[100px]"
          />
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setReportingComment(null)}>{t('comments.cancelBtn')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReport}
              disabled={!reportReason.trim() || reportMutation.isPending}
              className="bg-rose-600 hover:bg-rose-700"
            >
              {t('comments.submitReport')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}