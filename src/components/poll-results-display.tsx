'use client';
import { User, ChevronDown } from 'lucide-react';
import { Progress } from './ui/progress';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { Button } from './ui/button';

type VoterDetail = {
    id: string;
    name: string;
}

interface ResultItem {
  name: string;
  votes: number;
  voters: VoterDetail[];
}

interface PollResultsDisplayProps {
  data: ResultItem[];
  totalVotes: number;
  isAnonymous: boolean;
}

export function PollResultsDisplay({ data, totalVotes, isAnonymous }: PollResultsDisplayProps) {
  if (totalVotes === 0) {
    return <div className="text-center text-muted-foreground p-8">Голосов еще нет.</div>;
  }

  return (
    <div className="w-full space-y-4">
      <div className="text-sm text-muted-foreground mb-4">{totalVotes} всего голосов</div>
      {data.map((item) => {
        const percentage = totalVotes > 0 ? (item.votes / totalVotes) * 100 : 0;
        const showVoterList = !isAnonymous && item.voters.length > 0;

        return (
          <Collapsible key={item.name} className="space-y-2">
            <div className="flex items-center justify-between gap-4">
                <span className="flex-1 truncate font-medium">{item.name}</span>
                <span className="w-16 text-right text-sm font-semibold">{percentage.toFixed(1)}%</span>
            </div>
            <Progress value={percentage} className="h-2" />

            {showVoterList && (
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm" className="w-full justify-start h-auto py-1 px-0 text-xs text-muted-foreground">
                    <ChevronDown className="h-3 w-3 mr-1"/>
                    {item.votes} проголосовавших
                </Button>
              </CollapsibleTrigger>
            )}

            <CollapsibleContent>
                <div className="mt-2 space-y-2 pl-4 border-l-2 border-muted">
                    {item.voters.map(voter => (
                        <div key={voter.id} className="flex items-center text-sm text-muted-foreground">
                           <User className='h-4 w-4 mr-2' /> {voter.name}
                        </div>
                    ))}
                </div>
            </CollapsibleContent>
          </Collapsible>
        );
      })}
    </div>
  );
}
