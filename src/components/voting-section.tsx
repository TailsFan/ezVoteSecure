'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Lock, Trash2, ChevronDown, Check, Link as LinkIcon, User } from 'lucide-react';
import { useMemo, useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { collection, doc, setDoc, updateDoc, deleteDoc, serverTimestamp, getDoc, type DocumentReference, type FirestoreError as FirestoreErrorType } from 'firebase/firestore';


import type { Poll, PollResults, Vote, Voter } from '@/app/types';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useToast } from '@/hooks/use-toast';
import { PollResultsDisplay } from './poll-results-display';
import { Badge } from './ui/badge';
import { formatDistanceToNow } from 'date-fns';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './ui/alert-dialog';
import { Skeleton } from './ui/skeleton';
import { useCollection, useDoc, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { cn } from '@/lib/utils';


const voteFormSchema = z.object({
  option: z.string().min(1, 'Пожалуйста, выберите вариант для голосования.'),
});

type VoteFormValues = z.infer<typeof voteFormSchema>;

export function VotingSection({ poll }: { poll: Poll }) {
  const { user } = useUser();
  const firestore = useFirestore();
  const router = useRouter();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [voters, setVoters] = useState<Voter[]>([]);
  const { toast } = useToast();

  const voterDocRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'voters', user.uid);
  }, [firestore, user]);
  const { data: voter } = useDoc<Voter>(voterDocRef);
  
  const isPollCreator = user?.uid === poll.createdBy;
  const isAdmin = voter?.role === 'admin';
  const canManagePoll = isPollCreator || isAdmin;
  const isPollOpen = poll.status === 'open';

  const userVoteQuery = useMemoFirebase(() => {
    if (!firestore || !user || user.isAnonymous) return null;
    return doc(firestore, `polls/${poll.id}/votes`, user.uid);
  }, [firestore, poll.id, user]);
  const { data: userVoteDoc, isLoading: isLoadingUserVote } = useDoc<Vote>(userVoteQuery);
  const hasVoted = useMemo(() => !!userVoteDoc, [userVoteDoc]);

  const showResults = useMemo(() => {
    if (poll.resultsVisibility === 'always') return true;
    if (poll.resultsVisibility === 'after_end' && !isPollOpen) return true;
    if (poll.resultsVisibility === 'after_vote' && hasVoted) return true;
    if (canManagePoll) return true;
    return false;
  }, [poll.resultsVisibility, isPollOpen, hasVoted, canManagePoll]);

  // Only query for votes if we should show the results.
  const votesCollectionRef = useMemoFirebase(() => {
    if (!firestore || !showResults) return null; 
    return collection(firestore, `polls/${poll.id}/votes`);
  }, [firestore, poll.id, showResults]);
  
  const { data: votes, isLoading: isLoadingVotes, error: votesError } = useCollection<Vote>(votesCollectionRef);

  useEffect(() => {
    if (votes && votes.length > 0 && !poll.isAnonymous && showResults) {
      const fetchVoters = async () => {
        if (!firestore) return;
        const voterIds = [...new Set(votes.map(v => v.voterId))];
        if (voterIds.length === 0) {
          setVoters([]);
          return;
        }

        const voterPromises = voterIds.map(id => {
            const docRef = doc(firestore, 'voters', id);
            return getDoc(docRef).catch(error => ({ error, ref: docRef }));
        });

        const voterSnapshots = await Promise.all(voterPromises);
        
        const fetchedVoters: Voter[] = [];
        let permissionErrorTriggered = false;

        voterSnapshots.forEach(snapshot => {
            if (permissionErrorTriggered) return;

            if ('error' in snapshot) {
                const firebaseError = snapshot.error as FirestoreErrorType;
                if (firebaseError.code === 'permission-denied') {
                  // This is expected if an anonymous user tries to fetch voter data
                  // which is now restricted. We can handle this gracefully.
                  console.warn(`Permission denied to fetch voter data for path: ${(snapshot.ref as DocumentReference).path}. This is expected for anonymous users.`);
                  return; // Just continue without this voter's data
                }
                const docRef = snapshot.ref as DocumentReference;
                const permissionError = new FirestorePermissionError({
                    path: docRef.path,
                    operation: 'get',
                });
                errorEmitter.emit('permission-error', permissionError);
                permissionErrorTriggered = true; 
                return;
            }

            if (snapshot.exists()) {
                fetchedVoters.push({ id: snapshot.id, ...snapshot.data() } as Voter);
            }
        });

        if (!permissionErrorTriggered) {
          setVoters(fetchedVoters);
        }
      };
      fetchVoters();
    }
  }, [votes, firestore, poll.isAnonymous, showResults]);


  const results = useMemo(() => {
    if (!votes) return [];
    return poll.options.map(option => {
        const optionVotes = votes.filter(v => v.voteOption === option);
        const voterDetails = optionVotes.map(vote => {
            const voterInfo = voters.find(v => v.id === vote.voterId);
            return {
                id: vote.voterId,
                name: voterInfo?.fullName || (poll.isAnonymous ? 'Anonymous' : 'Loading...'),
            }
        });

        return {
            name: option,
            votes: optionVotes.length,
            voters: voterDetails
        }
    });
  }, [votes, poll.options, voters, poll.isAnonymous]);

  const form = useForm<VoteFormValues>({
    resolver: zodResolver(voteFormSchema),
    defaultValues: { option: '' },
  });

  const handleVoteSubmit = async (data: VoteFormValues) => {
    if (!user || user.isAnonymous || !firestore) {
        toast({ title: 'Требуется аутентификация', description: 'Пожалуйста, войдите, чтобы проголосовать.', variant: 'destructive'});
        router.push('/login');
        return;
    }
    setIsSubmitting(true);
    const voteRef = doc(firestore, 'polls', poll.id, 'votes', user.uid);
    const voteData = {
        voterId: user.uid,
        voteOption: data.option,
        timestamp: serverTimestamp(),
        pollId: poll.id
    };

    setDoc(voteRef, voteData)
        .then(() => {
            toast({ title: 'Успех!', description: 'Ваш голос был засчитан!' });
            form.reset();
        })
        .catch((error) => {
            const permissionError = new FirestorePermissionError({
                path: voteRef.path,
                operation: 'create',
                requestResourceData: voteData,
            });
            errorEmitter.emit('permission-error', permissionError);
            toast({ title: 'Ошибка', description: 'Не удалось проголосовать. Возможно, вы уже голосовали или у вас нет разрешения.', variant: 'destructive' });
        }).finally(() => {
            setIsSubmitting(false);
        });
  }

  const handleClosePoll = async () => {
    if (!user || !firestore) return;
    setIsClosing(true);
    const pollRef = doc(firestore, 'polls', poll.id);
    updateDoc(pollRef, { status: 'closed' })
        .then(() => {
            toast({ title: "Опрос закрыт", description: 'Этот опрос теперь закрыт для новых голосов.' });
        })
        .catch(() => {
            const permissionError = new FirestorePermissionError({
                path: pollRef.path,
                operation: 'update',
                requestResourceData: { status: 'closed' }
            });
            errorEmitter.emit('permission-error', permissionError);
            toast({ title: "Ошибка", description: 'У вас нет разрешения закрывать этот опрос.', variant: "destructive" });
        })
        .finally(() => {
            setIsClosing(false);
        });
  };

  const handleDeletePoll = async () => {
    if (!user || !firestore) return;
    setIsDeleting(true);
    const pollRef = doc(firestore, 'polls', poll.id);
    deleteDoc(pollRef)
        .then(() => {
            toast({ title: "Опрос удален", description: "Опрос был навсегда удален." });
        })
        .catch(() => {
            const permissionError = new FirestorePermissionError({
                path: pollRef.path,
                operation: 'delete',
            });
            errorEmitter.emit('permission-error', permissionError);
            toast({ title: "Ошибка", description: "У вас нет разрешения на удаление этого опроса.", variant: "destructive" });
        })
        .finally(() => {
            setIsDeleting(false);
        });
  };

  const copyPollLink = async () => {
    const pollUrl = `${window.location.origin}/poll/${poll.id}`;
    try {
        await navigator.clipboard.writeText(pollUrl);
        toast({ title: "Ссылка скопирована!", description: "Вы можете поделиться этой ссылкой с другими." });
    } catch (err) {
        console.error('Failed to copy link: ', err);
        toast({ title: "Ошибка", description: "Не удалось скопировать ссылку в буфер обмена.", variant: 'destructive' });
    }
  }

  const pollAge = poll.createdAt ? formatDistanceToNow(new Date((poll.createdAt as any).seconds * 1000), { addSuffix: true }) : 'только что';

  const canVote = isPollOpen && user && !user.isAnonymous && !hasVoted && (
    poll.visibility !== 'restricted' || (poll.allowedVoters && user.email && poll.allowedVoters.includes(user.email))
  );
  
  const cannotVoteReason = () => {
    if (poll.visibility === 'restricted' && user && !user.isAnonymous && !(poll.allowedVoters && user.email && poll.allowedVoters.includes(user.email))) {
        return "У вас нет разрешения на участие в этом опросе.";
    }
    if (hasVoted) {
        return "Вы уже проголосовали в этом опросе.";
    }
    if (!isPollOpen) {
        return "Этот опрос закрыт.";
    }
    if (!user || user.isAnonymous) {
        return "Пожалуйста, войдите в систему, чтобы проголосовать.";
    }
    return "";
  }


  const renderContent = () => {
    if (isLoadingUserVote) {
        return <Skeleton className="w-full h-48" />
    }

    if (votesError) {
         return (
             <div className="text-center text-muted-foreground p-8">
                <p>Не удалось загрузить данные о голосах из-за ограничений прав доступа.</p>
            </div>
        )
    }

    const resultsComponent = (
        <div className="pt-4">
            {isLoadingVotes ? <Skeleton className="h-24 w-full" /> : 
              <PollResultsDisplay 
                  data={results} 
                  totalVotes={votes?.length || 0} 
                  isAnonymous={poll.isAnonymous ?? false}
              />
            }
        </div>
    );
    
    if (canVote) {
        return (
            <div>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(handleVoteSubmit)} className="space-y-6">
                        <FormField
                        control={form.control}
                        name="option"
                        render={({ field }) => (
                            <FormItem className="space-y-3">
                            <FormLabel>Ваш голос</FormLabel>
                            <FormControl>
                                <RadioGroup
                                onValueChange={field.onChange}
                                defaultValue={field.value}
                                className="flex flex-col space-y-2"
                                name="option"
                                >
                                {poll.options.map((option) => (
                                    <FormItem
                                    key={option}
                                    className="flex items-center space-x-3 space-y-0"
                                    >
                                    <FormControl>
                                        <RadioGroupItem value={option} />
                                    </FormControl>
                                    <Label className="font-normal">{option}</Label>
                                    </FormItem>
                                ))}
                                </RadioGroup>
                            </FormControl>
                            <FormMessage />
                            </FormItem>
                        )}
                        />
                        <Button type="submit" className="w-full" disabled={isSubmitting}>
                        {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Голосование...</> : 'Проголосовать'}
                        </Button>
                    </form>
                </Form>
                {showResults && !hasVoted && (
                     <div className="text-center mt-4">
                        <Collapsible>
                            <CollapsibleTrigger asChild>
                                 <Button variant="link" className='text-sm text-muted-foreground'>
                                    Показать результаты
                                    <ChevronDown className="h-4 w-4 ml-1" />
                                </Button>
                            </CollapsibleTrigger>
                             <CollapsibleContent>
                                {resultsComponent}
                            </CollapsibleContent>
                        </Collapsible>
                    </div>
                )}
            </div>
        )
    }

    if (user && user.isAnonymous && isPollOpen) {
      return (
        <div className="flex flex-col items-center justify-center text-center p-8 space-y-4">
          <p className="text-muted-foreground">Войдите в систему, чтобы принять участие в этом опросе.</p>
          <Button onClick={() => router.push('/login')}>Войти, чтобы проголосовать</Button>
        </div>
      );
    }

     if (hasVoted) {
        return (
            <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm text-primary p-3 bg-primary/10 rounded-md">
                   <Check className="h-4 w-4" />
                   <p>Вы проголосовали за: <strong>{userVoteDoc?.voteOption}</strong></p>
                </div>
                {showResults && resultsComponent}
            </div>
        )
     }

    if (showResults) {
        return resultsComponent;
    }

    let message = "Вы пока не можете видеть результаты.";
    if (poll.resultsVisibility === 'after_vote') {
        message = "Результаты будут видны после того, как вы проголосуете.";
    } else if (poll.resultsVisibility === 'after_end' && isPollOpen) {
        message = "Результаты будут видны после окончания опроса.";
    }
     if (!isPollOpen && !showResults) {
        message = "Этот опрос закрыт, и результаты недоступны."
    }
    if (hasVoted && !showResults) {
        message = "Вы проголосовали. Результаты будут видны, когда опрос закончится."
    }

    return <div className="text-center text-muted-foreground p-8">{cannotVoteReason() || message}</div>;

  }


  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <Link href={`/poll/${poll.id}`} className="hover:underline">
          <CardTitle className="text-xl">{poll.title}</CardTitle>
        </Link>
        <CardDescription>
          Создан {pollAge}
        </CardDescription>
        <div className='flex items-center gap-2 pt-2'>
            {poll.isAnonymous && <Badge variant='secondary'>Анонимно</Badge>}
            <Badge variant={poll.status === 'open' ? 'default' : 'destructive'}>
                {poll.status === 'open' ? 'Открыт' : 'Закрыт'}
            </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex-grow">
        {renderContent()}
      </CardContent>
      <CardFooter className="flex flex-wrap justify-center gap-2">
        <Button variant="ghost" size="sm" onClick={copyPollLink}>
            <LinkIcon className="mr-2 h-4 w-4" />
            Копировать ссылку
        </Button>
        {poll.status === 'open' && canManagePoll && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" disabled={isClosing}>
                  {isClosing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock className="mr-2 h-4 w-4" />}
                  Закрыть опрос
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Вы уверены?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Это действие закроет опрос для новых голосов. Это нельзя будет отменить.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Отмена</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClosePoll} className="bg-destructive hover:bg-destructive/90">
                    Да, закрыть опрос
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
        )}
        {isAdmin && (
             <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" disabled={isDeleting}>
                  {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                  Удалить опрос
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Удалить этот опрос?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Это действие является постоянным и не может быть отменено. Все голоса и результаты будут потеряны.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Отмена</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeletePoll} className="bg-destructive hover:bg-destructive/90">
                    Да, удалить навсегда
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
        )}
      </CardFooter>
    </Card>
  );
}
