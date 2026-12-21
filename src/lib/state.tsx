import React, { createContext, useContext } from 'react';
import type { Job, Profile } from '../types';

export type PageId = 'finder' | 'setup' | 'overview' | 'jobs' | 'interviews' | 'resume' | 'tailor' | 'outreach' | 'salary' | 'insights' | 'prep' | 'privacy' | 'settings' | 'about' | 'terms' | 'tracker' | 'profilematch' | 'security' | 'accessibility' | 'feedback' | 'job' | 'scam-shield' | 'offer-shield' | 'remote-kit' | 'h1b-sprint' | 'gov-jobs' | 'voice-practice' | 'employers' | 'refund-policy' | 'contact' | 'notfound';

export interface AppCtx {
  profile: Profile;
  setProfile: React.Dispatch<React.SetStateAction<Profile>>;
  jobs: Job[];
  setJobs: React.Dispatch<React.SetStateAction<Job[]>>;
  page: PageId;
  go: (p: PageId, jobId?: string) => void;
  selectedJobId: string;
  hasResume: boolean;
  user: import('./googleAuth').AuthUser | null;
}

export const Ctx = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(Ctx);
