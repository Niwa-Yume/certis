export const ACCESS_TOKEN_KEY = 'certis_access_token';

/** Page où revenir après connexion : chemin interne uniquement, jamais une autre origine. */
export function safeNext(next?: string): string {
    return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

/** Session absente ou expirée : la connexion dit pourquoi, puis ramène où l'on était. */
export const signInAgain = (next: string) => ({ pathname: '/login' as const, params: { next, again: '1' } });
