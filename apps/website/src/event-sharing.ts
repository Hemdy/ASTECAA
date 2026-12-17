export type EventShareResult = 'shared' | 'copied' | 'cancelled';

export async function shareEventLink(title: string, text: string, url: string): Promise<EventShareResult> {
  if (typeof navigator === 'undefined') {
    throw new Error('Sharing is unavailable in this environment.');
  }

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
      throw error;
    }
  }

  await copyLink(url);
  return 'copied';
}

async function copyLink(url: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return;
    } catch {
      // Try the legacy copy method for browsers that reject Clipboard API access.
    }
  }

  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') {
    throw new Error('Clipboard access is unavailable.');
  }

  const input = document.createElement('textarea');
  input.value = url;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  let copied = false;
  try {
    input.focus();
    input.select();
    copied = document.execCommand('copy');
  } finally {
    input.remove();
  }
  if (!copied) throw new Error('The event link could not be copied.');
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'AbortError'
  );
}
