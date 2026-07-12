const urlPattern = /(https?:\/\/[\w.-]+(?:\/[\w\-._~:/?#[\]@!$&'()*+,;=%]*)?)/i;

export const extractFirstUrl = (content = '') => {
  const match = content.match(urlPattern);
  return match ? match[0] : '';
};

export const buildLinkPreview = (content = '') => {
  const url = extractFirstUrl(content);
  if (!url) return null;

  try {
    const parsed = new URL(url);
    const siteName = parsed.hostname.replace(/^www\./, '');

    return {
      url,
      title: siteName,
      description: parsed.pathname === '/' ? parsed.hostname : parsed.pathname,
      image: '',
      siteName,
    };
  } catch {
    return null;
  }
};
