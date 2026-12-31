export async function openLink(url: string): Promise<string | null> {
  if (window.top !== window) return 'Telefondaki uygulamada açılır, önizlemede kapalı.';
  window.open(url, '_blank', 'noopener');
  return null;
}
