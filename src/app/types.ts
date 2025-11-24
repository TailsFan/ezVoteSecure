'use client';

import type { FieldValue, Timestamp } from 'firebase/firestore';

export type Poll = {
  id: string;
  title: string;
  options: string[];
  status: 'open' | 'closed';
  createdAt: Timestamp | FieldValue;
  createdBy: string;
  startDate: Timestamp | FieldValue;
  endDate: Timestamp | FieldValue;
  resultsVisibility: 'always' | 'after_vote' | 'after_end';
  visibility: 'public' | 'unlisted' | 'restricted';
  allowedVoters?: string[];
  isAnonymous?: boolean;
};

export type Voter = {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  role: 'user' | 'admin';
};

export type Vote = {
  id: string;
  pollId: string;
  voterId: string;
  voteOption: string;
  timestamp: Timestamp | FieldValue;
};

export type PollResults = {
  name: string;
  votes: number;
}[];

export type ActionResponse = {
  success: boolean;
  message: string;
  errors?: {
    [key: string]: string[] | undefined;
  } | null;
};
