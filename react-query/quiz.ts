import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { StudentQuizView } from "../interfaces";
import {
  CheckQuizTryService,
  GetStudentQuizService,
  RetryQuizService,
  StartQuizService,
  SubmitQuizService,
} from "../services/quiz";

export const keyStudentQuiz = (soaId: string) =>
  ["student-quiz", { soaId }] as const;

export function useGetStudentQuiz(soaId: string | undefined) {
  return useQuery({
    queryKey: keyStudentQuiz(soaId ?? "none"),
    queryFn: () => GetStudentQuizService(soaId as string),
    enabled: !!soaId,
    refetchOnWindowFocus: true,
    // Autosave never writes into this cache, so a cached view can hold stale answers.
    // Always refetch on mount; the page waits for isFetchedAfterMount before rendering.
    refetchOnMount: "always",
  });
}

function useSetView() {
  const queryClient = useQueryClient();
  return (soaId: string, view: StudentQuizView) => {
    queryClient.setQueryData(keyStudentQuiz(soaId), view);
    queryClient.invalidateQueries({ queryKey: ["assignments"] });
  };
}

export function useStartQuiz() {
  const setView = useSetView();
  return useMutation({
    mutationKey: ["start-quiz"],
    mutationFn: (soaId: string) => StartQuizService(soaId),
    onSuccess: (view, soaId) => setView(soaId, view),
  });
}

export function useCheckQuizTry() {
  const setView = useSetView();
  return useMutation({
    mutationKey: ["check-quiz-try"],
    mutationFn: (soaId: string) => CheckQuizTryService(soaId),
    onSuccess: (view, soaId) => setView(soaId, view),
  });
}

export function useRetryQuiz() {
  const setView = useSetView();
  return useMutation({
    mutationKey: ["retry-quiz"],
    mutationFn: (soaId: string) => RetryQuizService(soaId),
    onSuccess: (view, soaId) => setView(soaId, view),
  });
}

export function useSubmitQuiz() {
  const setView = useSetView();
  return useMutation({
    mutationKey: ["submit-quiz"],
    mutationFn: (soaId: string) => SubmitQuizService(soaId),
    onSuccess: (view, soaId) => setView(soaId, view),
  });
}
