const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

const isBrowser = typeof window !== 'undefined';

const getConfiguredApiBaseUrl = (): string => {
  const rawValue = import.meta.env.VITE_API_BASE_URL;

  if (typeof rawValue !== 'string') {
    return '';
  }

  const normalizedValue = rawValue.trim();

  if (!normalizedValue) {
    return '';
  }

  return trimTrailingSlash(normalizedValue);
};

const getRuntimeOrigin = (): string => {
  if (!isBrowser) {
    return '';
  }

  const { origin, protocol } = window.location;

  if (!origin || origin === 'null') {
    return '';
  }

  if (protocol === 'capacitor:' || protocol === 'file:') {
    return '';
  }

  return trimTrailingSlash(origin);
};

export const getApiBaseUrl = (): string => {
  const configuredBaseUrl = getConfiguredApiBaseUrl();

  if (configuredBaseUrl) {
    return configuredBaseUrl;
  }

  return getRuntimeOrigin();
};

export const getApiUrl = (path: string): string => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const baseUrl = getApiBaseUrl();

  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
};
