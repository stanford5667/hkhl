import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'pro';
const LS_KEY = 'al-experience-level';

export function normalizeExperience(raw: unknown): ExperienceLevel | null {
  const v = String(raw ?? '').toLowerCase();
  if (!v) return null;
  if (/(pro|advanced|expert|professional)/.test(v)) return 'pro';
  if (/intermediate|some|moderate/.test(v)) return 'intermediate';
  if (/beginner|novice|none|new|limited/.test(v)) return 'beginner';
  return null;
}

/** Saved choice → questionnaire knowledge level → Beginner. Signed-out users keep it in localStorage. */
export function useExperienceLevel() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [local, setLocal] = useState<ExperienceLevel | null>(() => normalizeExperience(typeof window !== 'undefined' ? localStorage.getItem(LS_KEY) : null));

  const { data: remote } = useQuery({
    queryKey: ['experience-level', user?.id],
    enabled: !!user?.id,
    staleTime: Infinity,
    queryFn: async () => {
      const [{ data: profile }, { data: elite }] = await Promise.all([
        supabase.from('profiles').select('preferences').eq('user_id', user!.id).maybeSingle(),
        supabase.from('elite_client_profiles').select('experience_level').eq('user_id', user!.id).maybeSingle(),
      ]);
      const prefs = (profile?.preferences ?? {}) as Record<string, unknown>;
      return { saved: normalizeExperience(prefs.experience_level), questionnaire: normalizeExperience(elite?.experience_level), prefs };
    },
  });

  useEffect(() => { if (!user) setLocal(normalizeExperience(localStorage.getItem(LS_KEY))); }, [user]);

  const level: ExperienceLevel = (user ? remote?.saved ?? remote?.questionnaire : local) ?? 'beginner';

  const setLevel = useCallback(async (next: ExperienceLevel) => {
    localStorage.setItem(LS_KEY, next);
    setLocal(next);
    if (!user) return;
    const prefs = { ...(remote?.prefs ?? {}), experience_level: next };
    qc.setQueryData(['experience-level', user.id], { ...(remote ?? { questionnaire: null }), saved: next, prefs });
    await supabase.from('profiles').update({ preferences: prefs }).eq('user_id', user.id);
  }, [user, remote, qc]);

  return { level, setLevel };
}
