import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MessageSquare,
  Plus,
  Search,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ApiResponse,
  ConversationThreadDto,
  DirectMessageDto,
} from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { apiRequest, getAccessToken, getTenantSlug } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';

interface DirectoryMemberOption {
  id: string;
  fullName: string;
  role: string;
  headline?: string;
  company?: string;
}

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

async function searchMembers(q: string): Promise<DirectoryMemberOption[]> {
  const params = new URLSearchParams({ limit: '15' });
  if (q.trim()) params.set('q', q.trim());
  const headers: Record<string, string> = { 'X-Tenant-Slug': getTenantSlug() };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/users/directory?${params.toString()}`, {
    headers,
    credentials: 'include',
  });
  const json = (await res.json()) as ApiResponse<DirectoryMemberOption[]>;
  if (!res.ok || !json.success) return [];
  return json.data;
}

export function MessagesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedThreadId = searchParams.get('thread') ?? '';
  const [draft, setDraft] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState<DirectoryMemberOption | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const { data: threads, isLoading: threadsLoading } = useQuery({
    queryKey: ['messages', 'threads'],
    queryFn: () => apiRequest<ConversationThreadDto[]>('/messages/threads'),
  });

  // Auto-select first thread if none selected
 useEffect(() => {
    const firstThread = threads?.[0];
    if (!selectedThreadId && firstThread) {
      setSearchParams({ thread: firstThread.id }, { replace: true });
    }
  }, [selectedThreadId, threads, setSearchParams]);
  
  const activeThread = threads?.find((t) => t.id === selectedThreadId) ?? null;

  const { data: messages, isLoading: messagesLoading } = useQuery({
    queryKey: ['messages', 'thread', selectedThreadId],
    queryFn: async () => {
      const list = await apiRequest<DirectMessageDto[]>(
        `/messages/threads/${selectedThreadId}/messages`,
      );
      void queryClient.invalidateQueries({ queryKey: ['messages', 'threads'] });
      return list;
    },
    enabled: Boolean(selectedThreadId),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages?.length]);

  const { data: memberOptions } = useQuery({
    queryKey: ['directory-picker', memberSearch],
    queryFn: () => searchMembers(memberSearch),
    enabled: showNewModal,
  });

  const sendMutation = useMutation({
    mutationFn: (body: string) =>
      apiRequest<DirectMessageDto>(`/messages/threads/${selectedThreadId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    onSuccess: async () => {
      setDraft('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['messages', 'thread', selectedThreadId] }),
        queryClient.invalidateQueries({ queryKey: ['messages', 'threads'] }),
      ]);
    },
  });

  const startThreadMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ threadId: string }>('/messages/threads', {
        method: 'POST',
        body: JSON.stringify({
          recipientId: selectedRecipient!.id,
          ...(firstMessage.trim() ? { initialMessage: firstMessage.trim() } : {}),
        }),
      }),
    onSuccess: async ({ threadId }) => {
      setShowNewModal(false);
      setSelectedRecipient(null);
      setFirstMessage('');
      setMemberSearch('');
      setModalError(null);
      await queryClient.invalidateQueries({ queryKey: ['messages', 'threads'] });
      setSearchParams({ thread: threadId });
    },
    onError: (err: unknown) => {
      setModalError(err instanceof Error ? err.message : 'Unable to start conversation');
    },
  });

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !selectedThreadId || sendMutation.isPending) return;
    sendMutation.mutate(trimmed);
  };

  const handleStartThread = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRecipient) return;
    setModalError(null);
    startThreadMutation.mutate();
  };

  return (
    <PageTransition className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Direct Messages</h1>
          <p className="text-sm text-muted-foreground">
            Private 1:1 conversations with verified alumni, students, and faculty.
          </p>
        </div>
        <Button onClick={() => setShowNewModal(true)}>
          <Plus className="h-4 w-4" />
          New Message
        </Button>
      </div>

      {/* Split Inbox */}
      <Card className="grid min-h-[520px] overflow-hidden md:grid-cols-[300px_1fr]">
        {/* Left: Thread List */}
        <div className="border-b border-border bg-secondary/20 md:border-b-0 md:border-r">
          <div className="border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Conversations ({threads?.length ?? 0})
          </div>
          {threadsLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">Loading inbox...</div>
          ) : !threads || threads.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="mb-2 h-7 w-7 text-muted-foreground" />
              <p className="text-xs font-medium">No conversations yet</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Click &ldquo;New Message&rdquo; to reach out to an alum or mentor.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {threads.map((t) => {
                const isSelected = t.id === selectedThreadId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSearchParams({ thread: t.id })}
                    className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors ${
                      isSelected ? 'bg-primary/10' : 'hover:bg-secondary/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">
                          {t.participant.fullName}
                        </span>
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {t.participant.role}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {t.lastMessagePreview || 'No messages yet'}
                      </p>
                    </div>
                    {t.unreadCount > 0 && (
                      <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">
                        {t.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Active Conversation */}
        <div className="flex flex-col">
          {!activeThread ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="mb-2 h-9 w-9 text-muted-foreground" />
              <p className="text-sm font-medium">Select a conversation</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Choose an existing thread on the left or start a new conversation.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="border-b border-border px-5 py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold">{activeThread.participant.fullName}</h2>
                    <p className="text-xs text-muted-foreground">
                      {activeThread.participant.headline || activeThread.participant.role}
                      {activeThread.participant.company
                        ? ` • ${activeThread.participant.company}`
                        : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 space-y-3 overflow-y-auto p-5 max-h-[380px]">
                {messagesLoading ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    Loading messages...
                  </p>
                ) : !messages || messages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    Say hello to start the conversation!
                  </p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${
                            isMine
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-secondary text-foreground'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        </div>
                        <span className="mt-1 px-1 text-[10px] text-muted-foreground">
                          {new Date(m.createdAt).toLocaleTimeString(undefined, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-border p-3"
              >
                <Input
                  placeholder="Write a message..."
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={2000}
                />
                <Button type="submit" disabled={!draft.trim() || sendMutation.isPending}>
                  <Send className="h-4 w-4" />
                  Send
                </Button>
              </form>
            </>
          )}
        </div>
      </Card>

      {/* New Message Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-xs">
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border">
              <div>
                <CardTitle className="text-lg">New Direct Message</CardTitle>
                <CardDescription>Search a member in your institution</CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleStartThread} className="space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search member name, company, or skill..."
                    className="pl-9"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                  />
                </div>

                <div className="max-h-44 overflow-y-auto rounded-md border border-border divide-y divide-border">
                  {(memberOptions ?? [])
                    .filter((m) => m.id !== user?.id)
                    .map((member) => {
                      const active = selectedRecipient?.id === member.id;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => setSelectedRecipient(member)}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs ${
                            active ? 'bg-primary/10 font-semibold' : 'hover:bg-secondary/50'
                          }`}
                        >
                          <div>
                            <p className="text-foreground">{member.fullName}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {member.role}
                              {member.company ? ` • ${member.company}` : ''}
                            </p>
                          </div>
                          {active && <UserCheck className="h-4 w-4 text-primary" />}
                        </button>
                      );
                    })}
                </div>

                <div className="space-y-1.5">
                  <textarea
                    rows={3}
                    placeholder="Write an opening note (optional)..."
                    value={firstMessage}
                    onChange={(e) => setFirstMessage(e.target.value)}
                    className="flex w-full rounded-md border border-border bg-card px-3 py-2 text-sm"
                  />
                </div>

                {modalError && (
                  <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {modalError}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setShowNewModal(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={!selectedRecipient || startThreadMutation.isPending}
                  >
                    {startThreadMutation.isPending ? 'Opening...' : 'Start Conversation'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </PageTransition>
  );
}