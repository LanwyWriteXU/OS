/**
 * Build number for the shipped system sources.
 *
 * Bump this whenever anything under src/system, src/apps, src/docs or
 * src/assets changes: the kernel uses it as the seed marker, and
 * /etc/os-release publishes it as BUILD_ID, so an install can be traced back
 * to the bundle it came from (the way a Windows release carries 22H2).
 */
export const BUILD = '22';
