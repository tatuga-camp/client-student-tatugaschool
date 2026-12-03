import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Language } from "../interfaces";
import { detectInitialLanguage, saveLanguage } from "../utils/language";
import { getDemoLanguage, isDemoMode, setDemoLanguage } from "../demo/mode";

// The demo keeps its own language for this tab. When none was chosen it
// starts from the usual detection, and the saved preference is never changed.
function currentLanguage(): Language {
  if (isDemoMode()) {
    const demoLanguage = getDemoLanguage();
    if (demoLanguage) return demoLanguage;
  }
  return detectInitialLanguage();
}

export function useGetLanguage() {
  const query = useQuery({
    queryKey: ["language"],
    queryFn: () => currentLanguage(),
  });
  // Keep <html lang> in step with the chosen language.
  useEffect(() => {
    if (query.data) document.documentElement.lang = query.data;
  }, [query.data]);
  return query;
}

export function useUpdateLanguage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["language"],
    mutationFn: (request: Language) => {
      if (isDemoMode()) {
        // Demo: the choice stays in this tab; the saved one is left alone.
        setDemoLanguage(request);
      } else {
        // Blocked storage still switches the language for this session.
        saveLanguage(request);
      }
      queryClient.setQueryData(["language"], request);
      return Promise.resolve(request); // Ensure it returns a Promise
    },
  });
}
