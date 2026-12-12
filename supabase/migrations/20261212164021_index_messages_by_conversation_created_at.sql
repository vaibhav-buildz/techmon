-- Support newest-first previews and chronological reads within a conversation.
create index if not exists idx_messages_conversation_created_at
  on public.messages (conversation_id, created_at);
