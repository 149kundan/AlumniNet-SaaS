import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  Star,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  EVENT_MODES,
  PERMISSIONS,
  type EventMode,
  type InstitutionEventDto,
} from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { apiRequest } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

export function EventsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const canCreateEvent = user?.permissions.includes(PERMISSIONS.EVENTS_CREATE_AND_MANAGE);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<EventMode>(EVENT_MODES.HYBRID);
  const [locationOrLink, setLocationOrLink] = useState('');
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [endsAtLocal, setEndsAtLocal] = useState('');
  const [maxAttendees, setMaxAttendees] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [rsvpError, setRsvpError] = useState<string | null>(null);

  const { data: events, isLoading, error } = useQuery({
    queryKey: ['events'],
    queryFn: () => apiRequest<InstitutionEventDto[]>('/events'),
  });

  const createEventMutation = useMutation({
    mutationFn: () =>
      apiRequest<InstitutionEventDto>('/events', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          mode,
          locationOrLink,
          startsAt: new Date(startsAtLocal).toISOString(),
          endsAt: new Date(endsAtLocal).toISOString(),
          ...(maxAttendees.trim() ? { maxAttendees: Number(maxAttendees) } : {}),
        }),
      }),
    onSuccess: async () => {
      setShowCreateModal(false);
      setTitle('');
      setDescription('');
      setLocationOrLink('');
      setStartsAtLocal('');
      setEndsAtLocal('');
      setMaxAttendees('');
      setCreateError(null);
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err: unknown) => {
      setCreateError(err instanceof Error ? err.message : 'Unable to create event');
    },
  });

  const rsvpMutation = useMutation({
    mutationFn: ({
      eventId,
      status,
    }: {
      eventId: string;
      status: 'GOING' | 'INTERESTED' | 'CANCELLED';
    }) =>
      apiRequest(`/events/${eventId}/rsvp`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }),
    onSuccess: async () => {
      setRsvpError(null);
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err: unknown) => {
      setRsvpError(err instanceof Error ? err.message : 'Unable to update RSVP');
    },
  });

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    createEventMutation.mutate();
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Campus &amp; Alumni Events</h1>
          <p className="text-sm text-muted-foreground">
            Reunions, tech talks, career workshops, and institutional networking sessions.
          </p>
        </div>
        {canCreateEvent && (
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus className="h-4 w-4" />
            Create Event
          </Button>
        )}
      </div>

      {rsvpError && (
        <div className="rounded-md bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {rsvpError}
        </div>
      )}

      {isLoading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">
          Loading institution events...
        </div>
      ) : error ? (
        <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          {error instanceof Error ? error.message : 'Unable to load events'}
        </div>
      ) : !events || events.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Calendar className="mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium">No upcoming events scheduled</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Institution administrators can publish upcoming campus reunions and webinars here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => {
            const start = new Date(ev.startsAt);
            const end = new Date(ev.endsAt);
            const isFull =
              ev.maxAttendees !== undefined &&
              ev.goingCount >= ev.maxAttendees &&
              ev.myRsvpStatus !== 'GOING';

            return (
              <Card key={ev.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg">{ev.title}</CardTitle>
                      <CardDescription className="mt-1 flex items-center gap-1.5 text-xs">
                        <Clock className="h-3.5 w-3.5 text-primary" />
                        <span>
                          {start.toLocaleDateString(undefined, {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}{' '}
                          &bull;{' '}
                          {start.toLocaleTimeString(undefined, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          &ndash;{' '}
                          {end.toLocaleTimeString(undefined, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </CardDescription>
                    </div>
                    <span className="shrink-0 rounded bg-secondary px-2 py-0.5 text-[11px] font-semibold">
                      {ev.mode.replace('_', ' ')}
                    </span>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="text-xs leading-relaxed text-muted-foreground">{ev.description}</p>

                  <div className="space-y-1.5 rounded-md bg-secondary/50 p-3 text-xs">
                    <div className="flex items-center gap-1.5 text-foreground">
                      {ev.mode === EVENT_MODES.VIRTUAL ? (
                        <Video className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 text-primary" />
                      )}
                      <span className="truncate font-medium">{ev.locationOrLink}</span>
                    </div>
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {ev.goingCount} Going
                        {ev.maxAttendees ? ` / ${ev.maxAttendees} max` : ''}
                        {' • '}
                        {ev.interestedCount} Interested
                      </span>
                      <span>By {ev.organizer.fullName}</span>
                    </div>
                  </div>

                  {/* RSVP Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant={ev.myRsvpStatus === 'GOING' ? 'default' : 'outline'}
                      disabled={rsvpMutation.isPending || isFull}
                      onClick={() =>
                        rsvpMutation.mutate({
                          eventId: ev.id,
                          status: ev.myRsvpStatus === 'GOING' ? 'CANCELLED' : 'GOING',
                        })
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {ev.myRsvpStatus === 'GOING'
                        ? 'Going (Click to Cancel)'
                        : isFull
                          ? 'Event Full'
                          : 'RSVP Going'}
                    </Button>

                    <Button
                      size="sm"
                      variant={ev.myRsvpStatus === 'INTERESTED' ? 'secondary' : 'outline'}
                      disabled={rsvpMutation.isPending}
                      onClick={() =>
                        rsvpMutation.mutate({
                          eventId: ev.id,
                          status: ev.myRsvpStatus === 'INTERESTED' ? 'CANCELLED' : 'INTERESTED',
                        })
                      }
                    >
                      <Star className="h-4 w-4" />
                      {ev.myRsvpStatus === 'INTERESTED' ? 'Interested ✓' : 'Interested'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Event Modal (Institution Admin) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-xs">
          <Card className="max-h-[90vh] w-full max-w-lg overflow-y-auto shadow-xl">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border">
              <div>
                <CardTitle>Schedule Institution Event</CardTitle>
                <CardDescription>Publish an official event to all verified members</CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ev-title">Event Title</Label>
                  <Input
                    id="ev-title"
                    required
                    minLength={3}
                    placeholder="e.g. Annual Alumni Homecoming & Tech Panel"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-mode">Event Format</Label>
                    <select
                      id="ev-mode"
                      value={mode}
                      onChange={(e) => setMode(e.target.value as EventMode)}
                      className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
                    >
                      <option value={EVENT_MODES.HYBRID}>Hybrid</option>
                      <option value={EVENT_MODES.IN_PERSON}>In-Person</option>
                      <option value={EVENT_MODES.VIRTUAL}>Virtual</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-cap">Max Attendees (optional)</Label>
                    <Input
                      id="ev-cap"
                      type="number"
                      min={1}
                      max={5000}
                      placeholder="Unlimited"
                      value={maxAttendees}
                      onChange={(e) => setMaxAttendees(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-start">Starts At</Label>
                    <Input
                      id="ev-start"
                      type="datetime-local"
                      required
                      value={startsAtLocal}
                      onChange={(e) => setStartsAtLocal(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ev-end">Ends At</Label>
                    <Input
                      id="ev-end"
                      type="datetime-local"
                      required
                      value={endsAtLocal}
                      onChange={(e) => setEndsAtLocal(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ev-loc">Venue Address or Meeting Link</Label>
                  <Input
                    id="ev-loc"
                    required
                    minLength={2}
                    placeholder="Main Convention Hall / https://meet.google.com/..."
                    value={locationOrLink}
                    onChange={(e) => setLocationOrLink(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ev-desc">Event Agenda &amp; Details (min 15 chars)</Label>
                  <textarea
                    id="ev-desc"
                    required
                    minLength={15}
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="flex w-full rounded-md border border-border bg-card px-3 py-2 text-sm"
                  />
                </div>

                {createError && (
                  <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {createError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createEventMutation.isPending}>
                    {createEventMutation.isPending ? 'Publishing...' : 'Publish Event'}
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