import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  GetStudentService,
  RequestUpdateStudentService,
  UpdateStudentService,
} from "../services";
import type { Student } from "../interfaces";

export function useGetStudent() {
  return useQuery({
    queryKey: ["student"],
    queryFn: () => GetStudentService(),
  });
}

export function useUpdateStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["student-update"],
    mutationFn: (data: RequestUpdateStudentService) =>
      UpdateStudentService(data),
    onSuccess(data, variables, context) {
      // The reply is the student row alone: keep the lock read with the profile.
      queryClient.setQueryData<Student>(["student"], (old) =>
        old ? { ...old, ...data } : data,
      );
    },
  });
}
