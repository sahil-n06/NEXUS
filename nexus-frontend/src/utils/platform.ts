export const isMac = typeof window !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
export const isWindows = typeof window !== 'undefined' && navigator.platform.toUpperCase().indexOf('WIN') >= 0;
export const isLinux = typeof window !== 'undefined' && navigator.platform.toUpperCase().indexOf('LINUX') >= 0;

export const getPlatform = () => {
  if (isMac) return 'mac';
  if (isWindows) return 'windows';
  if (isLinux) return 'linux';
  return 'unknown';
};
