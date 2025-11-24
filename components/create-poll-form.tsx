'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PlusCircle, Trash2, Loader2 } from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from './ui/textarea';
import { useUser, useFirestore } from '@/firebase';
import { FirestorePermissionError } from '@/firebase/errors';
import { errorEmitter } from '@/firebase/error-emitter';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { Switch } from './ui/switch';

const createPollFormSchema = z.object({
  question: z
    .string()
    .min(10, { message: 'Вопрос должен содержать не менее 10 символов.' }),
  options: z
    .array(
      z.object({
        value: z.string().min(1, { message: 'Вариант не может быть пустым.' }),
      })
    )
    .min(2, { message: 'Пожалуйста, предоставьте не менее двух вариантов.' }),
  resultsVisibility: z.enum(['always', 'after_vote', 'after_end'], {
    required_error: 'Вам нужно выбрать вариант видимости результатов.',
  }),
  visibility: z.enum(['public', 'unlisted', 'restricted'], {
    required_error: 'Вам нужно выбрать вариант видимости опроса.',
  }),
  isAnonymous: z.boolean().default(false),
  allowedVoters: z.string().optional(),
}).refine(data => {
    if (data.visibility === 'restricted') {
        return data.allowedVoters && data.allowedVoters.trim().length > 0;
    }
    return true;
}, {
    message: 'Для ограниченного опроса необходимо указать хотя бы один адрес электронной почты.',
    path: ['allowedVoters'],
});

type CreatePollFormValues = z.infer<typeof createPollFormSchema>;


export function CreatePollForm() {
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<CreatePollFormValues>({
    resolver: zodResolver(createPollFormSchema),
    defaultValues: {
      question: '',
      options: [{ value: '' }, { value: '' }],
      resultsVisibility: 'always',
      visibility: 'public',
      isAnonymous: false,
      allowedVoters: '',
    },
    mode: 'onChange',
  });

  const { fields, append, remove } = useFieldArray({
    name: 'options',
    control: form.control,
  });

  const visibility = form.watch('visibility');

  const onSubmit = async (data: CreatePollFormValues) => {
    if (!user || !firestore) {
        toast({ title: 'Ошибка', description: 'Вы должны быть авторизованы, чтобы создать опрос.', variant: 'destructive' });
        return;
    }

    setIsSubmitting(true);

    const pollData: any = {
        title: data.question,
        options: data.options.map(opt => opt.value),
        status: 'open' as const,
        createdAt: serverTimestamp(),
        createdBy: user.uid,
        startDate: serverTimestamp(),
        endDate: serverTimestamp(),
        resultsVisibility: data.resultsVisibility,
        visibility: data.visibility,
        isAnonymous: data.isAnonymous,
    };
    
    if (data.visibility === 'restricted' && data.allowedVoters) {
        pollData.allowedVoters = data.allowedVoters.split(',').map(email => email.trim());
    }

    try {
        const pollCollection = collection(firestore, 'polls');
        const docRef = await addDoc(pollCollection, pollData);
        toast({ title: 'Успех!', description: 'Опрос успешно создан!' });
        form.reset();
        router.refresh();
    } catch (error) {
        const permissionError = new FirestorePermissionError({
            path: 'polls',
            operation: 'create',
            requestResourceData: pollData,
        });
        errorEmitter.emit('permission-error', permissionError);
    } finally {
        setIsSubmitting(false);
    }
  }


  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-6 pt-4"
      >
        <FormField
          control={form.control}
          name="question"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Вопрос опроса</FormLabel>
              <FormControl>
                <Textarea placeholder="например, Какая ваша любимая технология?" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="space-y-4">
          <FormLabel>Варианты</FormLabel>
          {fields.map((field, index) => (
            <FormField
              key={field.id}
              control={form.control}
              name={`options.${index}.value`}
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <Input
                        placeholder={`Вариант ${index + 1}`}
                        {...field}
                      />
                    </FormControl>
                    {fields.length > 2 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
        </div>
        
        <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => append({ value: '' })}
            className="w-fit"
          >
            <PlusCircle className="mr-2 h-4 w-4" />
            Добавить вариант
        </Button>
        
        <div className="grid md:grid-cols-2 gap-6">
            <FormField
            control={form.control}
            name="resultsVisibility"
            render={({ field }) => (
                <FormItem className="space-y-3">
                <FormLabel>Видимость результатов</FormLabel>
                <FormControl>
                    <RadioGroup
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    className="flex flex-col space-y-1"
                    >
                    <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                        <RadioGroupItem value="always" />
                        </FormControl>
                        <FormLabel className="font-normal">
                        Всегда видны всем
                        </FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                        <RadioGroupItem value="after_vote" />
                        </FormControl>
                        <FormLabel className="font-normal">
                        Видны только после голосования
                        </FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                        <RadioGroupItem value="after_end" />
                        </FormControl>
                        <FormLabel className="font-normal">
                        Видны только после окончания опроса
                        </FormLabel>
                    </FormItem>
                    </RadioGroup>
                </FormControl>
                <FormMessage />
                </FormItem>
            )}
            />
            <FormField
            control={form.control}
            name="visibility"
            render={({ field }) => (
                <FormItem className="space-y-3">
                <FormLabel>Доступ к опросу</FormLabel>
                <FormControl>
                    <RadioGroup
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    className="flex flex-col space-y-1"
                    >
                    <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                        <RadioGroupItem value="public" />
                        </FormControl>
                        <FormLabel className="font-normal">
                        Публичный (виден всем)
                        </FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                        <RadioGroupItem value="unlisted" />
                        </FormControl>
                        <FormLabel className="font-normal">
                        По ссылке (не отображается в общем списке)
                        </FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0">
                        <FormControl>
                        <RadioGroupItem value="restricted" />
                        </FormControl>
                        <FormLabel className="font-normal">
                        Ограниченный (по списку email)
                        </FormLabel>
                    </FormItem>
                    </RadioGroup>
                </FormControl>
                <FormMessage />
                </FormItem>
            )}
            />
        </div>
        
        <FormField
          control={form.control}
          name="isAnonymous"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
              <div className="space-y-0.5">
                <FormLabel className="text-base">Анонимное голосование</FormLabel>
                <FormDescription>
                  Если включено, имена проголосовавших не будут видны.
                </FormDescription>
              </div>
              <FormControl>
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />

        {visibility === 'restricted' && (
             <FormField
                control={form.control}
                name="allowedVoters"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Разрешенные избиратели</FormLabel>
                    <FormControl>
                        <Textarea placeholder="user1@example.com, user2@example.com" {...field} />
                    </FormControl>
                    <FormDescription>
                        Введите адреса электронной почты, разделенные запятыми.
                    </FormDescription>
                    <FormMessage />
                    </FormItem>
                )}
            />
        )}


        <div className="flex flex-wrap gap-4 items-center justify-end">
          <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Создать опрос
          </Button>
        </div>
      </form>
    </Form>
  );
}
