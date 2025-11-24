'use client';

import { useFirestore, useDoc, useMemoFirebase, useUser, useFirebaseServices } from '@/firebase';
import { doc, type Firestore } from 'firebase/firestore';
import { useParams, notFound, useRouter } from 'next/navigation';
import { Poll as PollType, Voter } from '@/app/types';
import { VotingSection } from '@/components/voting-section';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { signOut, type Auth } from 'firebase/auth';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import LoadingComponent from '@/app/loading';
import React, { useEffect } from 'react';


function PollContent({ pollId, firestore, auth, user }: { pollId: string, firestore: Firestore, auth: Auth, user: any }) {
  const router = useRouter();

  const pollDocRef = useMemoFirebase(() => {
    return doc(firestore, 'polls', pollId);
  }, [firestore, pollId]);

  const { data: poll, isLoading: isLoadingPoll, error: pollError } = useDoc<PollType>(pollDocRef);

   const voterDocRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(firestore, 'voters', user.uid);
  }, [firestore, user]);
  const { data: voter } = useDoc<Voter>(voterDocRef);


  const handleLogout = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const renderContent = () => {
    if (isLoadingPoll) {
        // A more specific loading state for just the poll content
        return (
          <div className="w-full max-w-2xl animate-pulse">
            <div className="h-32 rounded-lg bg-muted"></div>
          </div>
        );
    }
    
    // This happens when rules deny access
    if (pollError || !poll) {
        return (
             <Alert variant="destructive" className="max-w-2xl">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Доступ запрещен</AlertTitle>
              <AlertDescription>
                Вы не можете просмотреть этот опрос. Возможно, он ограничен или был удален.
              </AlertDescription>
            </Alert>
        )
    }
    
    const isAllowedToViewRestricted = user && !user.isAnonymous && poll.visibility === 'restricted' && (
      (voter && poll.allowedVoters && poll.allowedVoters.includes(voter.email)) || poll.createdBy === user.uid
    );

    if (poll.visibility === 'restricted' && !isAllowedToViewRestricted) {
         return (
             <Alert variant="destructive" className="max-w-2xl">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Доступ запрещен</AlertTitle>
              <AlertDescription>
                У вас нет разрешения на просмотр или участие в этом опросе.
              </AlertDescription>
            </Alert>
        )
    }

    return (
        <div className="w-full max-w-2xl">
            <VotingSection poll={poll} />
        </div>
    )
  }

  return (
     <div className="flex min-h-screen w-full flex-col">
      <header className="sticky top-0 z-40 w-full border-b bg-card">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
           {user && !user.isAnonymous ? (
             <div className="flex items-center gap-4">
                <p className='text-sm text-muted-foreground'>Вы вошли как {user.email}</p>
                <Button variant="ghost" onClick={handleLogout} size="sm">Выйти</Button>
             </div>
          ) : (
            <div className="flex items-center gap-2">
                <Button variant="ghost" asChild>
                    <Link href="/login">Войти</Link>
                </Button>
                <Button asChild>
                    <Link href="/register">Регистрация</Link>
                </Button>
            </div>
          )}
        </div>
      </header>
      <main className="flex-1">
        <div className="container py-8 md:py-12 flex justify-center">
            {renderContent()}
        </div>
      </main>
      <footer className="border-t py-6 md:px-8 md:py-0">
          <div className="container flex flex-col items-center justify-between gap-4 md:h-24 md:flex-row">
            <p className="text-balance text-center text-sm leading-loose text-muted-foreground md:text-left">
              Создано с учетом безопасности и конфиденциальности. © {new Date().getFullYear()} eVoteSecure.
            </p>
          </div>
      </footer>
    </div>
  )
}


export default function PollPage() {
  const params = useParams();
  const pollId = params.id as string;
  
  const { areServicesAvailable, firestore, auth } = useFirebaseServices();
  const { user, isUserLoading } = useUser();
  
  if (!areServicesAvailable || isUserLoading) {
    return <LoadingComponent />;
  }

  return <PollContent pollId={pollId} firestore={firestore!} auth={auth!} user={user} />;
}
