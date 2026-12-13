import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, GraduationCap, Lock, Save, UserCircle } from 'lucide-react';
import { USER_ROLES, type MemberProfileDto, type UpdateProfileInput } from '@alumninet/shared';
import { useAuth } from '@/app/providers/AuthProvider';
import { apiRequest } from '@/shared/api/httpClient';
import { PageTransition } from '@/shared/components/motion/PageTransition';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';

export function ProfilePage() {
  const { user, refreshSession } = useAuth();
  const queryClient = useQueryClient();

  const { data: profileData, isLoading } = useQuery({
    queryKey: ['users', 'me'],
    queryFn: () => apiRequest<MemberProfileDto>('/users/me'),
  });

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [company, setCompany] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [industry, setIndustry] = useState('');
  const [degree, setDegree] = useState('');
  const [department, setDepartment] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [github, setGithub] = useState('');
  const [website, setWebsite] = useState('');

  // Mentorship preferences (Alumni)
  const [isMentor, setIsMentor] = useState(false);
  const [isAcceptingMentees, setIsAcceptingMentees] = useState(false);
  const [maxMentees, setMaxMentees] = useState(3);
  const [topicsText, setTopicsText] = useState('');
  const [mentorshipBio, setMentorshipBio] = useState('');

  // Privacy controls
  const [showEmailToMembers, setShowEmailToMembers] = useState(false);
  const [dmPolicy, setDmPolicy] = useState<'ANY_MEMBER' | 'CONNECTIONS_ONLY' | 'NO_STUDENTS'>('ANY_MEMBER');
  const [profileVisibility, setProfileVisibility] = useState<'ALL_MEMBERS' | 'ALUMNI_ONLY'>('ALL_MEMBERS');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!profileData) return;
    setFirstName(profileData.profile.firstName);
    setLastName(profileData.profile.lastName);
    setHeadline(profileData.profile.headline ?? '');
    setBio(profileData.profile.bio ?? '');
    setCompany(profileData.profile.company ?? '');
    setJobTitle(profileData.profile.jobTitle ?? '');
    setIndustry(profileData.profile.industry ?? '');
    setDegree(profileData.profile.degree ?? '');
    setDepartment(profileData.profile.department ?? '');
    setGraduationYear(profileData.profile.graduationYear ? String(profileData.profile.graduationYear) : '');
    setCity(profileData.profile.location?.city ?? '');
    setCountry(profileData.profile.location?.country ?? '');
    setSkillsText((profileData.profile.skills ?? []).join(', '));
    setLinkedin(profileData.profile.socialLinks?.linkedin ?? '');
    setGithub(profileData.profile.socialLinks?.github ?? '');
    setWebsite(profileData.profile.socialLinks?.website ?? '');

    setIsMentor(profileData.mentorship.isMentor);
    setIsAcceptingMentees(profileData.mentorship.isAcceptingMentees);
    setMaxMentees(profileData.mentorship.maxMentees);
    setTopicsText((profileData.mentorship.topics ?? []).join(', '));
    setMentorshipBio(profileData.mentorship.mentorshipBio ?? '');

    setShowEmailToMembers(profileData.privacy.showEmailToMembers);
    setDmPolicy(profileData.privacy.dmPolicy);
    setProfileVisibility(profileData.privacy.profileVisibility);
  }, [profileData]);

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateProfileInput) =>
      apiRequest<MemberProfileDto>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['users', 'me'], updated);
      await queryClient.invalidateQueries({ queryKey: ['users', 'directory'] });
      await refreshSession();
      setFeedback({ type: 'success', message: 'Profile saved successfully.' });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update profile.',
      });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsedSkills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const parsedTopics = topicsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    updateMutation.mutate({
      firstName,
      lastName,
      headline,
      bio,
      company,
      jobTitle,
      industry,
      degree,
      department,
      graduationYear: graduationYear ? Number(graduationYear) : null,
      location: { city, country },
      skills: parsedSkills,
      socialLinks: { linkedin, github, website },
      ...(user?.role === USER_ROLES.ALUMNI
        ? {
            mentorship: {
              isMentor,
              isAcceptingMentees: isMentor ? isAcceptingMentees : false,
              maxMentees,
              topics: parsedTopics,
              mentorshipBio,
            },
          }
        : {}),
      privacy: {
        showEmailToMembers,
        dmPolicy,
        profileVisibility,
      },
    });
  };

  if (isLoading) {
    return <div className="py-12 text-center text-sm text-muted-foreground">Loading your profile...</div>;
  }

  return (
    <PageTransition className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Profile &amp; Privacy</h1>
        <p className="text-sm text-muted-foreground">
          Control how fellow students and alumni discover and connect with you.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic & Academic Details */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-primary">
              <UserCircle className="h-5 w-5" />
              <CardTitle>Identity &amp; Academic Background</CardTitle>
            </div>
            <CardDescription>Your core institutional profile details</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">First Name</Label>
              <Input id="firstName" required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName">Last Name</Label>
              <Input id="lastName" required value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="headline">Professional Headline</Label>
              <Input
                id="headline"
                placeholder="e.g. Senior Backend Engineer @ Google | Class of 2018"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="department">Department / Major</Label>
              <Input
                id="department"
                placeholder="Computer Science"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="graduationYear">Graduation Year</Label>
              <Input
                id="graduationYear"
                type="number"
                min={1940}
                max={2040}
                value={graduationYear}
                onChange={(e) => setGraduationYear(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="degree">Degree</Label>
              <Input
                id="degree"
                placeholder="B.Tech / M.S."
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="skills">Skills (comma-separated)</Label>
              <Input
                id="skills"
                placeholder="TypeScript, System Design, Product Management"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bio">About / Bio</Label>
              <textarea
                id="bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share a brief summary of your background, interests, and experience..."
                className="flex w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </CardContent>
        </Card>

        {/* Career & Links */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-primary">
              <Briefcase className="h-5 w-5" />
              <CardTitle>Career, Location &amp; Links</CardTitle>
            </div>
            <CardDescription>Help peers find you by company, role, or city</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="company">Current Company / Organization</Label>
              <Input id="company" value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="jobTitle">Job Title</Label>
              <Input id="jobTitle" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="city">City</Label>
              <Input id="city" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="country">Country</Label>
              <Input id="country" value={country} onChange={(e) => setCountry(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="linkedin">LinkedIn URL</Label>
              <Input
                id="linkedin"
                type="url"
                placeholder="https://linkedin.com/in/username"
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="github">GitHub URL</Label>
              <Input
                id="github"
                type="url"
                placeholder="https://github.com/username"
                value={github}
                onChange={(e) => setGithub(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Mentorship Settings (Alumni Only) */}
        {user?.role === USER_ROLES.ALUMNI && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-primary">
                <GraduationCap className="h-5 w-5" />
                <CardTitle>Mentorship Availability</CardTitle>
              </div>
              <CardDescription>Opt in to mentor current students from your institution</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isMentor}
                    onChange={(e) => setIsMentor(e.target.checked)}
                    className="h-4 w-4 rounded border-border"
                  />
                  List me as an Alumni Mentor
                </label>

                {isMentor && (
                  <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAcceptingMentees}
                      onChange={(e) => setIsAcceptingMentees(e.target.checked)}
                      className="h-4 w-4 rounded border-border"
                    />
                    Currently accepting new mentee requests
                  </label>
                )}
              </div>

              {isMentor && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="topics">Mentorship Topics (comma-separated)</Label>
                    <Input
                      id="topics"
                      placeholder="Resume Review, Backend Engineering, Grad School"
                      value={topicsText}
                      onChange={(e) => setTopicsText(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="maxMentees">Max Active Mentees (1–10)</Label>
                    <Input
                      id="maxMentees"
                      type="number"
                      min={1}
                      max={10}
                      value={maxMentees}
                      onChange={(e) => setMaxMentees(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mentorshipBio">Mentorship Note for Students</Label>
                    <Input
                      id="mentorshipBio"
                      placeholder="Share what kind of guidance you enjoy offering..."
                      value={mentorshipBio}
                      onChange={(e) => setMentorshipBio(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Privacy Controls */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-primary">
              <Lock className="h-5 w-5" />
              <CardTitle>Directory &amp; Messaging Privacy</CardTitle>
            </div>
            <CardDescription>Server-enforced privacy rules across your institution</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profileVisibility">Profile Visibility</Label>
              <select
                id="profileVisibility"
                value={profileVisibility}
                onChange={(e) => setProfileVisibility(e.target.value as 'ALL_MEMBERS' | 'ALUMNI_ONLY')}
                className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
              >
                <option value="ALL_MEMBERS">All Verified Members (Students &amp; Alumni)</option>
                <option value="ALUMNI_ONLY">Alumni Only (Hidden from Students)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dmPolicy">Direct Message Policy</Label>
              <select
                id="dmPolicy"
                value={dmPolicy}
                onChange={(e) =>
                  setDmPolicy(e.target.value as 'ANY_MEMBER' | 'CONNECTIONS_ONLY' | 'NO_STUDENTS')
                }
                className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
              >
                <option value="ANY_MEMBER">Any Verified Member</option>
                <option value="CONNECTIONS_ONLY">Accepted Connections Only</option>
                <option value="NO_STUDENTS">Alumni &amp; Admins Only (No Cold Student DMs)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={showEmailToMembers}
                  onChange={(e) => setShowEmailToMembers(e.target.checked)}
                  className="h-4 w-4 rounded border-border"
                />
                Display my email address ({profileData?.email}) on my directory profile
              </label>
            </div>
          </CardContent>
        </Card>

        {feedback && (
          <div
            className={`rounded-md px-4 py-3 text-sm ${
              feedback.type === 'success'
                ? 'border border-primary/30 bg-primary/10 text-primary'
                : 'bg-destructive/10 text-destructive'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={updateMutation.isPending}>
            <Save className="h-4 w-4" />
            {updateMutation.isPending ? 'Saving Changes...' : 'Save Profile'}
          </Button>
        </div>
      </form>
    </PageTransition>
  );
}