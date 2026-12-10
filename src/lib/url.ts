/**
 * Prefix a site path with the deploy base, so links work both at a domain root
 * and under a sub-folder such as https://user.github.io/albedo-files/.
 *   url('/img/fog.svg') -> '/albedo-files/img/fog.svg'
 */
export const url = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`;
