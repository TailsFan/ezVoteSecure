'use client';

import { CreatePollForm } from '@/components/create-poll-form';
import { Logo } from '@/components/logo';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { useUser, useFirestore, useCollection, useMemoFirebase, useAuth, useFirebaseServices } from '@/firebase';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { collection, query, where, type Firestore } from 'firebase/firestore';
import { Poll } from './types';
import Link from 'next/link';
import { signOut, type Auth } from 'firebase/auth';
import { VotingSection } from '@/components/voting-section';
import LoadingComponent from './loading';
import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';

function PollsSection({ firestore, auth, user }: { firestore: Firestore, auth: Auth, user: any }) {
  // Query for all public polls
  const publicPollsQuery = useMemoFirebase(() => {
    return query(collection(firestore, 'polls'), where('visibility', '==', 'public'));
  }, [firestore]);

  // Query for polls created by the current user
  const myPollsQuery = useMemoFirebase(() => {
    if (!user || user.isAnonymous) return null;
    return query(collection(firestore, 'polls'), where('createdBy', '==', user.uid));
  }, [firestore, user]);

  const { data: publicPolls, isLoading: isLoadingPublicPolls } = useCollection<Poll>(publicPollsQuery);
  const { data: myPolls, isLoading: isLoadingMyPolls } = useCollection<Poll>(myPollsQuery);
  
  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const renderPolls = (polls: Poll[] | null, isLoading: boolean, emptyMessage: string) => {
    if (isLoading) {
      return [...Array(3)].map((_, i) => (
        <div key={i} className="flex flex-col space-y-3">
          <Skeleton className="h-[150px] w-full rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        </div>
      ));
    }
    if (polls && polls.length > 0) {
      return polls.map(poll => <VotingSection key={poll.id} poll={poll} />);
    }
    return <p className="text-muted-foreground">{emptyMessage}</p>;
  };
  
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
        <div className="container py-8 md:py-12">
          {user && !user.isAnonymous && (
            <section className="mb-12">
                <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="item-1">
                    <AccordionTrigger className="text-xl font-semibold">
                    Создать новый опрос
                    </AccordionTrigger>
                    <AccordionContent>
                    <CreatePollForm />
                    </AccordionContent>
                </AccordionItem>
                </Accordion>
            </section>
          )}

          {user && !user.isAnonymous && (
            <section className="mb-12">
              <h2 className="mb-6 border-b pb-2 text-3xl font-bold tracking-tight">
                Мои опросы
              </h2>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {renderPolls(myPolls, isLoadingMyPolls, "Вы еще не создали ни одного опроса.")}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-6 border-b pb-2 text-3xl font-bold tracking-tight">
              Публичные опросы
            </h2>
             <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {renderPolls(publicPolls, isLoadingPublicPolls, "Нет доступных публичных опросов.")}
            </div>
          </section>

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

export default function Home() {
  const { areServicesAvailable, firestore, auth } = useFirebaseServices();
  const { user, isUserLoading } = useUser();
  const router = useRouter();

  useEffect(() => {
    // If services are ready, and the user is loaded and is anonymous,
    // and they are trying to do more than just look, redirect them.
    // This logic is now handled more granularly inside VotingSection.
  }, [user, isUserLoading, areServicesAvailable, router]);
  
  if (!areServicesAvailable || isUserLoading) {
    return <LoadingComponent />;
  }

  // We can now safely assume firestore and auth are not null here
  return <PollsSection firestore={firestore!} auth={auth!} user={user} />;
}
