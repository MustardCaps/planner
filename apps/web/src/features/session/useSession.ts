import { useQuery } from '@tanstack/react-query';
import { getPublicConfig } from '@/api/config';
import { keys } from '@/api/keys';
import { getMe } from '@/api/me';
import { useSessionStore } from './sessionStore';

export function usePublicConfig() {
  return useQuery({ queryKey: keys.config, queryFn: getPublicConfig, staleTime: 60_000 });
}

/** The signed-in person; disabled until there is a token. */
export function useMe() {
  const token = useSessionStore((s) => s.token);
  return useQuery({
    queryKey: [...keys.me, token],
    queryFn: getMe,
    enabled: token !== null,
    retry: false,
  });
}
